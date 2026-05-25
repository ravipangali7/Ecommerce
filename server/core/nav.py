"""Storefront header navigation: sanitize, sync, and resolve Setting.nav_json."""

from __future__ import annotations

from typing import Any

from django.http import HttpRequest

# Feature/system route map (mirrors web/src/lib/featureSettings.ts STOREFRONT_NAV_LINK_DEFS)
FEATURE_ROUTES: dict[str, dict[str, Any]] = {
    "flashdeal": {"href": "/flash-deals", "defaultLabel": "Flash Deals", "hot": True},
    "brand": {"href": "/brands", "defaultLabel": "Brands"},
    "booking": {"href": "/booking", "defaultLabel": "Book appointment"},
    "redeem": {"href": "/account/redeem", "defaultLabel": "Redeem", "icon": "gift"},
    "blogpost": {"href": "/blog", "defaultLabel": "Blog"},
    "emicalculator": {"href": "/emi-calculator", "defaultLabel": "EMI Calculator"},
    "location": {"href": "/locations", "defaultLabel": "Locations"},
    "contact": {"href": "/contact", "defaultLabel": "Contact"},
}

SYSTEM_ROUTES: dict[str, dict[str, Any]] = {
    "all_categories": {"href": "/category/all", "defaultLabel": "All Categories"},
}

# Default feature order for seeding (matches frontend STOREFRONT_NAV_LINK_DEFS)
DEFAULT_FEATURE_ORDER = [
    "flashdeal",
    "brand",
    "booking",
    "redeem",
    "blogpost",
    "emicalculator",
    "location",
    "contact",
]

NAV_TYPES = frozenset({"system", "feature", "category", "page", "custom"})


def nav_item_id(item_type: str, key: str | None = None, ref_id: int | None = None) -> str:
    if item_type in ("system", "feature") and key:
        return f"{item_type}:{key.strip().lower()}"
    if item_type in ("category", "page") and ref_id is not None:
        return f"{item_type}:{ref_id}"
    if item_type == "custom" and key:
        return f"custom:{key}"
    raise ValueError(f"Cannot build nav id for type={item_type}")


def _nav_item(
    item_type: str,
    *,
    key: str | None = None,
    ref_id: int | None = None,
    label: str = "",
    href: str = "",
    active: bool = True,
    children: list | None = None,
) -> dict[str, Any]:
    item_id = nav_item_id(item_type, key=key, ref_id=ref_id) if item_type != "custom" else f"custom:{key or href}"
    out: dict[str, Any] = {
        "id": item_id,
        "type": item_type,
        "active": active,
        "children": children or [],
    }
    if key:
        out["key"] = key
    if ref_id is not None:
        out["refId"] = ref_id
    if label:
        out["label"] = label
    if href:
        out["href"] = href
    return out


def _sanitize_item(raw: Any, seen_ids: set[str]) -> dict[str, Any] | None:
    if not isinstance(raw, dict):
        return None
    item_type = str(raw.get("type") or "").strip().lower()
    if item_type not in NAV_TYPES:
        return None

    item_id = str(raw.get("id") or "").strip()
    key = str(raw.get("key") or "").strip().lower() or None
    ref_id_raw = raw.get("refId", raw.get("ref_id"))
    ref_id = int(ref_id_raw) if ref_id_raw is not None and str(ref_id_raw).isdigit() else None

    if not item_id:
        try:
            if item_type == "custom":
                href = str(raw.get("href") or "").strip()
                item_id = f"custom:{href or key or 'link'}"
            else:
                item_id = nav_item_id(item_type, key=key, ref_id=ref_id)
        except ValueError:
            return None

    if item_id in seen_ids:
        return None
    seen_ids.add(item_id)

    label = str(raw.get("label") or "").strip()[:200]
    href = str(raw.get("href") or "").strip()[:500]
    active = raw.get("active", True)
    if not isinstance(active, bool):
        active = str(active).lower() in ("1", "true", "yes")

    children_raw = raw.get("children")
    children: list[dict[str, Any]] = []
    if isinstance(children_raw, list):
        for child in children_raw:
            sanitized = _sanitize_item(child, seen_ids)
            if sanitized:
                children.append(sanitized)

    out: dict[str, Any] = {
        "id": item_id,
        "type": item_type,
        "active": active,
        "children": children,
    }
    if key:
        out["key"] = key
    if ref_id is not None:
        out["refId"] = ref_id
    if label:
        out["label"] = label
    if href:
        out["href"] = href
    return out


def sanitize_nav_json(raw: Any) -> list[dict[str, Any]]:
    if not isinstance(raw, list):
        return []
    seen: set[str] = set()
    out: list[dict[str, Any]] = []
    for item in raw:
        sanitized = _sanitize_item(item, seen)
        if sanitized:
            out.append(sanitized)
    return out


def _walk_nav_items(items: list[dict[str, Any]]):
    for item in items:
        yield item
        children = item.get("children")
        if isinstance(children, list):
            yield from _walk_nav_items(children)


def _find_nav_item(items: list[dict[str, Any]], item_id: str) -> dict[str, Any] | None:
    for item in items:
        if item.get("id") == item_id:
            return item
        children = item.get("children")
        if isinstance(children, list):
            found = _find_nav_item(children, item_id)
            if found:
                return found
    return None


def _remove_nav_item(items: list[dict[str, Any]], item_id: str) -> list[dict[str, Any]]:
    out: list[dict[str, Any]] = []
    for item in items:
        if item.get("id") == item_id:
            continue
        children = item.get("children")
        if isinstance(children, list) and children:
            item = {**item, "children": _remove_nav_item(children, item_id)}
        out.append(item)
    return out


def _append_nav_item(items: list[dict[str, Any]], new_item: dict[str, Any]) -> list[dict[str, Any]]:
    item_id = new_item.get("id")
    if item_id and _find_nav_item(items, item_id):
        return _update_nav_item(items, item_id, active=new_item.get("active", True))
    return [*items, new_item]


def _update_nav_item(
    items: list[dict[str, Any]],
    item_id: str,
    *,
    active: bool | None = None,
    label: str | None = None,
) -> list[dict[str, Any]]:
    out: list[dict[str, Any]] = []
    for item in items:
        if item.get("id") == item_id:
            updated = dict(item)
            if active is not None:
                updated["active"] = active
            if label is not None and label.strip():
                updated["label"] = label.strip()
            out.append(updated)
        else:
            children = item.get("children")
            if isinstance(children, list) and children:
                item = {**item, "children": _update_nav_item(children, item_id, active=active, label=label)}
            out.append(item)
    return out


def default_nav_seed() -> list[dict[str, Any]]:
    from core.models import Category, FeatureSetting, Page

    items: list[dict[str, Any]] = []

    items.append(
        _nav_item("system", key="all_categories", label=SYSTEM_ROUTES["all_categories"]["defaultLabel"], active=True)
    )

    feature_map = {fs.model_name.strip().lower(): fs for fs in FeatureSetting.objects.all()}
    for key in DEFAULT_FEATURE_ORDER:
        meta = FEATURE_ROUTES.get(key)
        if not meta:
            continue
        fs = feature_map.get(key)
        active = True
        label = meta["defaultLabel"]
        if fs:
            active = fs.is_active and fs.in_navbar
            if fs.label.strip():
                label = fs.label.strip()
        elif key not in ("flashdeal", "brand", "booking", "redeem", "blogpost", "emicalculator", "location", "contact"):
            continue
        items.append(_nav_item("feature", key=key, label=label, active=active))

    for cat in Category.objects.filter(featured=True, status=True).order_by("name"):
        items.append(_nav_item("category", ref_id=cat.id, label=cat.name, active=True))

    for page in Page.objects.filter(in_header=True, status=True).order_by("position", "title"):
        items.append(_nav_item("page", ref_id=page.id, label=page.title, active=True))

    return items


def get_nav_json(setting) -> list[dict[str, Any]]:
    raw = getattr(setting, "nav_json", None)
    raw = raw if isinstance(raw, list) else []
    sanitized = sanitize_nav_json(raw)
    if sanitized:
        return sanitized
    return default_nav_seed()


def _get_setting():
    from core.models import Setting

    s = Setting.objects.first()
    if s:
        return s
    return Setting.objects.create(site_name="Ecommerce Store")


def _save_nav_json(nav_json: list[dict[str, Any]]) -> None:
    s = _get_setting()
    if not hasattr(s, "nav_json"):
        return
    s.nav_json = sanitize_nav_json(nav_json)
    s.save(update_fields=["nav_json", "updated_at"])


def sync_nav_on_category(category, featured: bool) -> None:
    item_id = nav_item_id("category", ref_id=category.id)
    nav = get_nav_json(_get_setting())
    if featured:
        existing = _find_nav_item(nav, item_id)
        if existing:
            nav = _update_nav_item(nav, item_id, active=True, label=category.name)
        else:
            nav = _append_nav_item(nav, _nav_item("category", ref_id=category.id, label=category.name, active=True))
    else:
        nav = _update_nav_item(nav, item_id, active=False)
    _save_nav_json(nav)


def sync_nav_on_page(page, in_header: bool) -> None:
    item_id = nav_item_id("page", ref_id=page.id)
    nav = get_nav_json(_get_setting())
    if in_header:
        existing = _find_nav_item(nav, item_id)
        if existing:
            nav = _update_nav_item(nav, item_id, active=True, label=page.title)
        else:
            nav = _append_nav_item(nav, _nav_item("page", ref_id=page.id, label=page.title, active=True))
    else:
        nav = _update_nav_item(nav, item_id, active=False)
    _save_nav_json(nav)


def remove_nav_item(item_type: str, ref_id: int | None = None, key: str | None = None) -> None:
    try:
        item_id = nav_item_id(item_type, key=key, ref_id=ref_id)
    except ValueError:
        return
    nav = get_nav_json(_get_setting())
    nav = _remove_nav_item(nav, item_id)
    _save_nav_json(nav)


def sync_source_flags_from_nav(nav_json: list[dict[str, Any]]) -> None:
    from core.models import Category, Page

    active_category_ids: set[int] = set()
    active_page_ids: set[int] = set()

    for item in _walk_nav_items(sanitize_nav_json(nav_json)):
        if not item.get("active", True):
            continue
        item_type = item.get("type")
        ref_id = item.get("refId")
        if item_type == "category" and ref_id is not None:
            active_category_ids.add(int(ref_id))
        elif item_type == "page" and ref_id is not None:
            active_page_ids.add(int(ref_id))

    Category.objects.filter(featured=True).exclude(id__in=active_category_ids).update(featured=False)
    for cid in active_category_ids:
        Category.objects.filter(id=cid).update(featured=True)

    Page.objects.filter(in_header=True).exclude(id__in=active_page_ids).update(in_header=False)
    for idx, pid in enumerate(sorted(active_page_ids)):
        Page.objects.filter(id=pid).update(in_header=True, position=idx)


def _build_feature_map() -> dict[str, Any]:
    from core.models import FeatureSetting

    return {fs.model_name.strip().lower(): fs for fs in FeatureSetting.objects.all()}


def _resolve_item(
    request: HttpRequest,
    item: dict[str, Any],
    feature_map: dict[str, Any],
    category_map: dict[int, Any],
    page_map: dict[int, Any],
) -> dict[str, Any] | None:
    if not item.get("active", True):
        return None

    item_type = item.get("type")
    label_override = str(item.get("label") or "").strip()
    children_raw = item.get("children") or []
    children = []
    for child in children_raw:
        resolved = _resolve_item(request, child, feature_map, category_map, page_map)
        if resolved:
            children.append(resolved)

    if item_type == "system":
        key = str(item.get("key") or "").strip().lower()
        meta = SYSTEM_ROUTES.get(key)
        if not meta:
            return None
        label = label_override or meta["defaultLabel"]
        return {
            "id": item["id"],
            "label": label,
            "href": meta["href"],
            "children": children,
        }

    if item_type == "feature":
        key = str(item.get("key") or "").strip().lower()
        meta = FEATURE_ROUTES.get(key)
        if not meta:
            return None
        fs = feature_map.get(key)
        if fs and not fs.is_active:
            return None
        label = label_override or (fs.label.strip() if fs and fs.label.strip() else meta["defaultLabel"])
        resolved: dict[str, Any] = {
            "id": item["id"],
            "label": label,
            "href": meta["href"],
            "children": children,
        }
        if meta.get("hot"):
            resolved["hot"] = True
        if meta.get("icon"):
            resolved["icon"] = meta["icon"]
        return resolved

    if item_type == "category":
        ref_id = item.get("refId")
        if ref_id is None:
            return None
        cat = category_map.get(int(ref_id))
        if not cat or not cat.status:
            return None
        return {
            "id": item["id"],
            "label": label_override or cat.name,
            "href": f"/category/{cat.slug}",
            "children": children,
        }

    if item_type == "page":
        ref_id = item.get("refId")
        if ref_id is None:
            return None
        page = page_map.get(int(ref_id))
        if not page or not page.status:
            return None
        return {
            "id": item["id"],
            "label": label_override or page.title,
            "href": f"/page/{page.slug}",
            "children": children,
        }

    if item_type == "custom":
        href = str(item.get("href") or "").strip()
        if not href:
            return None
        label = label_override or href
        return {
            "id": item["id"],
            "label": label,
            "href": href,
            "children": children,
        }

    return None


def resolve_nav_tree(request: HttpRequest, nav_json: list[dict[str, Any]]) -> list[dict[str, Any]]:
    from core.models import Category, Page

    sanitized = sanitize_nav_json(nav_json) if nav_json else default_nav_seed()
    if not sanitized:
        sanitized = default_nav_seed()

    feature_map = _build_feature_map()

    category_ids: set[int] = set()
    page_ids: set[int] = set()
    for item in _walk_nav_items(sanitized):
        if item.get("type") == "category" and item.get("refId") is not None:
            category_ids.add(int(item["refId"]))
        elif item.get("type") == "page" and item.get("refId") is not None:
            page_ids.add(int(item["refId"]))

    category_map = {c.id: c for c in Category.objects.filter(id__in=category_ids)} if category_ids else {}
    page_map = {p.id: p for p in Page.objects.filter(id__in=page_ids)} if page_ids else {}

    out: list[dict[str, Any]] = []
    for item in sanitized:
        resolved = _resolve_item(request, item, feature_map, category_map, page_map)
        if resolved:
            out.append(resolved)
    return out
