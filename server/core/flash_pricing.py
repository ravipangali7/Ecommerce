"""Active flash-deal pricing: overrides catalog discounts for storefront, cart, and checkout."""
from __future__ import annotations

from decimal import Decimal

from django.http import HttpRequest
from django.utils import timezone

from core.models import FlashDeal, FlashDealProduct, Product


def active_flash_pivot_by_product_id() -> dict[int, FlashDealProduct]:
    now = timezone.now()
    deal = (
        FlashDeal.objects.filter(start_time__lte=now, end_time__gte=now)
        .order_by("-start_time")
        .first()
    )
    if not deal:
        return {}
    rows = FlashDealProduct.objects.filter(flash_deal=deal)
    return {r.product_id: r for r in rows}


def flash_pivot_map_for_request(request: HttpRequest | None) -> dict[int, FlashDealProduct]:
    """One DB round-trip per HTTP request when building multiple product payloads."""
    if request is None:
        return active_flash_pivot_by_product_id()
    cached = getattr(request, "_flash_pivot_map_cache", None)
    if cached is None:
        cached = active_flash_pivot_by_product_id()
        setattr(request, "_flash_pivot_map_cache", cached)
    return cached


def apply_flash_discount_to_base(
    base: Decimal,
    discount_type: str,
    discount_value: Decimal,
) -> Decimal:
    if discount_value <= 0:
        return base
    dt = (discount_type or "").strip().lower()
    if dt == Product.DiscountTypeChoices.PERCENTAGE:
        return max(base - ((base * discount_value) / Decimal("100")), Decimal("0"))
    return max(base - discount_value, Decimal("0"))


def flash_effective_unit_from_mrp(product: Product, pivot_map: dict[int, FlashDealProduct] | None = None) -> Decimal | None:
    row = (pivot_map or active_flash_pivot_by_product_id()).get(product.id)
    if row is None:
        return None
    return apply_flash_discount_to_base(product.price, row.discount_type, row.discount_value)


def flash_effective_unit_from_variant_list_price(
    product: Product,
    list_unit_price: Decimal,
    pivot_map: dict[int, FlashDealProduct] | None = None,
) -> Decimal | None:
    row = (pivot_map or active_flash_pivot_by_product_id()).get(product.id)
    if row is None:
        return None
    return apply_flash_discount_to_base(list_unit_price, row.discount_type, row.discount_value)
