"""Guest + user cart (function-based)."""
from __future__ import annotations

from decimal import Decimal

from django.db import transaction
from django.db.models import Q
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response

from core.api_json import cart_line_dict
from core.cart_variant_pricing import pricing_for_cart_line
from core.models import Cart, Product


def _sync_free_gift_line(*, flt, owner_user, owner_session_id: str, main_product: Product, qty: int):
    gift_product = main_product.free_product if main_product.free_product_id else None
    if not gift_product:
        return
    gift_line = (
        Cart.objects.select_for_update()
        .filter(flt, product=gift_product, is_free_gift=True, parent_product=main_product)
        .first()
    )
    if qty <= 0:
        if gift_line:
            gift_line.delete()
        return
    if gift_line:
        if gift_line.quantity != qty or gift_line.price != Decimal("0"):
            gift_line.quantity = qty
            gift_line.price = Decimal("0")
            gift_line.save(update_fields=["quantity", "price", "updated_at"])
        return
    Cart.objects.create(
        user=owner_user,
        session_id=owner_session_id,
        product=gift_product,
        parent_product=main_product,
        is_free_gift=True,
        variations_data={},
        variation_details="",
        quantity=qty,
        price=Decimal("0"),
    )


def _cleanup_orphan_free_gifts(*, flt):
    free_lines = Cart.objects.select_for_update().filter(flt, is_free_gift=True).select_related("parent_product")
    for line in free_lines:
        if not line.parent_product_id:
            line.delete()
            continue
        main_line_exists = Cart.objects.filter(flt, product_id=line.parent_product_id, is_free_gift=False).exists()
        if not main_line_exists:
            line.delete()


def _session_id(request):
    return (request.headers.get("X-Session-Id") or request.META.get("HTTP_X_SESSION_ID") or "").strip()[:100]


def _cart_filter(request):
    if request.user.is_authenticated:
        return Q(user=request.user)
    sid = _session_id(request)
    if not sid:
        return None
    return Q(session_id=sid, user__isnull=True)


def cart_queryset_for_request(request):
    """Cart lines for the current visitor (logged-in user or guest session)."""
    flt = _cart_filter(request)
    if flt is None:
        return Cart.objects.none()
    return Cart.objects.filter(flt).select_related("product")


@api_view(["GET"])
@permission_classes([AllowAny])
def cart_list(request):
    flt = _cart_filter(request)
    if flt is None:
        return Response({"detail": "Send X-Session-Id header for guest cart or authenticate."}, status=400)
    lines = Cart.objects.filter(flt).select_related("product").prefetch_related("product__images")
    return Response([cart_line_dict(request, ln) for ln in lines])


@api_view(["GET"])
@permission_classes([AllowAny])
def cart_count(request):
    flt = _cart_filter(request)
    if flt is None:
        return Response({"count": 0})
    return Response({"count": Cart.objects.filter(flt).count()})


@api_view(["POST"])
@permission_classes([AllowAny])
def cart_add(request):
    flt = _cart_filter(request)
    if flt is None:
        return Response({"detail": "Send X-Session-Id header for guest cart or authenticate."}, status=400)
    try:
        product_id = int(request.data.get("productId"))
    except (TypeError, ValueError):
        return Response({"detail": "productId required."}, status=400)
    qty = int(request.data.get("quantity") or 1)
    if qty < 1:
        qty = 1
    variations_data = request.data.get("variationsData") if isinstance(request.data.get("variationsData"), dict) else {}
    variation_details = str(request.data.get("variation") or request.data.get("variationDetails") or "")[:255]

    product = Product.objects.filter(pk=product_id, is_active=True).first()
    if not product:
        return Response({"detail": "Product not found."}, status=404)
    price, stock_avail = pricing_for_cart_line(product, variations_data)
    if stock_avail < qty:
        return Response({"detail": "Insufficient stock."}, status=400)
    user = request.user if request.user.is_authenticated else None
    sid = "" if user else _session_id(request)

    with transaction.atomic():
        existing = (
            Cart.objects.select_for_update()
            .filter(product=product, variations_data=variations_data, is_free_gift=False)
            .filter(flt)
            .first()
        )
        if existing:
            new_qty = existing.quantity + qty
            if stock_avail < new_qty:
                return Response({"detail": "Insufficient stock."}, status=400)
            existing.quantity = new_qty
            existing.price = price
            existing.save(update_fields=["quantity", "price", "updated_at"])
            line = existing
        else:
            line = Cart.objects.create(
                user=user,
                session_id=sid,
                product=product,
                variations_data=variations_data,
                variation_details=variation_details,
                quantity=qty,
                price=price,
            )
        _sync_free_gift_line(
            flt=flt,
            owner_user=user,
            owner_session_id=sid,
            main_product=product,
            qty=line.quantity,
        )
    return Response(cart_line_dict(request, line), status=201)


@api_view(["PATCH", "POST", "DELETE"])
@permission_classes([AllowAny])
def cart_line_detail(request, line_id: int):
    flt = _cart_filter(request)
    if flt is None:
        return Response({"detail": "Send X-Session-Id or authenticate."}, status=400)
    line = Cart.objects.filter(pk=line_id).filter(flt).select_related("product").first()
    if not line:
        return Response({"detail": "Not found."}, status=404)
    if line.is_free_gift:
        return Response({"detail": "Free gift quantity is linked with its parent product."}, status=400)
    if request.method == "DELETE":
        with transaction.atomic():
            parent_product = line.product
            line.delete()
            _sync_free_gift_line(
                flt=flt,
                owner_user=request.user if request.user.is_authenticated else None,
                owner_session_id="" if request.user.is_authenticated else _session_id(request),
                main_product=parent_product,
                qty=0,
            )
            _cleanup_orphan_free_gifts(flt=flt)
        return Response(status=204)
    qty = int(request.data.get("quantity") or line.quantity)
    if qty < 1:
        with transaction.atomic():
            parent_product = line.product
            line.delete()
            _sync_free_gift_line(
                flt=flt,
                owner_user=request.user if request.user.is_authenticated else None,
                owner_session_id="" if request.user.is_authenticated else _session_id(request),
                main_product=parent_product,
                qty=0,
            )
            _cleanup_orphan_free_gifts(flt=flt)
        return Response(status=204)
    unit_price, stock_avail = pricing_for_cart_line(line.product, line.variations_data or {})
    if stock_avail < qty:
        return Response({"detail": "Insufficient stock."}, status=400)
    with transaction.atomic():
        line.quantity = qty
        line.price = unit_price
        line.save(update_fields=["quantity", "price", "updated_at"])
        _sync_free_gift_line(
            flt=flt,
            owner_user=request.user if request.user.is_authenticated else None,
            owner_session_id="" if request.user.is_authenticated else _session_id(request),
            main_product=line.product,
            qty=qty,
        )
        _cleanup_orphan_free_gifts(flt=flt)
    return Response(cart_line_dict(request, line))


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def cart_merge_session(request):
    """Attach guest cart lines (X-Session-Id) to the logged-in user."""
    sid = _session_id(request)
    if not sid:
        return Response({"merged": 0})
    with transaction.atomic():
        guest_lines = list(Cart.objects.filter(session_id=sid, user__isnull=True).select_related("product"))
        merged = 0
        for gl in guest_lines:
            if gl.is_free_gift:
                gl.delete()
                merged += 1
                continue
            dup = (
                Cart.objects.filter(user=request.user, product=gl.product, variations_data=gl.variations_data, is_free_gift=False)
                .first()
            )
            if dup:
                new_q = dup.quantity + gl.quantity
                if gl.product.stock >= new_q:
                    merge_unit, _st = pricing_for_cart_line(gl.product, gl.variations_data or {})
                    dup.quantity = new_q
                    dup.price = merge_unit
                    dup.save(update_fields=["quantity", "price", "updated_at"])
                gl.delete()
            else:
                gl.user = request.user
                gl.session_id = ""
                gl.save(update_fields=["user", "session_id", "updated_at"])
            _sync_free_gift_line(
                flt=Q(user=request.user),
                owner_user=request.user,
                owner_session_id="",
                main_product=gl.product,
                qty=(dup.quantity if dup else gl.quantity),
            )
            merged += 1
        _cleanup_orphan_free_gifts(flt=Q(user=request.user))
    return Response({"merged": merged})
