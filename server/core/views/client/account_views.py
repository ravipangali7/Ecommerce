"""Customer account APIs (JWT)."""
from __future__ import annotations

from decimal import Decimal, ROUND_UP
import logging
from uuid import uuid4

from django.core.exceptions import ValidationError
from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.utils.dateparse import parse_date, parse_time
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from core.api_json import (
    booking_customer_dict,
    booking_type_admin_dict,
    emi_application_dict,
    order_detail_dict,
    points_transaction_dict,
    prebooking_dict,
    product_list_dict,
    product_review_public_dict,
    refund_dict,
    referral_dict,
    setting_public_dict,
    wishlist_item_dict,
)
from core.cart_variant_pricing import pricing_for_cart_line
from core.models import (
    Booking,
    BookingType,
    EmiApplication,
    Order,
    OrderItem,
    PartialPayment,
    PointsTransaction,
    PreBooking,
    Product,
    ProductReview,
    Referral,
    Refund,
    Setting,
    User,
    Wishlist,
)
from core.permissions import IsCustomerRole
from core.services.business import (
    BusinessLogicError,
    order_refund_available,
    submit_emi_application,
)
from core.services.sms_service import send_prebooking_created_sms
from core.services.email_service import send_prebooking_created_email

logger = logging.getLogger(__name__)


def _require_customer(request):
    if getattr(request.user, "role", None) != User.RoleChoices.CUSTOMER:
        return Response({"detail": "Customer account required."}, status=403)
    return None


def _has_completed_paid_order_for_product(*, user_id: int, product_id: int) -> bool:
    """Customer bought this product on a fulfilled (delivered or completed) paid order."""
    return OrderItem.objects.filter(
        product_id=product_id,
        order__customer_id=user_id,
        order__order_status__in=(
            Order.OrderStatusChoices.COMPLETED,
            Order.OrderStatusChoices.DELIVERED,
        ),
        order__payment_status=Order.PaymentStatusChoices.PAID,
    ).exists()


def _advance_wallet_method(ui: str) -> str:
    raw = (ui or "").strip().lower()
    if raw in ("khalti",):
        return PartialPayment.PaymentMethodChoices.KHALTI
    if raw in ("bank", "bank_transfer"):
        return PartialPayment.PaymentMethodChoices.BANK_TRANSFER
    return PartialPayment.PaymentMethodChoices.ESEWA


@api_view(["GET"])
@permission_classes([IsAuthenticated, IsCustomerRole])
def account_dashboard_summary(request):
    err = _require_customer(request)
    if err:
        return err
    u = request.user
    orders = Order.objects.filter(customer=u)
    return Response(
        {
            "ordersCount": orders.count(),
            "wishlistCount": Wishlist.objects.filter(customer=u).count(),
            "points": u.points,
            "prebookingsCount": PreBooking.objects.filter(customer=u).count(),
            "bookingsCount": Booking.objects.filter(user=u).count(),
            "emiCount": EmiApplication.objects.filter(customer=u).count(),
            "pendingRefunds": Refund.objects.filter(customer=u, status=Refund.StatusChoices.PENDING).count(),
            "referralsCount": Referral.objects.filter(referrer=u).count(),
        }
    )


@api_view(["GET"])
@permission_classes([IsAuthenticated, IsCustomerRole])
def customer_order_list(request):
    err = _require_customer(request)
    if err:
        return err
    qs = (
        Order.objects.filter(customer=request.user)
        .prefetch_related("items__product", "partial_payments", "refunds")
        .order_by("-placed_at")
    )
    return Response([order_detail_dict(request, o) for o in qs])


@api_view(["GET"])
@permission_classes([IsAuthenticated, IsCustomerRole])
def customer_order_detail(request, pk: int):
    err = _require_customer(request)
    if err:
        return err
    o = get_object_or_404(
        Order.objects.prefetch_related("items__product", "partial_payments", "refunds"),
        pk=pk,
        customer=request.user,
    )
    return Response(order_detail_dict(request, o))


@api_view(["GET"])
@permission_classes([IsAuthenticated, IsCustomerRole])
def wishlist_list(request):
    err = _require_customer(request)
    if err:
        return err
    qs = (
        Wishlist.objects.filter(customer=request.user)
        .select_related("product", "product__free_product")
        .prefetch_related("product__images", "product__free_product__images")
    )
    return Response([wishlist_item_dict(request, w) for w in qs])


@api_view(["GET"])
@permission_classes([IsAuthenticated, IsCustomerRole])
def wishlist_count(request):
    err = _require_customer(request)
    if err:
        return err
    return Response({"count": Wishlist.objects.filter(customer=request.user).count()})


@api_view(["POST"])
@permission_classes([IsAuthenticated, IsCustomerRole])
def wishlist_add(request):
    err = _require_customer(request)
    if err:
        return err
    pid = request.data.get("productId")
    try:
        pid = int(pid)
    except (TypeError, ValueError):
        return Response({"detail": "productId required."}, status=400)
    product = get_object_or_404(Product, pk=pid, is_active=True)
    Wishlist.objects.get_or_create(customer=request.user, product=product)
    return Response({"detail": "ok"}, status=201)


@api_view(["DELETE"])
@permission_classes([IsAuthenticated, IsCustomerRole])
def wishlist_remove(request, product_id: int):
    err = _require_customer(request)
    if err:
        return err
    Wishlist.objects.filter(customer=request.user, product_id=product_id).delete()
    return Response(status=204)


@api_view(["GET"])
@permission_classes([IsAuthenticated, IsCustomerRole])
def points_transaction_list(request):
    err = _require_customer(request)
    if err:
        return err
    qs = PointsTransaction.objects.filter(user=request.user).order_by("-created_at")[:200]
    return Response([points_transaction_dict(tx) for tx in qs])


@api_view(["GET"])
@permission_classes([IsAuthenticated, IsCustomerRole])
def referral_list(request):
    err = _require_customer(request)
    if err:
        return err
    qs = Referral.objects.filter(referrer=request.user).select_related("referred_user").order_by("-created_at")
    return Response([referral_dict(r) for r in qs])


@api_view(["GET"])
@permission_classes([IsAuthenticated, IsCustomerRole])
def redeem_eligible_products(request):
    """
    All in-stock simple products eligible for points redemption at checkout.
    Point cost = catalog final unit price rounded up to whole points (matches checkout cap).
    `canAfford` is true when the customer's balance covers that cost.
    Variant-only products are omitted (price depends on chosen variant).
    """
    err = _require_customer(request)
    if err:
        return err
    user = User.objects.get(pk=request.user.pk)
    available = int(user.points or 0)
    setting = Setting.objects.first()
    rules = setting_public_dict(request, setting) if setting else {}

    # `final_price` is a Python @property on Product, not a DB column — order by real fields.
    qs = (
        Product.objects.filter(is_active=True, has_variations=False)
        .select_related("category", "brand", "free_product")
        .prefetch_related("images", "free_product__images")
        .order_by("price", "name")[:150]
    )
    rows: list[dict] = []
    for p in qs:
        unit_price, stock_avail = pricing_for_cart_line(p, {})
        if stock_avail <= 0:
            continue
        point_cost = int((unit_price or Decimal("0")).quantize(Decimal("1"), rounding=ROUND_UP))
        if point_cost <= 0:
            continue
        d = product_list_dict(request, p)
        d["pointCost"] = point_cost
        d["stock"] = stock_avail
        d["canAfford"] = point_cost <= available
        rows.append(d)

    rows.sort(
        key=lambda r: (
            0 if r.get("canAfford") else 1,
            r.get("pointCost", 0),
            r.get("name") or "",
        )
    )
    rows = rows[:80]

    return Response(
        {
            "availablePoints": available,
            "earnCode": user.earn_code or "",
            "referralCode": user.referral_code or "",
            "rules": {
                "perOrderPoint": rules.get("perOrderPoint", 0),
                "perReferPoint": rules.get("perReferPoint", 0),
                "perOrderCommission": rules.get("perOrderCommission", "0.00"),
            },
            "products": rows,
        }
    )


@api_view(["GET"])
@permission_classes([IsAuthenticated, IsCustomerRole])
def prebooking_list(request):
    err = _require_customer(request)
    if err:
        return err
    qs = (
        PreBooking.objects.filter(customer=request.user)
        .select_related("product")
        .prefetch_related("product__images", "partial_payments")
        .order_by("-created_at")
    )
    return Response([prebooking_dict(pb, request) for pb in qs])


@api_view(["POST"])
@permission_classes([IsAuthenticated, IsCustomerRole])
def prebooking_create(request):
    err = _require_customer(request)
    if err:
        return err
    try:
        pid = int(request.data.get("productId"))
        qty = int(request.data.get("quantity") or 1)
    except (TypeError, ValueError):
        return Response({"detail": "productId and quantity required."}, status=400)
    product = get_object_or_404(Product, pk=pid, is_active=True)
    if not product.prebook_advance:
        return Response({"detail": "Product does not allow pre-booking."}, status=400)
    existing = PreBooking.objects.filter(
        customer=request.user,
        product=product,
        status__in=(PreBooking.StatusChoices.PENDING, PreBooking.StatusChoices.CONFIRMED),
    ).exists()
    if existing:
        return Response(
            {"detail": "You already have a pending or confirmed pre-booking for this product."},
            status=400,
        )
    quantity = max(1, qty)
    due = (product.prebook_advance_amount or Decimal("0")) * Decimal(quantity)
    if due <= 0:
        return Response({"detail": "Invalid advance amount on product."}, status=400)
    proof = request.FILES.get("paymentProof") or request.FILES.get("payment_proof")
    if not proof:
        return Response({"detail": "Advance payment proof image is required to place this pre-booking."}, status=400)
    pm = _advance_wallet_method(str(request.data.get("paymentMethod") or request.data.get("payment_method") or ""))
    pn = f"PP-{timezone.now().strftime('%Y%m%d')}-{uuid4().hex[:8].upper()}"
    with transaction.atomic():
        pb = PreBooking.objects.create(
            customer=request.user,
            product=product,
            quantity=quantity,
            notes=str(request.data.get("notes") or "")[:2000],
        )
        PartialPayment.objects.create(
            pre_booking=pb,
            payment_number=pn,
            amount=due,
            payment_method=pm,
            payment_status=PartialPayment.PaymentStatusChoices.PENDING,
            created_by=request.user,
            notes="Pre-booking advance (pending staff verification).",
            payment_screenshot=proof,
        )
    pb = (
        PreBooking.objects.select_related("product")
        .prefetch_related("product__images", "partial_payments")
        .get(pk=pb.pk)
    )
    try:
        send_prebooking_created_sms(pb)
    except Exception:
        logger.exception("SMS send failed for pre-booking create: prebooking_id=%s", pb.id)
    try:
        send_prebooking_created_email(pb)
    except Exception:
        logger.exception("Email send failed for pre-booking create: prebooking_id=%s", pb.id)
    return Response(prebooking_dict(pb, request), status=201)


@api_view(["POST"])
@permission_classes([IsAuthenticated, IsCustomerRole])
def prebooking_advance_payment_submit(request, pk: int):
    err = _require_customer(request)
    if err:
        return err
    pb = get_object_or_404(
        PreBooking.objects.select_related("product").prefetch_related("partial_payments"),
        pk=pk,
        customer=request.user,
    )
    if pb.status != PreBooking.StatusChoices.PENDING:
        return Response({"detail": "Advance payment can only be submitted for pending pre-bookings."}, status=400)
    product = pb.product
    if not product or not product.prebook_advance:
        return Response({"detail": "No advance payment is required for this pre-booking."}, status=400)
    due = (product.prebook_advance_amount or Decimal("0")) * Decimal(pb.quantity)
    if due <= 0:
        return Response({"detail": "Invalid advance amount on product."}, status=400)
    paid = sum(
        pp.amount
        for pp in pb.partial_payments.all()
        if pp.payment_status == PartialPayment.PaymentStatusChoices.COMPLETED
    )
    if paid >= due:
        return Response({"detail": "Advance is already fully paid."}, status=400)
    if pb.partial_payments.filter(payment_status=PartialPayment.PaymentStatusChoices.PENDING).exists():
        return Response({"detail": "A payment proof is already awaiting verification."}, status=400)
    proof = request.FILES.get("paymentProof") or request.FILES.get("payment_proof")
    if not proof:
        return Response({"detail": "Payment proof image is required."}, status=400)
    pm = _advance_wallet_method(str(request.data.get("paymentMethod") or request.data.get("payment_method") or ""))
    pn = f"PP-{timezone.now().strftime('%Y%m%d')}-{uuid4().hex[:8].upper()}"
    with transaction.atomic():
        PartialPayment.objects.create(
            pre_booking=pb,
            payment_number=pn,
            amount=due,
            payment_method=pm,
            payment_status=PartialPayment.PaymentStatusChoices.PENDING,
            created_by=request.user,
            notes="Pre-booking advance (pending staff verification).",
            payment_screenshot=proof,
        )
    pb = (
        PreBooking.objects.select_related("product")
        .prefetch_related("product__images", "partial_payments")
        .get(pk=pb.pk)
    )
    return Response(prebooking_dict(pb, request), status=201)


@api_view(["GET"])
@permission_classes([IsAuthenticated, IsCustomerRole])
def refund_list(request):
    err = _require_customer(request)
    if err:
        return err
    qs = Refund.objects.filter(customer=request.user).select_related("order").order_by("-created_at")
    return Response([refund_dict(r) for r in qs])


@api_view(["POST"])
@permission_classes([IsAuthenticated, IsCustomerRole])
def refund_create(request):
    err = _require_customer(request)
    if err:
        return err
    try:
        oid = int(request.data.get("orderId"))
        refund_amount = Decimal(str(request.data.get("refundAmount") or "0"))
    except Exception:
        return Response({"detail": "orderId and refundAmount required."}, status=400)
    order = get_object_or_404(Order, pk=oid, customer=request.user)
    available = order_refund_available(order)
    if refund_amount <= 0:
        return Response({"detail": "Refund amount must be greater than zero."}, status=400)
    if available <= 0:
        return Response({"detail": "Nothing is available to refund for this order yet."}, status=400)
    if refund_amount > available:
        return Response(
            {"detail": f"Refund cannot exceed available amount ({available.quantize(Decimal('0.01'))})."},
            status=400,
        )
    reason = str(request.data.get("reason") or "")[:2000]
    r = Refund.objects.create(
        customer=request.user,
        order=order,
        order_amount=order.total,
        refund_amount=refund_amount,
        customer_reason=reason,
        status=Refund.StatusChoices.PENDING,
    )
    return Response(refund_dict(r), status=201)


@api_view(["GET"])
@permission_classes([IsAuthenticated, IsCustomerRole])
def emi_list(request):
    err = _require_customer(request)
    if err:
        return err
    qs = (
        EmiApplication.objects.filter(customer=request.user)
        .select_related("product")
        .prefetch_related("product__images")
        .order_by("-created_at")
    )
    return Response([emi_application_dict(e, request) for e in qs])


@api_view(["POST"])
@permission_classes([IsAuthenticated, IsCustomerRole])
def emi_create(request):
    err = _require_customer(request)
    if err:
        return err
    try:
        pid = int(request.data.get("productId"))
        tenure = int(request.data.get("tenureMonths") or 3)
        downpayment = Decimal(str(request.data.get("downpayment") or "0"))
    except Exception:
        return Response({"detail": "Invalid payload."}, status=400)
    product = get_object_or_404(Product, pk=pid, is_active=True)
    combination_key = str(request.data.get("combinationKey") or "").strip()
    if combination_key:
        financed_price, _st = pricing_for_cart_line(product, {"combination": combination_key})
    else:
        financed_price = None
    snap = {
        "name": str(request.data.get("customerName") or request.user.get_full_name() or ""),
        "email": str(request.data.get("customerEmail") or request.user.email),
        "phone": str(request.data.get("customerPhone") or request.user.phone or ""),
        "address": str(request.data.get("customerAddress") or ""),
        "nid": str(request.data.get("nid") or ""),
    }
    try:
        app = submit_emi_application(
            customer=request.user,
            product=product,
            tenure_months=tenure,
            downpayment=downpayment,
            customer_snapshot=snap,
            financed_price=financed_price,
        )
    except BusinessLogicError as e:
        return Response({"detail": str(e)}, status=400)
    app = EmiApplication.objects.select_related("product").prefetch_related("product__images").get(pk=app.pk)
    return Response(emi_application_dict(app, request), status=201)


@api_view(["GET"])
@permission_classes([IsAuthenticated, IsCustomerRole])
def emi_detail(request, pk: int):
    err = _require_customer(request)
    if err:
        return err
    e = get_object_or_404(
        EmiApplication.objects.select_related("product").prefetch_related("product__images"),
        pk=pk,
        customer=request.user,
    )
    return Response(emi_application_dict(e, request))


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def customer_booking_types(request):
    qs = BookingType.objects.all().order_by("name", "id")
    return Response([booking_type_admin_dict(bt) for bt in qs])


@api_view(["GET", "POST"])
@permission_classes([IsAuthenticated])
def customer_booking_list(request):
    u = request.user
    if request.method == "GET":
        qs = Booking.objects.filter(user=u).select_related("booking_type").order_by("-date", "-time", "-id")
        return Response([booking_customer_dict(b) for b in qs])

    data = request.data
    name = str(data.get("name") or u.get_full_name() or u.email or "").strip()
    email = str(data.get("email") or u.email or "").strip()
    if not name:
        return Response({"name": ["Required"]}, status=400)
    if not email:
        return Response({"email": ["Required"]}, status=400)
    raw_date = data.get("date")
    parsed_date = parse_date(str(raw_date).strip()) if raw_date else None
    if not parsed_date:
        return Response({"date": ["Valid date required (YYYY-MM-DD)"]}, status=400)
    raw_time = data.get("time")
    parsed_time = parse_time(str(raw_time).strip()) if raw_time else None
    if not parsed_time:
        return Response({"time": ["Valid time required (HH:MM)"]}, status=400)
    try:
        bt_id = int(data.get("bookingTypeId"))
    except (TypeError, ValueError):
        bt_id = 0
    if not bt_id or not BookingType.objects.filter(pk=bt_id).exists():
        return Response({"bookingTypeId": ["Valid booking type required"]}, status=400)

    booking = Booking(
        user=u,
        name=name[:120],
        email=email,
        date=parsed_date,
        time=parsed_time,
        booking_type_id=bt_id,
        status=Booking.StatusChoices.PENDING,
    )
    try:
        booking.full_clean()
    except ValidationError as exc:
        return Response(exc.message_dict, status=400)
    booking.save()
    booking = Booking.objects.select_related("booking_type").get(pk=booking.pk)
    return Response(booking_customer_dict(booking), status=201)


@api_view(["GET", "PATCH"])
@permission_classes([IsAuthenticated])
def customer_booking_detail(request, pk: int):
    booking = get_object_or_404(
        Booking.objects.select_related("booking_type"),
        pk=pk,
        user=request.user,
    )
    if request.method == "GET":
        return Response(booking_customer_dict(booking))
    want = str(request.data.get("status") or "").strip().lower()
    if want == Booking.StatusChoices.CANCELLED and booking.status == Booking.StatusChoices.PENDING:
        booking.status = Booking.StatusChoices.CANCELLED
        booking.save(update_fields=["status", "updated_at"])
        booking.refresh_from_db()
        return Response(booking_customer_dict(booking))
    return Response({"detail": "Only pending bookings can be cancelled."}, status=400)


@api_view(["GET", "PATCH"])
@permission_classes([IsAuthenticated, IsCustomerRole])
def prebooking_detail(request, pk: int):
    err = _require_customer(request)
    if err:
        return err
    pb = get_object_or_404(
        PreBooking.objects.select_related("product").prefetch_related("product__images", "partial_payments"),
        pk=pk,
        customer=request.user,
    )
    if request.method == "GET":
        return Response(prebooking_dict(pb, request))
    want = str(request.data.get("status") or "")
    if want == PreBooking.StatusChoices.CANCELLED and pb.status == PreBooking.StatusChoices.PENDING:
        pb.status = PreBooking.StatusChoices.CANCELLED
        pb.save(update_fields=["status", "updated_at"])
        return Response(prebooking_dict(pb, request))
    return Response({"detail": "Only pending pre-bookings can be cancelled via this action."}, status=400)


@api_view(["GET"])
@permission_classes([IsAuthenticated, IsCustomerRole])
def product_reviews_for_product(request, product_id: int):
    err = _require_customer(request)
    if err:
        return err
    qs = ProductReview.objects.filter(product_id=product_id, is_approved=True).select_related("customer")[:100]
    return Response([product_review_public_dict(request, r) for r in qs])


@api_view(["GET"])
@permission_classes([IsAuthenticated, IsCustomerRole])
def product_review_eligibility(request, product_id: int):
    """Whether the signed-in customer may submit a review (completed + paid order; not already submitted)."""
    err = _require_customer(request)
    if err:
        return err
    if not Product.objects.filter(pk=product_id, is_active=True).exists():
        return Response({"detail": "Not found."}, status=404)
    uid = request.user.id
    purchased = _has_completed_paid_order_for_product(user_id=uid, product_id=product_id)
    existing = ProductReview.objects.filter(customer_id=uid, product_id=product_id).first()
    can_write = purchased and existing is None
    return Response(
        {
            "purchasedDeliveredPaid": purchased,
            "canWriteReview": can_write,
            "pendingApproval": bool(existing and not existing.is_approved),
            "hasApprovedReview": bool(existing and existing.is_approved),
        }
    )


@api_view(["POST"])
@permission_classes([IsAuthenticated, IsCustomerRole])
def product_review_create(request, product_id: int):
    err = _require_customer(request)
    if err:
        return err
    product = get_object_or_404(Product, pk=product_id, is_active=True)
    if not _has_completed_paid_order_for_product(user_id=request.user.id, product_id=product_id):
        return Response(
            {
                "detail": "You can only review products from a completed order with payment marked paid.",
            },
            status=status.HTTP_400_BAD_REQUEST,
        )
    if ProductReview.objects.filter(customer=request.user, product=product).exists():
        return Response({"detail": "You already submitted a review for this product."}, status=status.HTTP_400_BAD_REQUEST)
    rating = int(request.data.get("rating") or 5)
    rating = max(1, min(5, rating))
    text = str(request.data.get("review") or "")[:5000]
    if not text.strip():
        return Response({"detail": "Review text is required."}, status=status.HTTP_400_BAD_REQUEST)
    r = ProductReview.objects.create(
        customer=request.user,
        product=product,
        rating=rating,
        review=text.strip(),
        is_approved=False,
    )
    return Response(product_review_public_dict(request, r), status=201)
