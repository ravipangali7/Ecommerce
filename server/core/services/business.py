from decimal import ROUND_HALF_UP, Decimal

from django.db import transaction
from django.db.models import Sum
from django.utils import timezone

from core.models import (
    Coupon,
    EmiApplication,
    Order,
    PartialPayment,
    PointsTransaction,
    PreBooking,
    Referral,
    Refund,
    Setting,
    Transaction,
)


class BusinessLogicError(ValueError):
    pass


def effective_shipping_fee(
    *,
    subtotal: Decimal,
    place_price: Decimal,
    free_shipping_above: Decimal,
) -> Decimal:
    """Zero shipping when subtotal meets threshold; otherwise the zone rate."""
    thresh = free_shipping_above or Decimal("0")
    if thresh > 0 and subtotal >= thresh:
        return Decimal("0")
    return place_price


def _get_setting_for_update():
    setting = Setting.objects.select_for_update().first()
    if setting:
        return setting
    return Setting.objects.create(site_name="Ecommerce Store")


@transaction.atomic
def create_points_transaction(*, user, points, tx_type, description="", order=None):
    if points == 0:
        raise BusinessLogicError("Points transaction amount cannot be zero.")
    user = user.__class__.objects.select_for_update().get(pk=user.pk)
    before = user.points
    after = before + points
    if after < 0:
        raise BusinessLogicError("Insufficient points balance.")
    user.points = after
    user.save(update_fields=["points", "updated_at"])
    return PointsTransaction.objects.create(
        user=user,
        points=points,
        type=tx_type,
        description=description,
        order=order,
        balance_before=before,
        balance_after=after,
    )


def _order_is_paid_and_delivered(order: Order) -> bool:
    return (
        order.order_status == Order.OrderStatusChoices.DELIVERED
        and order.payment_status == Order.PaymentStatusChoices.PAID
    )


def _order_points_already_awarded(order: Order) -> bool:
    return PointsTransaction.objects.filter(
        order=order,
        type=PointsTransaction.TypeChoices.EARNED,
    ).exists()


def _resolve_order_points_recipient_and_amount(*, order: Order, setting: Setting):
    if not order.customer_id:
        return None, 0

    fixed_points = int(setting.per_order_point or 0)
    earn_code = (order.earn_code or "").strip()
    if not earn_code:
        return order.customer, max(fixed_points, 0)

    earner = order.customer.__class__.objects.filter(earn_code__iexact=earn_code).first()
    if not earner:
        return order.customer, max(fixed_points, 0)

    if earner.pk == order.customer_id:
        return order.customer, max(fixed_points, 0)

    pct = Decimal(setting.per_order_commission or 0)
    if pct <= 0:
        return earner, 0
    points = int(((order.subtotal or Decimal("0")) * pct / Decimal("100")).to_integral_value(rounding="ROUND_FLOOR"))
    return earner, max(points, 0)


@transaction.atomic
def award_order_points_if_eligible(*, order):
    order = Order.objects.select_related("customer").select_for_update().get(pk=order.pk)
    if not _order_is_paid_and_delivered(order):
        return None
    if _order_points_already_awarded(order):
        return None
    setting = _get_setting_for_update()
    recipient, points = _resolve_order_points_recipient_and_amount(order=order, setting=setting)
    if not recipient or points <= 0:
        return None
    return create_points_transaction(
        user=recipient,
        points=points,
        tx_type=PointsTransaction.TypeChoices.EARNED,
        description=f"Points earned on order {order.order_number}",
        order=order,
    )


def apply_coupon_to_amount(*, coupon_code, amount):
    if not coupon_code:
        return Decimal("0"), None
    coupon = Coupon.objects.filter(code=coupon_code).first()
    if not coupon:
        raise BusinessLogicError("Coupon not found.")
    if not coupon.is_valid():
        raise BusinessLogicError("Coupon is not valid.")
    discount = coupon.calculate_discount(amount)
    return discount, coupon


@transaction.atomic
def process_order_payment_success(*, order, amount=None, description="Order payment completed"):
    order = Order.objects.select_for_update().get(pk=order.pk)
    if order.payment_status == Order.PaymentStatusChoices.PAID:
        return order

    setting = _get_setting_for_update()
    deposit_amount = Decimal(amount if amount is not None else order.total)
    if deposit_amount <= 0:
        raise BusinessLogicError("Deposit amount must be greater than zero.")

    balance_before = setting.balance
    setting.balance = balance_before + deposit_amount
    setting.save(update_fields=["balance", "updated_at"])

    order.paid_amount = order.paid_amount + deposit_amount
    order.payment_status = Order.PaymentStatusChoices.PAID
    if order.order_status == Order.OrderStatusChoices.PENDING:
        order.order_status = Order.OrderStatusChoices.PROCESSING
    order.save(update_fields=["paid_amount", "payment_status", "order_status", "updated_at"])

    Transaction.objects.create(
        user=order.customer,
        transaction_type=Transaction.TransactionTypeChoices.DEPOSIT,
        amount=deposit_amount,
        balance_before=balance_before,
        balance_after=setting.balance,
        order=order,
        reference_type="order",
        reference_id=order.id,
        description=description,
        status="completed",
        transaction_date=timezone.now(),
    )

    award_order_points_if_eligible(order=order)
    award_referral_points_for_order(order=order)
    return order


@transaction.atomic
def award_referral_points_for_order(*, order):
    if not order.customer:
        return None
    referral = (
        Referral.objects.select_for_update()
        .filter(referred_user=order.customer, status=Referral.StatusChoices.PENDING)
        .first()
    )
    if not referral:
        return None

    setting = _get_setting_for_update()
    points_to_award = int(setting.per_refer_point or 0)
    if points_to_award > 0:
        create_points_transaction(
            user=referral.referrer,
            points=points_to_award,
            tx_type=PointsTransaction.TypeChoices.EARNED,
            description=f"Referral reward for user {order.customer_id}",
            order=order,
        )
    referral.points_awarded = max(points_to_award, 0)
    referral.status = Referral.StatusChoices.AWARDED
    referral.save(update_fields=["points_awarded", "status", "updated_at"])
    return referral


@transaction.atomic
def refund_used_points_for_order_if_needed(*, order):
    order = Order.objects.select_related("customer").select_for_update().get(pk=order.pk)
    if not order.customer_id or order.points_used <= 0:
        return None
    if order.order_status != Order.OrderStatusChoices.CANCELLED and order.payment_status != Order.PaymentStatusChoices.REFUNDED:
        return None
    already_refunded = PointsTransaction.objects.filter(
        order=order,
        type=PointsTransaction.TypeChoices.REFUNDED,
        description=f"Points refunded for order {order.order_number}",
    ).exists()
    if already_refunded:
        return None
    return create_points_transaction(
        user=order.customer,
        points=order.points_used,
        tx_type=PointsTransaction.TypeChoices.REFUNDED,
        description=f"Points refunded for order {order.order_number}",
        order=order,
    )


@transaction.atomic
def approve_partial_payment(*, partial_payment, approved_by=None, note="Partial payment approved"):
    payment = PartialPayment.objects.select_for_update().get(pk=partial_payment.pk)
    if payment.payment_status == PartialPayment.PaymentStatusChoices.COMPLETED:
        return payment
    if payment.payment_status in {
        PartialPayment.PaymentStatusChoices.REJECTED,
        PartialPayment.PaymentStatusChoices.REFUNDED,
    }:
        raise BusinessLogicError("Cannot approve a rejected/refunded partial payment.")
    if payment.order_id:
        raise BusinessLogicError("Order-linked partial payments are no longer supported.")

    setting = _get_setting_for_update()
    balance_before = setting.balance
    setting.balance = balance_before + payment.amount
    setting.save(update_fields=["balance", "updated_at"])

    payment.payment_status = PartialPayment.PaymentStatusChoices.COMPLETED
    payment.approved_by = approved_by
    payment.approved_at = timezone.now()
    payment.processed_at = timezone.now()
    payment.notes = f"{payment.notes}\n{note}".strip()
    payment.save(
        update_fields=["payment_status", "approved_by", "approved_at", "processed_at", "notes", "updated_at"]
    )

    trans_user = None
    order_for_tx = None

    if payment.pre_booking_id:
        pb = PreBooking.objects.select_for_update().select_related("product", "customer").get(pk=payment.pre_booking_id)
        if trans_user is None and pb.customer_id:
            trans_user = pb.customer
        prod = pb.product
        if prod and prod.prebook_advance:
            due = (prod.prebook_advance_amount or Decimal("0")) * Decimal(pb.quantity)
            paid = (
                pb.partial_payments.filter(
                    payment_status=PartialPayment.PaymentStatusChoices.COMPLETED
                ).aggregate(s=Sum("amount"))["s"]
                or Decimal("0")
            )
            if due > 0 and paid >= due and pb.status == PreBooking.StatusChoices.PENDING:
                pb.status = PreBooking.StatusChoices.CONFIRMED
                pb.save(update_fields=["status", "updated_at"])

    Transaction.objects.create(
        user=trans_user,
        transaction_type=Transaction.TransactionTypeChoices.DEPOSIT,
        amount=payment.amount,
        balance_before=balance_before,
        balance_after=setting.balance,
        order=order_for_tx,
        reference_type="partial_payment",
        reference_id=payment.id,
        description=f"Partial payment {payment.payment_number}",
        status="completed",
    )
    return payment


@transaction.atomic
def reject_partial_payment(*, partial_payment, rejected_by=None, reason=""):
    payment = PartialPayment.objects.select_for_update().get(pk=partial_payment.pk)
    if payment.payment_status == PartialPayment.PaymentStatusChoices.COMPLETED:
        raise BusinessLogicError("Completed partial payment cannot be rejected.")
    if not reason:
        raise BusinessLogicError("Rejection reason is required.")
    payment.payment_status = PartialPayment.PaymentStatusChoices.REJECTED
    payment.rejected_by = rejected_by
    payment.rejected_at = timezone.now()
    payment.processed_at = timezone.now()
    payment.rejection_reason = reason
    payment.save(
        update_fields=[
            "payment_status",
            "rejected_by",
            "rejected_at",
            "processed_at",
            "rejection_reason",
            "updated_at",
        ]
    )
    return payment


@transaction.atomic
def approve_refund(*, refund, processed_by=None, admin_notes=""):
    refund_obj = Refund.objects.select_for_update().get(pk=refund.pk)
    if refund_obj.status == Refund.StatusChoices.APPROVED:
        return refund_obj
    if refund_obj.status == Refund.StatusChoices.REJECTED:
        raise BusinessLogicError("Rejected refund cannot be approved.")

    setting = _get_setting_for_update()
    if setting.balance < refund_obj.refund_amount:
        raise BusinessLogicError("Insufficient store balance to approve refund.")

    balance_before = setting.balance
    setting.balance = setting.balance - refund_obj.refund_amount
    setting.save(update_fields=["balance", "updated_at"])

    refund_obj.status = Refund.StatusChoices.APPROVED
    refund_obj.processed_at = timezone.now()
    refund_obj.processed_by = processed_by
    refund_obj.admin_notes = admin_notes or refund_obj.admin_notes
    refund_obj.save(update_fields=["status", "processed_at", "processed_by", "admin_notes", "updated_at"])

    Transaction.objects.create(
        user=refund_obj.customer,
        transaction_type=Transaction.TransactionTypeChoices.REFUND,
        amount=refund_obj.refund_amount,
        balance_before=balance_before,
        balance_after=setting.balance,
        order=refund_obj.order,
        reference_type="refund",
        reference_id=refund_obj.id,
        description=f"Refund for order {refund_obj.order.order_number}",
        status="completed",
    )

    order = Order.objects.select_for_update().get(pk=refund_obj.order_id)
    basis = order_paid_basis_for_refund(order)
    if basis > 0:
        approved_total = (
            Refund.objects.filter(order_id=order.pk, status=Refund.StatusChoices.APPROVED).aggregate(
                s=Sum("refund_amount")
            )["s"]
            or Decimal("0")
        )
        if approved_total >= basis and order.payment_status != Order.PaymentStatusChoices.REFUNDED:
            order.payment_status = Order.PaymentStatusChoices.REFUNDED
            order.save(update_fields=["payment_status", "updated_at"])

    return refund_obj


@transaction.atomic
def reject_refund(*, refund, processed_by=None, reason=""):
    refund_obj = Refund.objects.select_for_update().get(pk=refund.pk)
    if refund_obj.status == Refund.StatusChoices.APPROVED:
        raise BusinessLogicError("Approved refund cannot be rejected.")
    if not reason:
        raise BusinessLogicError("Rejected reason is required.")
    refund_obj.status = Refund.StatusChoices.REJECTED
    refund_obj.processed_at = timezone.now()
    refund_obj.processed_by = processed_by
    refund_obj.rejected_reason = reason
    refund_obj.save(
        update_fields=["status", "processed_at", "processed_by", "rejected_reason", "updated_at"]
    )
    return refund_obj


def submit_emi_application(*, customer, product, tenure_months, downpayment, customer_snapshot, financed_price=None):
    setting = Setting.objects.first()
    if not setting or not setting.emi_enable:
        raise BusinessLogicError("EMI is not enabled.")
    if not product.emi_eligible:
        raise BusinessLogicError("Product is not eligible for EMI.")
    base_price = Decimal(financed_price) if financed_price is not None else product.final_price
    if base_price < setting.emi_minimum_amount:
        raise BusinessLogicError("Product amount is below EMI minimum amount.")

    dp = Decimal(str(downpayment))
    pct = product.emi_downpayment_percentage or Decimal("0")
    if pct > 0:
        min_dp = (base_price * pct / Decimal("100")).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
        if dp < min_dp:
            raise BusinessLogicError(
                f"Down payment must be at least {min_dp} ({pct}% of the financed amount)."
            )

    principal = base_price - dp
    if principal <= 0:
        raise BusinessLogicError("Downpayment must be less than product price.")
    monthly_interest_rate = Decimal(setting.emi_interest_rate or 0) / Decimal("100")
    total_interest = principal * monthly_interest_rate * Decimal(tenure_months) / Decimal("12")
    total_amount = principal + total_interest
    emi_amount = total_amount / Decimal(tenure_months)

    return EmiApplication.objects.create(
        customer=customer,
        product=product,
        product_price=base_price,
        downpayment=dp,
        emi_amount=emi_amount,
        tenure_months=tenure_months,
        interest_rate=setting.emi_interest_rate,
        total_amount=total_amount,
        customer_name=customer_snapshot.get("name", ""),
        customer_email=customer_snapshot.get("email", ""),
        customer_phone=customer_snapshot.get("phone", ""),
        customer_address=customer_snapshot.get("address", ""),
        nid=customer_snapshot.get("nid", ""),
    )


def order_paid_basis_for_refund(order: Order) -> Decimal:
    """Money received toward the order that refund requests may draw from."""
    paid = order.paid_amount or Decimal("0")
    if paid > 0:
        return paid
    if order.payment_status == Order.PaymentStatusChoices.PAID:
        return order.total or Decimal("0")
    return Decimal("0")


def order_refund_reserved_total(order: Order) -> Decimal:
    """Sum of non-rejected refunds (pending + approved) for this order."""
    agg = (
        order.refunds.filter(status__in=(Refund.StatusChoices.PENDING, Refund.StatusChoices.APPROVED)).aggregate(
            s=Sum("refund_amount")
        )["s"]
    )
    return agg or Decimal("0")


def order_refund_available(order: Order) -> Decimal:
    return max(order_paid_basis_for_refund(order) - order_refund_reserved_total(order), Decimal("0"))

