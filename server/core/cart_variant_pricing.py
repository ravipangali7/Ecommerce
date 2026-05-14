"""Resolve unit price and stock for a cart line from Product + variations_data (v2 combinations)."""
from __future__ import annotations

from decimal import Decimal
from typing import Any

from core.flash_pricing import active_flash_pivot_by_product_id, apply_flash_discount_to_base
from core.models import Product
from core.product_variants_sync import normalize_variants_data_dict


def _combo_final_price(price: Decimal, discount: Decimal, discount_type: str) -> Decimal:
    if discount <= 0:
        return price
    if discount_type == "percentage":
        return price - ((price * discount) / Decimal("100"))
    return max(price - discount, Decimal("0"))


def pricing_for_cart_line(product: Product, variations_data: dict[str, Any] | None) -> tuple[Decimal, int]:
    """
    Returns (unit_price, stock_available_for_this_selection).
    When no matching combination, falls back to product.final_price and product.stock.
    Active flash-deal pivot overrides catalog / combination discounts (list price + flash only).
    """
    fm = active_flash_pivot_by_product_id()
    frow = fm.get(product.id)

    vd_in = product.variants_data if isinstance(product.variants_data, dict) else {}
    vd = normalize_variants_data_dict(vd_in)
    if not vd.get("isProductVariant"):
        if frow is not None:
            return (
                apply_flash_discount_to_base(product.price, frow.discount_type, frow.discount_value),
                int(product.stock or 0),
            )
        return product.final_price, int(product.stock or 0)

    combos = vd.get("combinations") or []
    if not isinstance(combos, list) or not combos:
        if frow is not None:
            return (
                apply_flash_discount_to_base(product.price, frow.discount_type, frow.discount_value),
                int(product.stock or 0),
            )
        return product.final_price, int(product.stock or 0)

    vd_client = variations_data if isinstance(variations_data, dict) else {}
    key = str(vd_client.get("combination") or "").strip()
    if not key:
        if frow is not None:
            return (
                apply_flash_discount_to_base(product.price, frow.discount_type, frow.discount_value),
                int(product.stock or 0),
            )
        return product.final_price, int(product.stock or 0)

    row: dict[str, Any] | None = None
    for c in combos:
        if isinstance(c, dict) and str(c.get("key") or "").strip() == key:
            row = c
            break
    if row is None:
        if frow is not None:
            return (
                apply_flash_discount_to_base(product.price, frow.discount_type, frow.discount_value),
                int(product.stock or 0),
            )
        return product.final_price, int(product.stock or 0)

    try:
        price = Decimal(str(row.get("price") or "0"))
    except Exception:
        price = Decimal("0")
    try:
        discount = Decimal(str(row.get("discount") or "0"))
    except Exception:
        discount = Decimal("0")
    dt = str(row.get("discountType") or "flat").lower()
    discount_type = "percentage" if dt == "percentage" else "flat"
    try:
        st = int(row.get("stock") or 0)
    except (TypeError, ValueError):
        st = 0
    st = max(0, st)
    if frow is not None:
        return apply_flash_discount_to_base(price, frow.discount_type, frow.discount_value), st
    return _combo_final_price(price, discount, discount_type), st
