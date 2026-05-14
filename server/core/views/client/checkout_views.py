"""Coupon validation and checkout."""
from __future__ import annotations

from decimal import Decimal
import logging
from uuid import uuid4

from django.db import transaction
from django.utils.dateparse import parse_datetime
from django.utils import timezone
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from core.api_json import order_detail_dict
from core.cart_variant_pricing import pricing_for_cart_line
from core.models import Coupon, Location, Order, OrderItem, PointsTransaction, Product, Setting, ShippingPlace, User
from core.services.business import (
    BusinessLogicError,
    apply_coupon_to_amount,
    create_points_transaction,
    effective_shipping_fee,
)
from core.services.sms_service import send_order_created_sms
from core.services.email_service import send_order_created_email
from core.views.client.cart_views import cart_queryset_for_request

logger = logging.getLogger(__name__)


def _payment_map(ui: str) -> str:
    m = {
        "esewa": "esewa",
        "khalti": "khalti",
        "bank": "bank_transfer",
        "bank_transfer": "bank_transfer",
        "qr": "qr_payment",
        "qr_payment": "qr_payment",
        "cod": "cash_on_delivery",
        "cash_on_delivery": "cash_on_delivery",
    }
    return m.get((ui or "").lower(), (ui or "")[:40])


@api_view(["POST"])
@permission_classes([AllowAny])
def validate_coupon(request):
    code = (request.data.get("code") or "").strip()
    try:
        subtotal = Decimal(str(request.data.get("subtotal") or "0"))
    except Exception:
        return Response({"detail": "Invalid subtotal."}, status=400)
    if not code:
        return Response({"discount": "0.00", "valid": False})
    try:
        discount, coupon = apply_coupon_to_amount(coupon_code=code, amount=subtotal)
    except BusinessLogicError as e:
        return Response({"detail": str(e), "valid": False}, status=400)
    return Response(
        {
            "valid": True,
            "discount": str(discount.quantize(Decimal("0.01"))),
            "discountType": coupon.discount_type if coupon else "",
            "code": code,
        }
    )


@api_view(["POST"])
@permission_classes([AllowAny])
def checkout_create(request):
    is_auth = request.user.is_authenticated
    if is_auth and getattr(request.user, "role", None) != User.RoleChoices.CUSTOMER:
        return Response({"detail": "Customers only."}, status=403)

    lines = list(cart_queryset_for_request(request))
    if not lines:
        return Response({"detail": "Cart is empty."}, status=400)

    # JSON and multipart form both expose .get() (QueryDict for multipart).
    payload = request.data

    if not is_auth:

        def gv(k: str, d: str = "") -> str:
            return str(payload.get(k) or d).strip()

        em = gv("email")
        if "@" not in em or len(em) < 5:
            return Response({"detail": "Valid email is required for guest checkout."}, status=400)
        if not gv("fullName") and not gv("shippingName"):
            return Response({"detail": "Full name is required for guest checkout."}, status=400)

    customer = request.user if is_auth else None

    subtotal = sum((ln.price * ln.quantity) for ln in lines)

    sp_id = request.data.get("shippingPlaceId")
    shipping_fee = Decimal("0")
    shipping_place = None
    if sp_id:
        shipping_place = ShippingPlace.objects.filter(pk=sp_id, status=True).first()
        if shipping_place:
            shipping_fee = shipping_place.price

    setting_row = Setting.objects.first()
    free_above = setting_row.free_shipping_above if setting_row else Decimal("20000")
    shipping_fee = effective_shipping_fee(
        subtotal=subtotal,
        place_price=shipping_fee,
        free_shipping_above=free_above,
    )
    coupon_code = (request.data.get("couponCode") or "").strip()
    coupon_discount = Decimal("0")
    coupon_type = ""
    if coupon_code:
        try:
            coupon_discount, coupon = apply_coupon_to_amount(coupon_code=coupon_code, amount=subtotal)
            coupon_type = coupon.discount_type if coupon else ""
        except BusinessLogicError:
            return Response({"detail": "Invalid coupon."}, status=400)

    total_discount = coupon_discount
    points_to_use = 0
    if is_auth:
        raw_points_to_use = payload.get("usePoints")
        if raw_points_to_use not in (None, ""):
            try:
                points_to_use = int(raw_points_to_use)
            except (TypeError, ValueError):
                return Response({"detail": "Invalid points value."}, status=400)
            if points_to_use < 0:
                return Response({"detail": "Points cannot be negative."}, status=400)
            if points_to_use > (customer.points if customer else 0):
                return Response({"detail": "Insufficient points balance."}, status=400)
    pre_points_total = subtotal + shipping_fee - total_discount
    if pre_points_total < 0:
        pre_points_total = Decimal("0")
    if points_to_use > int(pre_points_total):
        return Response({"detail": "Points cannot exceed order payable amount."}, status=400)
    total_discount += Decimal(points_to_use)
    total = subtotal + shipping_fee - total_discount
    if total < 0:
        total = Decimal("0")

    fully_settled = total == Decimal("0")

    same_billing = bool(payload.get("sameAsBilling", True))

    def g(k, d=""):
        return str(payload.get(k) or d)[:255]

    order_number = f"ORD-{timezone.now().strftime('%Y%m%d')}-{uuid4().hex[:8].upper()}"

    payment_method = _payment_map(str(payload.get("paymentMethod") or "cod"))
    earn_code = str(payload.get("earnCode") or request.headers.get("X-Earn-Code") or "").strip()[:32]

    initial_payment_status = (
        Order.PaymentStatusChoices.PAID if fully_settled else Order.PaymentStatusChoices.PENDING
    )
    initial_order_status = (
        Order.OrderStatusChoices.PROCESSING if fully_settled else Order.OrderStatusChoices.PENDING
    )

    with transaction.atomic():
        order = Order.objects.create(
            customer=customer,
            shipping_place=shipping_place,
            order_type=Order.OrderTypeChoices.DELIVERY,
            order_number=order_number,
            subtotal=subtotal,
            shipping_fee=shipping_fee,
            discount=total_discount,
            total=total,
            payment_method=payment_method,
            payment_status=initial_payment_status,
            order_status=initial_order_status,
            shipping_name=g("fullName") or g("shippingName"),
            shipping_email=g("email") or g("shippingEmail"),
            shipping_phone=g("phone") or g("shippingPhone"),
            shipping_country=g("country") or g("shippingCountry") or "Nepal",
            shipping_street_address=g("address") or g("shippingStreetAddress"),
            shipping_city=g("city") or g("shippingCity"),
            shipping_state=g("state") or g("shippingState"),
            shipping_postal_code=g("postalCode") or g("shippingPostalCode"),
            coupon_code=coupon_code if coupon_code else "",
            coupon_discount_amount=coupon_discount,
            coupon_discount_type=coupon_type,
            points_used=points_to_use if is_auth else 0,
            earn_code=earn_code,
        )
        if not same_billing:
            order.billing_name = g("billingName") or order.shipping_name
            order.billing_email = g("billingEmail") or order.shipping_email
            order.billing_phone = g("billingPhone") or order.shipping_phone
            order.billing_country = g("billingCountry") or order.shipping_country
            order.billing_street_address = g("billingAddress") or order.shipping_street_address
            order.billing_city = g("billingCity") or order.shipping_city
            order.billing_state = g("billingState") or order.shipping_state
            order.billing_postal_code = g("billingPostalCode") or order.shipping_postal_code
        else:
            order.billing_name = order.shipping_name
            order.billing_email = order.shipping_email
            order.billing_phone = order.shipping_phone
            order.billing_country = order.shipping_country
            order.billing_street_address = order.shipping_street_address
            order.billing_city = order.shipping_city
            order.billing_state = order.shipping_state
            order.billing_postal_code = order.shipping_postal_code
        order.calculate_totals()
        order.save()

        for ln in lines:
            if not ln.product:
                continue
            OrderItem.objects.create(
                order=order,
                product=ln.product,
                variant_combination=ln.variation_details
                or (str(ln.variations_data.get("combination") or "") if isinstance(ln.variations_data, dict) else ""),
                quantity=ln.quantity,
                price=Decimal("0") if ln.is_free_gift else ln.price,
                discount=Decimal("0"),
                is_free=bool(ln.is_free_gift),
            )
        cart_queryset_for_request(request).delete()
        if coupon_code:
            c = Coupon.objects.filter(code__iexact=coupon_code).first()
            if c:
                c.increment_used_count()
        if is_auth and points_to_use > 0:
            create_points_transaction(
                user=customer,
                points=-points_to_use,
                tx_type=PointsTransaction.TypeChoices.USED,
                description=f"Points used on order {order.order_number}",
                order=order,
            )

    order.refresh_from_db()
    order = Order.objects.prefetch_related("partial_payments").get(pk=order.pk)
    try:
        send_order_created_sms(order)
    except Exception:
        logger.exception("SMS send failed for checkout order create: order_id=%s", order.id)
    try:
        send_order_created_email(order)
    except Exception:
        logger.exception("Email send failed for checkout order create: order_id=%s", order.id)
    return Response(order_detail_dict(request, order), status=201)


@api_view(["POST"])
@permission_classes([AllowAny])
def pickup_checkout_create(request):
    is_auth = request.user.is_authenticated
    if not is_auth or getattr(request.user, "role", None) != User.RoleChoices.CUSTOMER:
        return Response({"detail": "Customer account required for pickup orders."}, status=403)

    payload = request.data
    try:
        product_id = int(payload.get("productId"))
    except (TypeError, ValueError):
        return Response({"detail": "productId is required."}, status=400)

    try:
        quantity = int(payload.get("quantity") or 1)
    except (TypeError, ValueError):
        return Response({"detail": "Invalid quantity."}, status=400)
    quantity = max(1, quantity)

    product = Product.objects.filter(pk=product_id, is_active=True).first()
    if not product:
        return Response({"detail": "Product not found."}, status=404)

    combination_key = str(payload.get("combinationKey") or "").strip()
    variations_data = {"combination": combination_key} if combination_key else {}
    unit_price, stock_avail = pricing_for_cart_line(product, variations_data)
    if stock_avail < quantity:
        return Response({"detail": "Insufficient stock."}, status=400)

    try:
        location_id = int(payload.get("pickupLocationId"))
    except (TypeError, ValueError):
        return Response({"detail": "pickupLocationId is required."}, status=400)
    pickup_location = Location.objects.filter(pk=location_id).first()
    if not pickup_location:
        return Response({"detail": "Pickup store not found."}, status=404)

    pickup_raw = str(payload.get("pickupDateTime") or "").strip()
    pickup_at = parse_datetime(pickup_raw)
    if pickup_at is None:
        return Response({"detail": "pickupDateTime must be a valid datetime."}, status=400)
    if timezone.is_naive(pickup_at):
        pickup_at = timezone.make_aware(pickup_at, timezone.get_current_timezone())
    if pickup_at <= timezone.now():
        return Response({"detail": "Pickup date/time must be in the future."}, status=400)

    full_name = str(payload.get("fullName") or "").strip()
    email = str(payload.get("email") or request.user.email or "").strip()
    phone = str(payload.get("phone") or request.user.phone or "").strip()
    if not full_name:
        return Response({"detail": "Full name is required."}, status=400)
    if "@" not in email:
        return Response({"detail": "Valid email is required."}, status=400)

    subtotal = unit_price * quantity
    shipping_fee = Decimal("0")

    points_to_use = 0
    raw_points_to_use = payload.get("usePoints")
    if raw_points_to_use not in (None, ""):
        try:
            points_to_use = int(raw_points_to_use)
        except (TypeError, ValueError):
            return Response({"detail": "Invalid points value."}, status=400)
        if points_to_use < 0:
            return Response({"detail": "Points cannot be negative."}, status=400)
        if points_to_use > request.user.points:
            return Response({"detail": "Insufficient points balance."}, status=400)
        if points_to_use > int(subtotal):
            return Response({"detail": "Points cannot exceed pickup order payable amount."}, status=400)

    discount = Decimal(points_to_use)
    total = subtotal - discount
    if total < 0:
        total = Decimal("0")

    order_number = f"ORD-{timezone.now().strftime('%Y%m%d')}-{uuid4().hex[:8].upper()}"
    payment_method = _payment_map(str(payload.get("paymentMethod") or "cod"))
    fully_settled = total == Decimal("0")

    with transaction.atomic():
        order = Order.objects.create(
            customer=request.user,
            order_type=Order.OrderTypeChoices.PICKUP,
            pickup_location=pickup_location,
            pickup_date_time=pickup_at,
            order_number=order_number,
            subtotal=subtotal,
            shipping_fee=shipping_fee,
            discount=discount,
            total=total,
            payment_method=payment_method,
            payment_status=Order.PaymentStatusChoices.PAID if fully_settled else Order.PaymentStatusChoices.PENDING,
            order_status=Order.OrderStatusChoices.PROCESSING if fully_settled else Order.OrderStatusChoices.PENDING,
            shipping_name=full_name[:120],
            shipping_email=email[:254],
            shipping_phone=phone[:30],
            points_used=points_to_use,
            shipping_country="",
            shipping_street_address="",
            shipping_city="",
            shipping_state="",
            shipping_postal_code="",
            billing_name=full_name[:120],
            billing_email=email[:254],
            billing_phone=phone[:30],
            billing_country="",
            billing_street_address="",
            billing_city="",
            billing_state="",
            billing_postal_code="",
        )
        OrderItem.objects.create(
            order=order,
            product=product,
            variant_combination=combination_key,
            quantity=quantity,
            price=unit_price,
            discount=Decimal("0"),
            is_free=False,
        )
        if product.free_product_id:
            OrderItem.objects.create(
                order=order,
                product=product.free_product,
                variant_combination="",
                quantity=quantity,
                price=Decimal("0"),
                discount=Decimal("0"),
                is_free=True,
            )
        if points_to_use > 0:
            create_points_transaction(
                user=request.user,
                points=-points_to_use,
                tx_type=PointsTransaction.TypeChoices.USED,
                description=f"Points used on pickup order {order.order_number}",
                order=order,
            )

    order = Order.objects.prefetch_related("partial_payments", "items__product").get(pk=order.pk)
    try:
        send_order_created_sms(order)
    except Exception:
        logger.exception("SMS send failed for pickup order create: order_id=%s", order.id)
    try:
        send_order_created_email(order)
    except Exception:
        logger.exception("Email send failed for pickup order create: order_id=%s", order.id)
    return Response(order_detail_dict(request, order), status=201)
