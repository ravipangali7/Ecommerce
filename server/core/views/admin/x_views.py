"""Additional admin API endpoints (function-based). Prefix: /api/admin/ — see dynamic.md."""
from __future__ import annotations

from decimal import Decimal
import logging
from uuid import uuid4

from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status as http_status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from core.api_json import (
    coupon_admin_dict,
    customer_admin_dict,
    emi_application_admin_dict,
    ncm_admin_list_status_dict,
    order_admin_detail_dict,
    order_admin_list_dict,
    order_detail_dict,
    prebooking_admin_dict,
    product_list_dict,
    setting_admin_dict,
)
from core.cart_variant_pricing import pricing_for_cart_line
from core.models import (
    Coupon,
    EmiApplication,
    Order,
    OrderItem,
    PointsTransaction,
    PreBooking,
    Product,
    Setting,
    ShippingPlace,
    User,
)
from core.order_inventory import (
    FulfillmentInventoryError,
    apply_order_fulfillment_inventory_deduction,
    order_entering_fulfillment,
    validate_order_fulfillment_inventory,
)
from core.permissions import IsAdminRole
from core.views.admin.admin_list_query import admin_list_response
from core.services.business import (
    BusinessLogicError,
    apply_coupon_to_amount,
    award_order_points_if_eligible,
    award_referral_points_for_order,
    create_points_transaction,
    effective_shipping_fee,
    refund_used_points_for_order_if_needed,
)
from core.services.ncm_service import (
    NcmApiError,
    NcmConfigError,
    create_shipment_from_order,
    ncm_add_order_comment,
    ncm_get_order_comments,
    refresh_ncm_tracking,
)
from core.services.sms_service import (
    send_order_created_sms,
    send_order_status_changed_sms,
    send_prebooking_status_changed_sms,
)
from core.services.email_service import (
    send_order_created_email,
    send_order_status_changed_email,
    send_prebooking_status_changed_email,
)

logger = logging.getLogger(__name__)


def _get_or_create_setting() -> Setting:
    s = Setting.objects.first()
    if s:
        return s
    return Setting.objects.create(site_name="Ecommerce Store")


def _setting_response(request, s: Setting):
    return setting_admin_dict(request, s)


@api_view(["GET"])
@permission_classes([IsAuthenticated, IsAdminRole])
def admin_product_list(request):
    qs = Product.objects.select_related("category", "brand").prefetch_related("images").order_by("-created_at")
    return Response([product_list_dict(request, p) for p in qs])


@api_view(["GET"])
@permission_classes([IsAuthenticated, IsAdminRole])
def admin_order_list(request):
    base = Order.objects.select_related("customer", "shipping_place", "pickup_location").prefetch_related(
        "items__product",
        "partial_payments",
    )

    def _filters(qs, req):
        os_ = (req.GET.get("orderStatus") or "").strip()
        if os_:
            qs = qs.filter(order_status=os_)
        ps = (req.GET.get("paymentStatus") or "").strip()
        if ps:
            qs = qs.filter(payment_status=ps)
        ot = (req.GET.get("orderType") or "").strip()
        if ot:
            qs = qs.filter(order_type=ot)
        return qs

    payload = admin_list_response(
        request,
        base,
        search_fields=(
            "order_number",
            "customer__email",
            "customer__first_name",
            "customer__last_name",
            "customer__phone",
            "shipping_name",
            "shipping_email",
            "shipping_phone",
            "coupon_code",
            "items__product__name",
            "items__product__sku",
        ),
        sort_map={
            "placedAt": "placed_at",
            "id": "id",
            "total": "total",
            "orderNumber": "order_number",
            "orderStatus": "order_status",
            "paymentStatus": "payment_status",
            "orderType": "order_type",
        },
        default_order=("-placed_at",),
        serialize=lambda o: order_admin_list_dict(request, o),
        apply_filters=_filters,
    )
    return Response(payload)


MAX_NCM_BULK_REFRESH = 25


@api_view(["POST"])
@permission_classes([IsAuthenticated, IsAdminRole])
def admin_orders_ncm_refresh_bulk(request):
    """Refresh NCM tracking for many orders in one request (sequential NCM calls)."""
    data = request.data if isinstance(request.data, dict) else {}
    raw_ids = data.get("orderIds") or data.get("ids")
    if not isinstance(raw_ids, list) or not raw_ids:
        return Response({"detail": "orderIds must be a non-empty array of order ids."}, status=http_status.HTTP_400_BAD_REQUEST)

    seen: set[int] = set()
    order_ids: list[int] = []
    for x in raw_ids[: MAX_NCM_BULK_REFRESH + 5]:
        try:
            pk = int(x)
        except (TypeError, ValueError):
            continue
        if pk <= 0 or pk in seen:
            continue
        seen.add(pk)
        order_ids.append(pk)
        if len(order_ids) >= MAX_NCM_BULK_REFRESH:
            break

    if not order_ids:
        return Response({"detail": "No valid order ids."}, status=http_status.HTTP_400_BAD_REQUEST)

    results: list[dict] = []
    for pk in order_ids:
        o = Order.objects.filter(pk=pk).first()
        if not o:
            results.append({"id": pk, "ok": False, "detail": "Order not found."})
            continue
        if not (o.ncm_track_id or o.ncm_vendor_order_id):
            results.append({"id": pk, "ok": False, "detail": "No NCM vendor order id or track id on this order."})
            continue
        try:
            r = refresh_ncm_tracking(o)
        except NcmConfigError as e:
            return Response({"detail": str(e), "results": results}, status=http_status.HTTP_501_NOT_IMPLEMENTED)
        except NcmApiError as e:
            code = e.status_code or http_status.HTTP_502_BAD_GATEWAY
            if not (400 <= code < 600):
                code = http_status.HTTP_502_BAD_GATEWAY
            results.append({"id": pk, "ok": False, "detail": str(e), "ncmErrorStatus": code})
            continue

        if not r.get("ok"):
            results.append({"id": pk, "ok": False, "detail": r.get("detail", "Nothing to refresh.")})
            continue

        o.refresh_from_db()
        row: dict = {"id": pk, "ok": True, **ncm_admin_list_status_dict(request, o)}
        results.append(row)

    return Response({"results": results})


def _admin_order_queryset():
    return (
        Order.objects.select_related("customer", "shipping_place")
        .prefetch_related("items__product", "partial_payments")
    )


@api_view(["GET", "PATCH"])
@permission_classes([IsAuthenticated, IsAdminRole])
def admin_order_detail(request, pk: int):
    o = get_object_or_404(_admin_order_queryset(), pk=pk)
    if request.method == "GET":
        return Response(order_admin_detail_dict(request, o))

    data = request.data if isinstance(request.data, dict) else {}
    allowed_os = {c for c, _ in Order.OrderStatusChoices.choices}
    allowed_ps = {c for c, _ in Order.PaymentStatusChoices.choices}

    try:
        with transaction.atomic():
            locked = get_object_or_404(
                Order.objects.select_related("customer", "shipping_place")
                .prefetch_related("items__product", "partial_payments")
                .select_for_update(),
                pk=pk,
            )
            prev_os = locked.order_status
            changed = False
            new_os: str | None = None

            if "orderStatus" in data:
                os_ = str(data.get("orderStatus") or "").strip()
                if os_ not in allowed_os:
                    return Response({"detail": "Invalid order status."}, status=http_status.HTTP_400_BAD_REQUEST)
                new_os = os_
                if order_entering_fulfillment(previous_status=prev_os, new_status=new_os):
                    if locked.inventory_deducted_at is None:
                        validate_order_fulfillment_inventory(locked)
                locked.order_status = os_
                if locked.order_status == Order.OrderStatusChoices.CANCELLED:
                    if not locked.cancelled_at:
                        locked.cancelled_at = timezone.now()
                else:
                    locked.cancelled_at = None
                changed = True

            if "paymentStatus" in data:
                ps = str(data.get("paymentStatus") or "").strip()
                if ps not in allowed_ps:
                    return Response({"detail": "Invalid payment status."}, status=http_status.HTTP_400_BAD_REQUEST)
                locked.payment_status = ps
                changed = True

            if "adminNote" in data:
                locked.admin_note = str(data.get("adminNote") or "")[:8000]
                changed = True

            if not changed:
                return Response({"detail": "No valid fields to update."}, status=http_status.HTTP_400_BAD_REQUEST)

            if new_os is not None and order_entering_fulfillment(previous_status=prev_os, new_status=new_os):
                if locked.inventory_deducted_at is None:
                    apply_order_fulfillment_inventory_deduction(locked)

            locked.save()
            award_order_points_if_eligible(order=locked)
            award_referral_points_for_order(order=locked)
            refund_used_points_for_order_if_needed(order=locked)
    except FulfillmentInventoryError as e:
        return Response({"detail": str(e)}, status=http_status.HTTP_400_BAD_REQUEST)
    except BusinessLogicError as e:
        return Response({"detail": str(e)}, status=http_status.HTTP_400_BAD_REQUEST)

    o = get_object_or_404(_admin_order_queryset(), pk=pk)
    if new_os is not None and new_os != prev_os:
        try:
            send_order_status_changed_sms(o, prev_os)
        except Exception:
            logger.exception("SMS send failed for admin order status update: order_id=%s", o.id)
        try:
            send_order_status_changed_email(o, prev_os)
        except Exception:
            logger.exception("Email send failed for admin order status update: order_id=%s", o.id)
    return Response(order_admin_detail_dict(request, o))


@api_view(["POST"])
@permission_classes([IsAuthenticated, IsAdminRole])
def admin_order_ncm_shipment(request, pk: int):
    o = get_object_or_404(_admin_order_queryset(), pk=pk)
    if o.ncm_vendor_order_id:
        return Response(
            {"detail": "This order already has an NCM shipment. Use Refresh courier status or NCM order comments."},
            status=http_status.HTTP_400_BAD_REQUEST,
        )
    data = request.data if isinstance(request.data, dict) else {}
    delivery_type = str(data.get("deliveryType") or "").strip()
    fbranch = str(data.get("fbranch") or "").strip()
    branch = str(data.get("branch") or "").strip()
    if not delivery_type or not fbranch or not branch:
        return Response(
            {"detail": "deliveryType, fbranch, and branch are required."},
            status=http_status.HTTP_400_BAD_REQUEST,
        )
    package = str(data.get("package") or "").strip() or None
    instruction = str(data.get("instruction") or "").strip() or None
    weight = str(data.get("weight") or "").strip() or None
    try:
        create_shipment_from_order(
            o,
            delivery_type=delivery_type,
            fbranch=fbranch,
            branch=branch,
            package=package,
            instruction=instruction,
            weight=weight,
        )
    except NcmConfigError as e:
        return Response({"detail": str(e)}, status=http_status.HTTP_501_NOT_IMPLEMENTED)
    except NcmApiError as e:
        code = e.status_code or http_status.HTTP_502_BAD_GATEWAY
        if code == http_status.HTTP_400_BAD_REQUEST:
            pass
        elif not (400 <= code < 600):
            code = http_status.HTTP_502_BAD_GATEWAY
        return Response({"detail": str(e), "body": e.body}, status=code)

    o = get_object_or_404(_admin_order_queryset(), pk=pk)
    return Response(order_admin_detail_dict(request, o))


@api_view(["POST"])
@permission_classes([IsAuthenticated, IsAdminRole])
def admin_order_ncm_refresh(request, pk: int):
    o = get_object_or_404(_admin_order_queryset(), pk=pk)
    try:
        result = refresh_ncm_tracking(o)
    except NcmConfigError as e:
        return Response({"detail": str(e)}, status=http_status.HTTP_501_NOT_IMPLEMENTED)
    except NcmApiError as e:
        code = e.status_code or http_status.HTTP_502_BAD_GATEWAY
        return Response({"detail": str(e), "body": e.body}, status=code)

    if not result.get("ok"):
        return Response({"detail": result.get("detail", "Nothing to refresh.")}, status=http_status.HTTP_400_BAD_REQUEST)

    o = get_object_or_404(_admin_order_queryset(), pk=pk)
    return Response(order_admin_detail_dict(request, o))


def _ncm_comment_row_public(row: dict) -> dict:
    return {
        "orderId": row.get("orderid"),
        "comments": str(row.get("comments") or row.get("comment") or ""),
        "addedBy": str(row.get("addedBy") or ""),
        "addedTime": str(row.get("added_time") or row.get("addedTime") or ""),
    }


@api_view(["GET", "POST"])
@permission_classes([IsAuthenticated, IsAdminRole])
def admin_order_ncm_comments(request, pk: int):
    o = get_object_or_404(_admin_order_queryset(), pk=pk)
    if not o.ncm_vendor_order_id:
        return Response(
            {"detail": "Create an NCM shipment first to use order comments."},
            status=http_status.HTTP_400_BAD_REQUEST,
        )
    oid = int(o.ncm_vendor_order_id)

    if request.method == "GET":
        try:
            rows = ncm_get_order_comments(oid)
        except NcmConfigError as e:
            return Response({"detail": str(e)}, status=http_status.HTTP_501_NOT_IMPLEMENTED)
        except NcmApiError as e:
            code = e.status_code or http_status.HTTP_502_BAD_GATEWAY
            return Response({"detail": str(e), "body": e.body}, status=code)
        return Response({"comments": [_ncm_comment_row_public(r) for r in rows]})

    data = request.data if isinstance(request.data, dict) else {}
    text = str(data.get("comment") or "").strip()
    if not text:
        return Response({"detail": "comment is required."}, status=http_status.HTTP_400_BAD_REQUEST)
    try:
        ncm_add_order_comment(oid, text)
    except NcmConfigError as e:
        return Response({"detail": str(e)}, status=http_status.HTTP_501_NOT_IMPLEMENTED)
    except NcmApiError as e:
        code = e.status_code or http_status.HTTP_502_BAD_GATEWAY
        if code == http_status.HTTP_400_BAD_REQUEST:
            pass
        elif not (400 <= code < 600):
            code = http_status.HTTP_502_BAD_GATEWAY
        return Response({"detail": str(e), "body": e.body}, status=code)

    try:
        rows = ncm_get_order_comments(oid)
    except NcmConfigError as e:
        return Response({"detail": str(e)}, status=http_status.HTTP_501_NOT_IMPLEMENTED)
    except NcmApiError as e:
        code = e.status_code or http_status.HTTP_502_BAD_GATEWAY
        return Response({"detail": str(e), "body": e.body}, status=code)

    return Response({"comments": [_ncm_comment_row_public(r) for r in rows]})


def _pos_payment_map(ui: str) -> str:
    m = {
        "esewa": "esewa",
        "khalti": "khalti",
        "bank": "bank_transfer",
        "bank_transfer": "bank_transfer",
        "qr": "qr_payment",
        "qr_payment": "qr_payment",
        "cod": "cash_on_delivery",
        "cash_on_delivery": "cash_on_delivery",
        "cash": "cash",
    }
    return m.get((ui or "").lower(), (ui or "")[:40])


def _truthy_pos(val) -> bool:
    if val is True:
        return True
    if val is False or val is None:
        return False
    return str(val).strip().lower() in ("1", "true", "yes", "on")


@api_view(["POST"])
@permission_classes([IsAuthenticated, IsAdminRole])
def admin_pos_create_order(request):
    """
    Create an order from the admin POS (no storefront cart). Lines are priced with the same
    variant rules as the customer cart.
    """
    data = request.data if isinstance(request.data, dict) else {}
    raw_lines = data.get("lines")
    if not isinstance(raw_lines, list) or not raw_lines:
        return Response({"detail": "Add at least one line item (lines array)."}, status=http_status.HTTP_400_BAD_REQUEST)

    customer = None
    cid = data.get("customerId")
    if cid is not None and str(cid).strip() != "":
        try:
            cid_int = int(cid)
        except (TypeError, ValueError):
            return Response({"detail": "Invalid customerId."}, status=http_status.HTTP_400_BAD_REQUEST)
        customer = User.objects.filter(pk=cid_int, role=User.RoleChoices.CUSTOMER).first()
        if not customer:
            return Response({"detail": "Customer not found."}, status=http_status.HTTP_404_NOT_FOUND)

    def g(k: str, d: str = "") -> str:
        return str(data.get(k) or d)[:255]

    shipping_name = g("fullName") or g("shippingName")
    shipping_email = (g("email") or g("shippingEmail")).strip()
    shipping_phone = g("phone") or g("shippingPhone")

    if not shipping_name.strip():
        return Response({"detail": "Customer name is required."}, status=http_status.HTTP_400_BAD_REQUEST)
    if customer is None:
        em = shipping_email
        if "@" not in em or len(em) < 5:
            return Response({"detail": "Valid email is required for walk-in orders (no linked account)."}, status=http_status.HTTP_400_BAD_REQUEST)
    elif not shipping_email and customer.email:
        shipping_email = customer.email.strip()[:255]

    merged: dict[tuple[int, str], dict] = {}
    for raw in raw_lines:
        if not isinstance(raw, dict):
            continue
        try:
            pid = int(raw.get("productId"))
        except (TypeError, ValueError):
            return Response({"detail": "Each line needs a numeric productId."}, status=http_status.HTTP_400_BAD_REQUEST)
        try:
            qty = int(raw.get("quantity") or 1)
        except (TypeError, ValueError):
            qty = 1
        if qty < 1:
            qty = 1
        vd_in = raw.get("variationsData") if isinstance(raw.get("variationsData"), dict) else {}
        combo = str(vd_in.get("combination") or "").strip()
        vd_norm = {"combination": combo} if combo else {}
        key = (pid, combo)
        var_label = str(raw.get("variation") or raw.get("variationDetails") or combo or "")[:255]
        if key in merged:
            merged[key]["quantity"] += qty
        else:
            merged[key] = {"product_id": pid, "quantity": qty, "variations_data": vd_norm, "variation_label": var_label}

    if not merged:
        return Response({"detail": "No valid line items."}, status=http_status.HTTP_400_BAD_REQUEST)

    resolved: list[dict] = []
    for row in merged.values():
        product = Product.objects.filter(pk=row["product_id"], is_active=True).first()
        if not product:
            return Response({"detail": f"Product #{row['product_id']} is not available."}, status=http_status.HTTP_400_BAD_REQUEST)
        if product.has_variations and not (row["variations_data"] or {}).get("combination"):
            return Response(
                {"detail": f'Variant combination is required for "{product.name}".'},
                status=http_status.HTTP_400_BAD_REQUEST,
            )
        unit_price, stock_avail = pricing_for_cart_line(product, row["variations_data"])
        if stock_avail < row["quantity"]:
            return Response({"detail": f'Insufficient stock for "{product.name}".'}, status=http_status.HTTP_400_BAD_REQUEST)
        resolved.append(
            {
                "product": product,
                "quantity": row["quantity"],
                "unit_price": unit_price,
                "variations_data": row["variations_data"],
                "variation_label": row["variation_label"] or str(row["variations_data"].get("combination") or ""),
            }
        )

    subtotal = sum((r["unit_price"] * r["quantity"]) for r in resolved)

    sp_id = data.get("shippingPlaceId")
    shipping_fee = Decimal("0")
    shipping_place = None
    if sp_id is not None and str(sp_id).strip() != "":
        try:
            sp_pk = int(sp_id)
        except (TypeError, ValueError):
            return Response({"detail": "Invalid shippingPlaceId."}, status=http_status.HTTP_400_BAD_REQUEST)
        shipping_place = ShippingPlace.objects.filter(pk=sp_pk, status=True).first()
        if shipping_place:
            shipping_fee = shipping_place.price

    setting_row = Setting.objects.first()
    free_above = setting_row.free_shipping_above if setting_row else Decimal("20000")
    shipping_fee = effective_shipping_fee(
        subtotal=subtotal,
        place_price=shipping_fee,
        free_shipping_above=free_above,
    )

    coupon_code = (data.get("couponCode") or "").strip()
    coupon_discount = Decimal("0")
    coupon_type = ""
    if coupon_code:
        try:
            coupon_discount, coupon = apply_coupon_to_amount(coupon_code=coupon_code, amount=subtotal)
            coupon_type = coupon.discount_type if coupon else ""
        except BusinessLogicError:
            return Response({"detail": "Invalid coupon."}, status=http_status.HTTP_400_BAD_REQUEST)

    total_discount = coupon_discount
    points_to_use = 0
    if customer:
        raw_points_to_use = data.get("usePoints")
        if raw_points_to_use not in (None, ""):
            try:
                points_to_use = int(raw_points_to_use)
            except (TypeError, ValueError):
                return Response({"detail": "Invalid usePoints."}, status=http_status.HTTP_400_BAD_REQUEST)
            if points_to_use < 0:
                return Response({"detail": "Points cannot be negative."}, status=http_status.HTTP_400_BAD_REQUEST)
            if points_to_use > customer.points:
                return Response({"detail": "Customer has insufficient points."}, status=http_status.HTTP_400_BAD_REQUEST)
            pre_points_total = subtotal + shipping_fee - total_discount
            if pre_points_total < 0:
                pre_points_total = Decimal("0")
            if points_to_use > int(pre_points_total):
                return Response(
                    {"detail": "Points cannot exceed order payable amount."},
                    status=http_status.HTTP_400_BAD_REQUEST,
                )
            total_discount += Decimal(points_to_use)
    total = subtotal + shipping_fee - total_discount
    if total < 0:
        total = Decimal("0")

    payment_method = _pos_payment_map(str(data.get("paymentMethod") or "cod"))
    mark_paid = _truthy_pos(data.get("markPaid"))

    same_billing = bool(data.get("sameAsBilling", True))
    order_number = f"ORD-{timezone.now().strftime('%Y%m%d')}-{uuid4().hex[:8].upper()}"

    with transaction.atomic():
        order = Order.objects.create(
            customer=customer,
            shipping_place=shipping_place,
            order_number=order_number,
            subtotal=subtotal,
            shipping_fee=shipping_fee,
            discount=total_discount,
            total=total,
            payment_method=payment_method,
            payment_status=Order.PaymentStatusChoices.PAID if mark_paid else Order.PaymentStatusChoices.PENDING,
            order_status=Order.OrderStatusChoices.PENDING,
            shipping_name=shipping_name,
            shipping_email=shipping_email,
            shipping_phone=shipping_phone,
            shipping_country=g("country") or g("shippingCountry") or "Nepal",
            shipping_street_address=g("address") or g("shippingStreetAddress"),
            shipping_city=g("city") or g("shippingCity"),
            shipping_state=g("state") or g("shippingState"),
            shipping_postal_code=g("postalCode") or g("shippingPostalCode"),
            coupon_code=coupon_code if coupon_code else "",
            coupon_discount_amount=coupon_discount,
            coupon_discount_type=coupon_type,
            points_used=points_to_use if customer else 0,
            earn_code=str(data.get("earnCode") or "").strip()[:32],
            order_notes=str(data.get("orderNotes") or "")[:8000],
            admin_note=str(data.get("adminNote") or "")[:8000],
        )
        if mark_paid:
            order.paid_amount = total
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

        for ln in resolved:
            p = ln["product"]
            OrderItem.objects.create(
                order=order,
                product=p,
                variant_combination=ln["variation_label"]
                or (str(ln["variations_data"].get("combination") or "") if isinstance(ln["variations_data"], dict) else ""),
                quantity=ln["quantity"],
                price=ln["unit_price"],
                discount=Decimal("0"),
            )

        if coupon_code:
            c = Coupon.objects.filter(code__iexact=coupon_code).first()
            if c:
                c.increment_used_count()
        if customer and points_to_use > 0:
            create_points_transaction(
                user=customer,
                points=-points_to_use,
                tx_type=PointsTransaction.TypeChoices.USED,
                description=f"Points used on order {order.order_number}",
                order=order,
            )

    order.refresh_from_db()
    order = Order.objects.prefetch_related("items__product", "partial_payments").get(pk=order.pk)
    try:
        send_order_created_sms(order)
    except Exception:
        logger.exception("SMS send failed for admin POS order create: order_id=%s", order.id)
    try:
        send_order_created_email(order)
    except Exception:
        logger.exception("Email send failed for admin POS order create: order_id=%s", order.id)
    return Response(order_admin_detail_dict(request, order), status=http_status.HTTP_201_CREATED)


@api_view(["GET"])
@permission_classes([IsAuthenticated, IsAdminRole])
def admin_customer_list(request):
    qs = User.objects.filter(role=User.RoleChoices.CUSTOMER).order_by("-date_joined")
    return Response([customer_admin_dict(request, u) for u in qs])


@api_view(["GET"])
@permission_classes([IsAuthenticated, IsAdminRole])
def admin_coupon_list(request):
    qs = Coupon.objects.all().order_by("-created_at")
    return Response([coupon_admin_dict(c) for c in qs])


@api_view(["GET", "PUT", "PATCH"])
@permission_classes([IsAuthenticated, IsAdminRole])
def admin_settings_detail(request):
    s = _get_or_create_setting()
    if request.method == "GET":
        return Response(_setting_response(request, s))

    data = request.data
    string_fields = [
        "site_name",
        "site_meta_description",
        "scrolling_text",
        "scrolling_text_bg_color",
        "whatsapp_share_number",
        "contact_email",
        "contact_address",
        "map_url",
        "facebook_url",
        "instagram_url",
        "youtube_url",
        "tiktok_url",
        "email_username",
        "email_password",
        "email_from_email",
        "email_from_name",
        "apply_share_link",
        "google_analytics_script",
        "microsoft_clarity_script",
        "facebook_pixel_script",
        "chatbot_script",
    ]
    bool_fields = ["emi_enable"]
    decimal_fields = [
        "emi_minimum_amount",
        "emi_interest_rate",
        "emi_processing_fee",
        "per_order_commission",
        "balance",
        "free_shipping_above",
    ]
    int_fields = ["per_refer_point", "per_order_point"]

    for key in string_fields:
        if key in data:
            setattr(s, key, data[key] or "")

    for key in bool_fields:
        if key in data:
            setattr(s, key, bool(data[key]))

    for key in decimal_fields:
        if key in data and data[key] is not None and data[key] != "":
            from decimal import Decimal

            setattr(s, key, Decimal(str(data[key])))

    for key in int_fields:
        if key in data and data[key] is not None:
            setattr(s, key, int(data[key]))

    if "emi_tenure_options" in data and isinstance(data["emi_tenure_options"], list):
        s.emi_tenure_options = data["emi_tenure_options"]

    if "color_json" in data or "colorJson" in data:
        from core.api_json import sanitize_color_json

        raw_colors = data.get("color_json", data.get("colorJson"))
        s.color_json = sanitize_color_json(raw_colors or {})

    if "storefront_theme" in data or "storefrontTheme" in data:
        raw_theme = str(data.get("storefront_theme", data.get("storefrontTheme", ""))).strip().lower()
        if raw_theme in ("general", "cosmetic"):
            s.storefront_theme = raw_theme

    if ("nav_json" in data or "navJson" in data) and hasattr(s, "nav_json"):
        from core.nav import sanitize_nav_json, sync_source_flags_from_nav

        raw_nav = data.get("nav_json", data.get("navJson"))
        s.nav_json = sanitize_nav_json(raw_nav)
        sync_source_flags_from_nav(s.nav_json)

    for attr in ("esewa_qr", "khalti_qr", "bank_qr"):
        f = request.FILES.get(attr)
        if not f:
            camel = {"esewa_qr": "esewaQr", "khalti_qr": "khaltiQr", "bank_qr": "bankQr"}[attr]
            f = request.FILES.get(camel)
        if f:
            setattr(s, attr, f)

    logo = request.FILES.get("site_logo") or request.FILES.get("siteLogo")
    if logo:
        s.site_logo = logo

    favicon = request.FILES.get("site_favicon") or request.FILES.get("siteFavicon")
    if favicon:
        s.site_favicon = favicon

    s.save()
    return Response(_setting_response(request, s))


@api_view(["GET"])
@permission_classes([IsAuthenticated, IsAdminRole])
def admin_emi_list(request):
    base = EmiApplication.objects.select_related("product", "customer").prefetch_related("product__images")

    def _filters(qs, req):
        st = (req.GET.get("status") or "").strip()
        if st:
            qs = qs.filter(status=st)
        return qs

    payload = admin_list_response(
        request,
        base,
        search_fields=(
            "customer_name",
            "customer_email",
            "customer_phone",
            "nid",
            "remarks",
            "product__name",
            "product__sku",
            "customer__email",
            "customer__first_name",
            "customer__last_name",
        ),
        sort_map={"createdAt": "created_at", "id": "id", "status": "status"},
        default_order=("-created_at",),
        serialize=lambda e: emi_application_admin_dict(request, e),
        apply_filters=_filters,
    )
    return Response(payload)


@api_view(["GET", "PATCH"])
@permission_classes([IsAuthenticated, IsAdminRole])
def admin_emi_detail(request, pk: int):
    e = get_object_or_404(
        EmiApplication.objects.select_related("product", "customer").prefetch_related("product__images"),
        pk=pk,
    )
    if request.method == "GET":
        return Response(emi_application_admin_dict(request, e))
    data = request.data if isinstance(request.data, dict) else {}
    changed = False
    new_status = data.get("status")
    if new_status in (
        EmiApplication.StatusChoices.PENDING,
        EmiApplication.StatusChoices.APPROVED,
        EmiApplication.StatusChoices.REJECTED,
    ):
        e.status = str(new_status)
        changed = True
    if "remarks" in data:
        e.remarks = str(data.get("remarks") or "")[:5000]
        changed = True
    if not changed:
        return Response({"detail": "Provide status and/or remarks."}, status=http_status.HTTP_400_BAD_REQUEST)
    e.save()
    return Response(emi_application_admin_dict(request, e))


@api_view(["GET"])
@permission_classes([IsAuthenticated, IsAdminRole])
def admin_prebooking_list(request):
    base = PreBooking.objects.select_related("product", "customer").prefetch_related(
        "product__images",
        "partial_payments",
    )

    def _filters(qs, req):
        st = (req.GET.get("status") or "").strip()
        if st:
            qs = qs.filter(status=st)
        return qs

    payload = admin_list_response(
        request,
        base,
        search_fields=(
            "notes",
            "product__name",
            "product__sku",
            "customer__email",
            "customer__first_name",
            "customer__last_name",
            "customer__phone",
        ),
        sort_map={"createdAt": "created_at", "id": "id", "status": "status"},
        default_order=("-created_at",),
        serialize=lambda pb: prebooking_admin_dict(request, pb),
        apply_filters=_filters,
    )
    return Response(payload)


@api_view(["GET", "PATCH"])
@permission_classes([IsAuthenticated, IsAdminRole])
def admin_prebooking_detail(request, pk: int):
    pb = get_object_or_404(
        PreBooking.objects.select_related("product", "customer")
        .prefetch_related("product__images", "partial_payments"),
        pk=pk,
    )
    if request.method == "GET":
        return Response(prebooking_admin_dict(request, pb))
    previous_status = pb.status
    data = request.data if isinstance(request.data, dict) else {}
    new_status = data.get("status")
    allowed = {c for c, _ in PreBooking.StatusChoices.choices}
    if new_status not in allowed:
        return Response({"detail": "Valid status required."}, status=http_status.HTTP_400_BAD_REQUEST)
    pb.status = str(new_status)
    pb.save()
    if pb.status != previous_status:
        try:
            send_prebooking_status_changed_sms(pb, previous_status)
        except Exception:
            logger.exception("SMS send failed for pre-booking status update: prebooking_id=%s", pb.id)
        try:
            send_prebooking_status_changed_email(pb, previous_status)
        except Exception:
            logger.exception("Email send failed for pre-booking status update: prebooking_id=%s", pb.id)
    return Response(prebooking_admin_dict(request, pb))
