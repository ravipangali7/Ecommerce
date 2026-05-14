"""Normalize `Product.variants_data` v2 and sync denormalized price/stock from combinations."""
from __future__ import annotations

from decimal import Decimal, InvalidOperation
from typing import Any

from core.models import Product

MAX_COMBINATIONS = 200


def _dec(v: Any) -> Decimal | None:
    if v is None or v == "":
        return None
    try:
        return Decimal(str(v))
    except (InvalidOperation, ValueError, TypeError):
        return None


def _int_stock(v: Any) -> int:
    if v is None or v == "":
        return 0
    try:
        return max(0, int(v))
    except (ValueError, TypeError):
        return 0


def _is_v2_variants(vd: dict[str, Any]) -> bool:
    if not isinstance(vd, dict):
        return False
    if vd.get("version") == 2:
        return True
    return isinstance(vd.get("combinations"), list)


def _normalize_combinations_list(combos: list[Any]) -> list[dict[str, Any]]:
    out: list[dict[str, Any]] = []
    for c in combos[:MAX_COMBINATIONS]:
        if not isinstance(c, dict):
            continue
        key = str(c.get("key") or "").strip()
        if not key:
            continue
        dt = str(c.get("discountType") or "flat").lower()
        discount_type = "percentage" if dt == "percentage" else "flat"
        out.append(
            {
                "key": key,
                "primary": bool(c.get("primary")),
                "price": str(_dec(c.get("price")) or Decimal("0")),
                "discount": str(_dec(c.get("discount")) or Decimal("0")),
                "discountType": discount_type,
                "stock": _int_stock(c.get("stock")),
                "imageUrl": str(c.get("imageUrl") or ""),
            }
        )
    # Exactly one primary
    prim_idx = next((i for i, row in enumerate(out) if row["primary"]), None)
    if prim_idx is None and out:
        out[0]["primary"] = True
        prim_idx = 0
    for i, row in enumerate(out):
        row["primary"] = i == prim_idx if prim_idx is not None else False
    return out


def normalize_variants_data_dict(vd: dict[str, Any]) -> dict[str, Any]:
    if not _is_v2_variants(vd):
        return dict(vd) if isinstance(vd, dict) else {}
    attrs = vd.get("attributes")
    attributes: dict[str, list[str]] = {}
    if isinstance(attrs, dict):
        for k, v in attrs.items():
            name = str(k).strip()
            if not name:
                continue
            if isinstance(v, list):
                attributes[name] = [str(x).strip() for x in v if str(x).strip()]
            elif v is not None and v != "":
                attributes[name] = [str(v).strip()]
    order = vd.get("attributeOrder")
    attribute_order: list[str] = []
    if isinstance(order, list):
        attribute_order = [str(x).strip() for x in order if str(x).strip()]
    combos_raw = vd.get("combinations")
    combos_list = combos_raw if isinstance(combos_raw, list) else []
    combinations = _normalize_combinations_list(combos_list)
    return {
        "version": 2,
        "isProductVariant": bool(vd.get("isProductVariant")),
        "attributeOrder": attribute_order,
        "attributes": attributes,
        "combinations": combinations,
    }


def apply_variants_sync_to_product(p: Product) -> None:
    """After `variants_data` is set: normalize v2 JSON; sync stock/price from combinations when enabled."""
    vd = p.variants_data
    if not isinstance(vd, dict) or not _is_v2_variants(vd):
        return

    normalized = normalize_variants_data_dict(vd)
    p.variants_data = normalized

    is_pv = bool(normalized.get("isProductVariant"))
    p.has_variations = is_pv

    combos = normalized.get("combinations") or []
    if not is_pv or not isinstance(combos, list) or len(combos) == 0:
        return

    total_stock = sum(int(c.get("stock") or 0) for c in combos if isinstance(c, dict))
    p.stock = max(0, total_stock)

    primary = next((c for c in combos if isinstance(c, dict) and c.get("primary")), None)
    if primary is None:
        primary = next((c for c in combos if isinstance(c, dict)), None)
    if not isinstance(primary, dict):
        return

    pr = _dec(primary.get("price"))
    if pr is not None:
        p.price = pr
    disc = _dec(primary.get("discount"))
    if disc is not None:
        p.discount = disc
    dt = str(primary.get("discountType") or "flat").lower()
    p.discount_type = "percentage" if dt == "percentage" else "flat"
