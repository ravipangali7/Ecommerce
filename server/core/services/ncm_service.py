from __future__ import annotations

import json
import logging
import ssl
import urllib.error
import urllib.parse
import urllib.request
from decimal import Decimal
from typing import Any

from django.conf import settings
from django.utils import timezone

from core.models import Order

logger = logging.getLogger(__name__)


class NcmConfigError(Exception):
    pass


class NcmApiError(Exception):
    def __init__(self, message: str, *, status_code: int | None = None, body: Any = None):
        super().__init__(message)
        self.status_code = status_code
        self.body = body


def _require_token() -> str:
    token = str(getattr(settings, "NCM_API_TOKEN", "") or "").strip()
    if not token:
        raise NcmConfigError("NCM_API_TOKEN is not configured.")
    return token


def _base_url() -> str:
    raw = str(getattr(settings, "NCM_API_BASE_URL", "") or "https://demo.nepalcanmove.com").rstrip("/")
    # nepalcanmove.com / www are the public Next.js site; /api/v1/* there returns HTML 404, not JSON.
    host = urllib.parse.urlparse(raw).hostname or ""
    if host in ("nepalcanmove.com", "www.nepalcanmove.com"):
        return "https://portal.nepalcanmove.com"
    return raw


def _cod_charge_str(order: Order) -> str:
    due: Decimal = order.due_amount()
    if due <= 0:
        return "0"
    s = format(due, "f")
    if "." in s:
        s = s.rstrip("0").rstrip(".")
    return s or "0"


# NCM order/create rejects long vref_id; public order_number can be 21–40 chars.
NCM_VREF_ID_MAX_LEN = 20


def _ncm_vref_id(order: Order) -> str:
    num = (order.order_number or "").strip()
    if num and len(num) <= NCM_VREF_ID_MAX_LEN:
        return num
    return str(order.pk)[:NCM_VREF_ID_MAX_LEN]


def _normalize_phone_for_ncm(raw: str) -> str:
    """Match NCM-style national mobiles: strip junk, map 977… MSISDN to national, drop leading 0 on 09… mobiles."""
    s = (raw or "").strip()
    if not s:
        return ""
    digits = "".join(c for c in s if c.isdigit())
    if not digits:
        return s[:30]

    if digits.startswith("977") and len(digits) >= 12:
        digits = digits[3:]
    if len(digits) == 11 and digits.startswith("09"):
        digits = digits[1:]

    return digits[:30]


def _mask_phone_for_log(phone: str) -> str:
    d = "".join(c for c in (phone or "") if c.isdigit())
    if len(d) <= 4:
        return "****"
    return f"***{d[-4:]}"


def _package_description(order: Order, override: str | None) -> str:
    if override and override.strip():
        return override.strip()[:500]
    parts: list[str] = []
    for it in order.items.all()[:20]:
        if it.product_id and it.product:
            n = (it.product.name or "").strip()
            if n:
                parts.append(f"{n} x{it.quantity}")
    return ", ".join(parts)[:500] or "Order items"


def _shipping_address(order: Order) -> str:
    bits = [
        (order.shipping_street_address or "").strip(),
        (order.shipping_city or "").strip(),
        (order.shipping_state or "").strip(),
        (order.shipping_postal_code or "").strip(),
        (order.shipping_country or "").strip(),
    ]
    return ", ".join(b for b in bits if b)[:2000] or "—"


def _pick_track_id(data: dict[str, Any]) -> str:
    for key in ("trackid", "track_id", "TrackId", "tracking_id", "trackingid"):
        v = data.get(key)
        if v is not None and str(v).strip():
            return str(v).strip()[:64]
    details = data.get("details")
    if isinstance(details, dict):
        for key in ("trackid", "track_id", "TrackId"):
            v = details.get(key)
            if v is not None and str(v).strip():
                return str(v).strip()[:64]
    return ""


def _pick_vendor_order_id(data: dict[str, Any]) -> int | None:
    for key in ("orderid", "orderId", "OrderId", "pk", "id"):
        v = data.get(key)
        if v is None:
            continue
        try:
            return int(v)
        except (TypeError, ValueError):
            continue
    return None


def _ncm_fetch_parsed(
    method: str,
    path: str,
    *,
    query: dict[str, Any] | None = None,
    json_body: dict[str, Any] | None = None,
) -> Any:
    """HTTP call to NCM; returns parsed JSON (dict, list, or scalar). Raises NcmApiError on failure."""
    token = _require_token()
    base = _base_url()
    url = base + path
    if query:
        url += "?" + urllib.parse.urlencode({k: v for k, v in query.items() if v is not None})

    headers = {
        "Authorization": f"Token {token}",
        "Accept": "application/json",
    }
    data: bytes | None = None
    if json_body is not None:
        headers["Content-Type"] = "application/json"
        data = json.dumps(json_body).encode("utf-8")

    req = urllib.request.Request(url, data=data, method=method.upper(), headers=headers)

    def _do(ctx: ssl.SSLContext | None) -> tuple[int, str]:
        with urllib.request.urlopen(req, timeout=30, context=ctx) as resp:
            raw = resp.read().decode("utf-8", errors="replace").strip()
            return resp.status, raw

    try:
        status, body = _do(ssl.create_default_context())
    except ssl.SSLCertVerificationError as exc:
        logger.warning("NCM SSL verify failed; retrying: %s", exc)
        status, body = _do(ssl._create_unverified_context())
    except urllib.error.HTTPError as e:
        raw = e.read().decode("utf-8", errors="replace").strip()
        try:
            parsed = json.loads(raw) if raw else {}
        except json.JSONDecodeError:
            parsed = raw
        msg = ""
        if isinstance(parsed, dict):
            msg = str(parsed.get("detail") or parsed.get("message") or parsed.get("Error") or parsed.get("Message") or "")
        raise NcmApiError(msg or f"NCM HTTP {e.code}", status_code=e.code, body=parsed) from e
    except urllib.error.URLError as e:
        raise NcmApiError(f"NCM request failed: {e.reason}", status_code=None, body=None) from e

    if not (200 <= status < 300):
        raise NcmApiError(f"NCM unexpected status {status}", status_code=status, body=body)

    if not body:
        return {}
    try:
        return json.loads(body)
    except json.JSONDecodeError:
        return body


def ncm_request(
    method: str,
    path: str,
    *,
    query: dict[str, Any] | None = None,
    json_body: dict[str, Any] | None = None,
) -> dict[str, Any]:
    out = _ncm_fetch_parsed(method, path, query=query, json_body=json_body)
    return out if isinstance(out, dict) else {"_raw": out}


def ncm_fetch_order_detail(vendor_order_id: int) -> dict[str, Any]:
    return ncm_request("GET", "/api/v1/order", query={"id": vendor_order_id})


def _normalize_ncm_comment_rows(parsed: Any) -> list[dict[str, Any]]:
    if isinstance(parsed, list):
        return [x for x in parsed if isinstance(x, dict)]
    if isinstance(parsed, dict):
        for key in ("data", "results", "comments"):
            v = parsed.get(key)
            if isinstance(v, list):
                return [x for x in v if isinstance(x, dict)]
    return []


def ncm_get_order_comments(vendor_order_id: int) -> list[dict[str, Any]]:
    """GET /api/v1/order/comment — list comments for an NCM vendor order (see NCM API)."""
    parsed = _ncm_fetch_parsed("GET", "/api/v1/order/comment", query={"id": int(vendor_order_id)})
    return _normalize_ncm_comment_rows(parsed)


def ncm_add_order_comment(vendor_order_id: int, comment: str) -> dict[str, Any]:
    """POST /api/v1/comment — append a comment on an NCM order."""
    c = (comment or "").strip()
    if not c:
        raise NcmApiError("Comment is empty.", status_code=400, body=None)
    return ncm_request(
        "POST",
        "/api/v1/comment",
        json_body={"orderid": str(int(vendor_order_id)), "comments": c[:2000]},
    )


def ncm_track_by_id(tracking_id: str) -> dict[str, Any]:
    tid = (tracking_id or "").strip()
    if not tid:
        return {}
    return ncm_request("GET", "/api/v1/order/track", query={"trackingid": tid})


def apply_tracking_response_to_order(order: Order, payload: dict[str, Any]) -> None:
    tid = _pick_track_id(payload)
    if tid:
        order.ncm_track_id = tid
    details = payload.get("details")
    status_text = ""
    if isinstance(details, dict):
        status_text = str(details.get("last_delivery_status") or "").strip()
    if not status_text:
        status_text = str(payload.get("last_delivery_status") or "").strip()
    if status_text:
        order.ncm_last_delivery_status = status_text[:255]
        order.ncm_status_updated_at = timezone.now()


def refresh_ncm_tracking(order: Order) -> dict[str, Any]:
    """Update order from NCM tracking or order detail API. Returns a small result dict."""
    if order.ncm_track_id:
        data = ncm_track_by_id(order.ncm_track_id)
        apply_tracking_response_to_order(order, data)
        order.save(
            update_fields=[
                "ncm_track_id",
                "ncm_last_delivery_status",
                "ncm_status_updated_at",
                "updated_at",
            ]
        )
        return {"source": "track", "ok": True}

    if order.ncm_vendor_order_id:
        data = ncm_fetch_order_detail(int(order.ncm_vendor_order_id))
        tid = _pick_track_id(data)
        if tid:
            order.ncm_track_id = tid
        st = str(data.get("last_delivery_status") or "").strip()
        if st:
            order.ncm_last_delivery_status = st[:255]
            order.ncm_status_updated_at = timezone.now()
        order.save(
            update_fields=[
                "ncm_track_id",
                "ncm_last_delivery_status",
                "ncm_status_updated_at",
                "updated_at",
            ]
        )
        return {"source": "order", "ok": True}

    return {"ok": False, "detail": "No NCM vendor order id or track id on this order."}


def create_shipment_from_order(
    order: Order,
    *,
    delivery_type: str,
    fbranch: str,
    branch: str,
    package: str | None = None,
    instruction: str | None = None,
    weight: str | None = None,
) -> dict[str, Any]:
    name = (order.shipping_name or "").strip() or (order.customer.get_full_name() if order.customer_id else "") or "Customer"
    phone_raw = (order.shipping_phone or "").strip() or (order.customer.phone if order.customer_id else "") or ""
    if not phone_raw:
        raise NcmApiError("Order has no shipping phone for NCM.", status_code=None, body=None)
    phone = _normalize_phone_for_ncm(phone_raw)
    if not phone:
        raise NcmApiError("Order has no usable phone digits for NCM.", status_code=None, body=None)

    body: dict[str, Any] = {
        "name": name[:200],
        "phone": phone[:30],
        "cod_charge": _cod_charge_str(order),
        "address": _shipping_address(order),
        "fbranch": (fbranch or "").strip()[:80],
        "branch": (branch or "").strip()[:80],
        "package": _package_description(order, package),
        "vref_id": _ncm_vref_id(order),
        "instruction": (instruction or order.order_notes or "")[:2000],
        "delivery_type": (delivery_type or "").strip()[:40],
        "weight": (weight or "1").strip()[:20],
    }

    logger.info(
        "NCM order/create order_id=%s vref_id=%s name_len=%s phone=%s (normalized from raw_len=%s)",
        order.pk,
        body.get("vref_id"),
        len(body.get("name") or ""),
        _mask_phone_for_log(body.get("phone") or ""),
        len(phone_raw),
    )

    resp = ncm_request("POST", "/api/v1/order/create", json_body=body)
    oid = _pick_vendor_order_id(resp)
    if not oid:
        msg = str(resp.get("Message") or resp.get("message") or resp.get("detail") or "NCM did not return an order id.")
        raise NcmApiError(msg, status_code=400, body=resp)

    order.ncm_vendor_order_id = oid
    order.ncm_delivery_type = body["delivery_type"]
    order.ncm_from_branch = body["fbranch"]
    order.ncm_to_branch = body["branch"]

    tid = _pick_track_id(resp)
    if not tid:
        try:
            detail = ncm_fetch_order_detail(oid)
            tid = _pick_track_id(detail)
            st = str(detail.get("last_delivery_status") or "").strip()
            if st:
                order.ncm_last_delivery_status = st[:255]
                order.ncm_status_updated_at = timezone.now()
        except Exception:
            logger.exception("NCM follow-up fetch failed for order_id=%s", oid)

    if tid:
        order.ncm_track_id = tid

    order.save(
        update_fields=[
            "ncm_vendor_order_id",
            "ncm_track_id",
            "ncm_last_delivery_status",
            "ncm_status_updated_at",
            "ncm_delivery_type",
            "ncm_from_branch",
            "ncm_to_branch",
            "updated_at",
        ]
    )

    return {
        "ncmVendorOrderId": oid,
        "ncmTrackId": order.ncm_track_id,
        "message": str(resp.get("Message") or resp.get("message") or ""),
    }
