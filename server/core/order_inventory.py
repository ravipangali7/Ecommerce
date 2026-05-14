"""Fulfillment-time inventory: validate and deduct catalog stock for order lines."""
from __future__ import annotations

from typing import TYPE_CHECKING

from django.utils import timezone

from core.cart_variant_pricing import pricing_for_cart_line
from core.models import OrderItem, Product
from core.product_variants_sync import apply_variants_sync_to_product, normalize_variants_data_dict

if TYPE_CHECKING:
    from core.models import Order


class FulfillmentInventoryError(Exception):
    """Raised when the catalog does not have enough stock to fulfill the order."""


_FULFILLMENT_STATUSES = frozenset({"completed", "delivered"})


def is_fulfillment_order_status(status: str) -> bool:
    return (status or "").strip().lower() in _FULFILLMENT_STATUSES


def order_entering_fulfillment(*, previous_status: str, new_status: str) -> bool:
    return is_fulfillment_order_status(new_status) and not is_fulfillment_order_status(previous_status)


def validate_order_fulfillment_inventory(order: Order) -> None:
    for it in order.items.select_related("product").all():
        if not it.product_id or not it.product:
            continue
        qty = int(it.quantity or 0)
        if qty <= 0:
            continue
        p = it.product
        combo = (it.variant_combination or "").strip()
        if bool(it.is_free) and combo.lower() == "free gift":
            combo = ""
        vd = {"combination": combo} if combo else {}
        _, avail = pricing_for_cart_line(p, vd)
        if avail < qty:
            label = combo or "default"
            raise FulfillmentInventoryError(
                f'Insufficient stock for "{p.name}" ({label}): need {qty}, have {avail}.'
            )


def _deduct_one_line_on_product(product: Product, it: OrderItem) -> None:
    qty = int(it.quantity or 0)
    if qty <= 0:
        return
    if not product.has_variations:
        product.stock = max(0, int(product.stock or 0) - qty)
        return

    combo_key = (it.variant_combination or "").strip()
    if bool(it.is_free) and combo_key.lower() == "free gift":
        combo_key = ""
    if not combo_key:
        # Legacy/bonus lines may not map to a concrete variant key;
        # fall back to aggregate stock deduction instead of hard-failing delivery.
        product.stock = max(0, int(product.stock or 0) - qty)
        return
    vd_in = product.variants_data if isinstance(product.variants_data, dict) else {}
    normalized = normalize_variants_data_dict(vd_in)
    combos = normalized.get("combinations") or []
    if not isinstance(combos, list):
        combos = []
    found = False
    for c in combos:
        if isinstance(c, dict) and str(c.get("key") or "").strip() == combo_key:
            st = max(0, int(c.get("stock") or 0) - qty)
            c["stock"] = st
            found = True
            break
    if not found:
        raise FulfillmentInventoryError(
            f'Variant "{combo_key}" is no longer defined for "{product.name}". Re-sync catalog or fix the order line.'
        )
    product.variants_data = normalized


def apply_order_fulfillment_inventory_deduction(order: Order) -> None:
    """
    Decrement stock for each line. Idempotent: no-op if ``inventory_deducted_at`` is already set.
    Caller must run inside ``transaction.atomic()`` and hold a row lock on the order.
    """
    if order.inventory_deducted_at is not None:
        return

    from collections import defaultdict

    lines = list(order.items.select_related("product").all())
    by_product: dict[int, list[OrderItem]] = defaultdict(list)
    for it in lines:
        if it.product_id and it.product:
            by_product[it.product_id].append(it)

    for pid in sorted(by_product.keys()):
        product = Product.objects.select_for_update().get(pk=pid)
        for it in by_product[pid]:
            _deduct_one_line_on_product(product, it)
        if product.has_variations:
            apply_variants_sync_to_product(product)
            product.save(
                update_fields=[
                    "variants_data",
                    "stock",
                    "price",
                    "discount",
                    "discount_type",
                    "has_variations",
                    "updated_at",
                ]
            )
        else:
            product.save(update_fields=["stock", "updated_at"])

    order.inventory_deducted_at = timezone.now()
