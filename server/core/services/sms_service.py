from __future__ import annotations

import logging
import re
import ssl
import urllib.error
import urllib.parse
import urllib.request
from decimal import Decimal
from typing import Any

from django.conf import settings

from core.models import Order, PreBooking, Setting

logger = logging.getLogger(__name__)

# Shown on customer-facing transactional SMS (order, pre-booking, etc.).
SMS_BRAND = "A to Z Mobile Nepal"

# Excel Media SMS sits behind Cloudflare; default Python urllib User-Agent triggers 403 / error 1010.
_SMS_GATEWAY_HEADERS = {
    "Content-Type": "application/x-www-form-urlencoded",
    "User-Agent": "PostmanRuntime/7.43.3",
    "Accept": "*/*",
    "Accept-Language": "en-US,en;q=0.9",
}


def _print_sms_provider_debug(
    label: str,
    *,
    http_status: int | None,
    response_body: str,
    response_headers: str,
    normalized_to: str,
    endpoint: str,
    exc: BaseException | None = None,
) -> None:
    """Terminal diagnostics when the SMS gateway fails or errors (no secrets)."""
    base = (endpoint or "").split("?", 1)[0]
    print("[SMS provider]", label, flush=True)
    print("  http_status:", http_status, flush=True)
    print("  response_body:", response_body, flush=True)
    if response_headers:
        print("  response_headers:\n", response_headers, sep="", flush=True)
    print("  normalized_to:", normalized_to, flush=True)
    print("  endpoint:", base, flush=True)
    if exc is not None:
        print("  exception:", repr(exc), flush=True)


def _provider_sms_response(*, http_status: int | None, body: str = "", error: str | None = None) -> dict[str, Any]:
    """Structured raw gateway data for API/clients (never includes auth_token)."""
    out: dict[str, Any] = {"http_status": http_status, "body": body}
    if error:
        out["error"] = error
    return out


def _result(
    success: bool,
    message: str,
    reason: str,
    *,
    sms_response: dict[str, Any] | None = None,
) -> dict[str, Any]:
    r: dict[str, Any] = {"success": success, "message": message, "reason": reason}
    if sms_response is not None:
        r["sms_response"] = sms_response
    return r


def _sms_body_indicates_provider_error(body: str) -> bool:
    """Some gateways return HTTP 200 with a plain-text or JSON error body."""
    return bool(re.search(r"error\s*code", body or "", re.I))


def normalize_phone(phone: str | None) -> str:
    """Digits-only Nepal MSISDN for SMS: prepends 977 when missing (+ / spaces stripped)."""
    if not phone:
        return ""
    digits = re.sub(r"\D", "", str(phone))
    if not digits:
        return ""
    if digits.startswith("977"):
        out = digits
    else:
        if digits.startswith("0") and len(digits) == 11:
            digits = digits[1:]
        if len(digits) < 10:
            return ""
        out = "977" + digits
    # 977 + at least 9-digit national significant number
    return out if len(out) >= 12 else ""


def _send_to_many(phones: list[str], message: str) -> list[dict[str, Any]]:
    return [send_sms(phone, message) for phone in phones]


def send_sms(phone_number: str | None, message: str | None) -> dict[str, Any]:
    if not message or not str(message).strip():
        return _result(False, "SMS not sent: message is empty.", "no_message")

    normalized = normalize_phone(phone_number)
    if not normalized:
        return _result(False, "SMS not sent: phone number is missing or invalid.", "no_phone")

    endpoint = str(getattr(settings, "SMS_API_ENDPOINT", "") or "").strip()
    token = str(getattr(settings, "SMS_AUTH_TOKEN", "") or "").strip()
    if not token:
        return _result(False, "SMS not sent: SMS_AUTH_TOKEN not configured.", "no_token")
    if not endpoint:
        return _result(False, "SMS not sent: SMS_API_ENDPOINT not configured.", "api_error")

    payload = urllib.parse.urlencode(
        {
            "auth_token": token,
            "to": normalized,
            "text": str(message).strip(),
        }
    ).encode("utf-8")
    req = urllib.request.Request(endpoint, data=payload, method="POST", headers=dict(_SMS_GATEWAY_HEADERS))

    def _perform_request(context: ssl.SSLContext | None) -> tuple[int, str, str]:
        with urllib.request.urlopen(req, timeout=15, context=context) as resp:
            body = resp.read().decode("utf-8", errors="replace").strip()
            hdrs = "\n".join(f"{k}: {v}" for k, v in resp.headers.items())
            return resp.status, body, hdrs

    try:
        status_code, body, resp_headers = _perform_request(ssl.create_default_context())
        if 200 <= status_code < 300:
            if _sms_body_indicates_provider_error(body):
                _print_sms_provider_debug(
                    "2xx but error-style response body",
                    http_status=status_code,
                    response_body=body,
                    response_headers=resp_headers,
                    normalized_to=normalized,
                    endpoint=endpoint,
                )
                return _result(
                    False,
                    body or "SMS API indicated failure in response body.",
                    "api_error",
                    sms_response=_provider_sms_response(http_status=status_code, body=body),
                )
            return _result(
                True,
                body or "SMS sent successfully.",
                "success",
                sms_response=_provider_sms_response(http_status=status_code, body=body),
            )
        _print_sms_provider_debug(
            "non-2xx or unexpected success range",
            http_status=status_code,
            response_body=body,
            response_headers=resp_headers,
            normalized_to=normalized,
            endpoint=endpoint,
        )
        return _result(
            False,
            body or f"SMS API returned status {status_code}.",
            "api_error",
            sms_response=_provider_sms_response(http_status=status_code, body=body),
        )
    except ssl.SSLCertVerificationError as exc:
        logger.warning("SMS SSL verify failed; retrying insecurely: %s", exc)
        try:
            insecure_ctx = ssl._create_unverified_context()
            status_code, body, resp_headers = _perform_request(insecure_ctx)
            if 200 <= status_code < 300:
                if _sms_body_indicates_provider_error(body):
                    _print_sms_provider_debug(
                        "SSL retry: 2xx but error-style body",
                        http_status=status_code,
                        response_body=body,
                        response_headers=resp_headers,
                        normalized_to=normalized,
                        endpoint=endpoint,
                    )
                    return _result(
                        False,
                        body or "SMS API indicated failure in response body.",
                        "api_error",
                        sms_response=_provider_sms_response(http_status=status_code, body=body),
                    )
                return _result(
                    True,
                    body or "SMS sent successfully.",
                    "success",
                    sms_response=_provider_sms_response(http_status=status_code, body=body),
                )
            _print_sms_provider_debug(
                "SSL retry: non-2xx",
                http_status=status_code,
                response_body=body,
                response_headers=resp_headers,
                normalized_to=normalized,
                endpoint=endpoint,
            )
            return _result(
                False,
                body or f"SMS API returned status {status_code}.",
                "api_error",
                sms_response=_provider_sms_response(http_status=status_code, body=body),
            )
        except urllib.error.HTTPError as insecure_http_exc:
            raw = insecure_http_exc.read().decode("utf-8", errors="replace").strip()
            ih = insecure_http_exc.headers
            hdrs = "\n".join(f"{k}: {v}" for k, v in ih.items()) if ih else ""
            _print_sms_provider_debug(
                "SSL retry: HTTPError",
                http_status=insecure_http_exc.code,
                response_body=raw,
                response_headers=hdrs,
                normalized_to=normalized,
                endpoint=endpoint,
                exc=insecure_http_exc,
            )
            return _result(
                False,
                raw or f"SMS API HTTP error: {insecure_http_exc.code}",
                "api_error",
                sms_response=_provider_sms_response(http_status=insecure_http_exc.code, body=raw),
            )
        except Exception as insecure_exc:
            _print_sms_provider_debug(
                "SSL retry: unexpected exception",
                http_status=None,
                response_body="",
                response_headers="",
                normalized_to=normalized,
                endpoint=endpoint,
                exc=insecure_exc,
            )
            return _result(
                False,
                f"SMS SSL retry failed: {insecure_exc}",
                "network_error",
                sms_response=_provider_sms_response(http_status=None, body="", error=str(insecure_exc)),
            )
    except urllib.error.HTTPError as exc:
        raw = exc.read().decode("utf-8", errors="replace").strip()
        eh = exc.headers
        hdrs = "\n".join(f"{k}: {v}" for k, v in eh.items()) if eh else ""
        _print_sms_provider_debug(
            "HTTPError",
            http_status=exc.code,
            response_body=raw,
            response_headers=hdrs,
            normalized_to=normalized,
            endpoint=endpoint,
            exc=exc,
        )
        return _result(
            False,
            raw or f"SMS API HTTP error: {exc.code}",
            "api_error",
            sms_response=_provider_sms_response(http_status=exc.code, body=raw),
        )
    except urllib.error.URLError as exc:
        if isinstance(exc.reason, ssl.SSLCertVerificationError):
            logger.warning("SMS SSL verify failed via URLError; retrying insecurely: %s", exc.reason)
            try:
                insecure_ctx = ssl._create_unverified_context()
                status_code, body, resp_headers = _perform_request(insecure_ctx)
                if 200 <= status_code < 300:
                    if _sms_body_indicates_provider_error(body):
                        _print_sms_provider_debug(
                            "URLError SSL retry: 2xx but error-style body",
                            http_status=status_code,
                            response_body=body,
                            response_headers=resp_headers,
                            normalized_to=normalized,
                            endpoint=endpoint,
                        )
                        return _result(
                            False,
                            body or "SMS API indicated failure in response body.",
                            "api_error",
                            sms_response=_provider_sms_response(http_status=status_code, body=body),
                        )
                    return _result(
                        True,
                        body or "SMS sent successfully.",
                        "success",
                        sms_response=_provider_sms_response(http_status=status_code, body=body),
                    )
                _print_sms_provider_debug(
                    "URLError SSL retry: non-2xx",
                    http_status=status_code,
                    response_body=body,
                    response_headers=resp_headers,
                    normalized_to=normalized,
                    endpoint=endpoint,
                )
                return _result(
                    False,
                    body or f"SMS API returned status {status_code}.",
                    "api_error",
                    sms_response=_provider_sms_response(http_status=status_code, body=body),
                )
            except urllib.error.HTTPError as insecure_http_exc:
                raw = insecure_http_exc.read().decode("utf-8", errors="replace").strip()
                ih2 = insecure_http_exc.headers
                hdrs2 = "\n".join(f"{k}: {v}" for k, v in ih2.items()) if ih2 else ""
                _print_sms_provider_debug(
                    "URLError SSL retry: HTTPError",
                    http_status=insecure_http_exc.code,
                    response_body=raw,
                    response_headers=hdrs2,
                    normalized_to=normalized,
                    endpoint=endpoint,
                    exc=insecure_http_exc,
                )
                return _result(
                    False,
                    raw or f"SMS API HTTP error: {insecure_http_exc.code}",
                    "api_error",
                    sms_response=_provider_sms_response(http_status=insecure_http_exc.code, body=raw),
                )
            except Exception as insecure_exc:
                _print_sms_provider_debug(
                    "URLError SSL retry: unexpected exception",
                    http_status=None,
                    response_body="",
                    response_headers="",
                    normalized_to=normalized,
                    endpoint=endpoint,
                    exc=insecure_exc,
                )
                return _result(
                    False,
                    f"SMS SSL retry failed: {insecure_exc}",
                    "network_error",
                    sms_response=_provider_sms_response(http_status=None, body="", error=str(insecure_exc)),
                )
        _print_sms_provider_debug(
            "URLError (network)",
            http_status=None,
            response_body="",
            response_headers="",
            normalized_to=normalized,
            endpoint=endpoint,
            exc=exc,
        )
        return _result(
            False,
            f"SMS network error: {exc.reason}",
            "network_error",
            sms_response=_provider_sms_response(http_status=None, body="", error=str(exc.reason)),
        )
    except Exception as exc:  # pragma: no cover - safety branch
        _print_sms_provider_debug(
            "unexpected exception",
            http_status=None,
            response_body="",
            response_headers="",
            normalized_to=normalized,
            endpoint=endpoint,
            exc=exc,
        )
        return _result(
            False,
            f"SMS exception: {exc}",
            "exception",
            sms_response=_provider_sms_response(http_status=None, body="", error=str(exc)),
        )


def get_admin_phones() -> list[str]:
    s = Setting.objects.first()
    if not s or not s.whatsapp_share_number:
        return []
    chunks = re.split(r"[\s,\/]+", str(s.whatsapp_share_number))
    seen: set[str] = set()
    out: list[str] = []
    for c in chunks:
        p = normalize_phone(c)
        if p and p not in seen:
            seen.add(p)
            out.append(p)
    return out


def _money(v: Decimal | int | float | None) -> str:
    d = v if isinstance(v, Decimal) else Decimal(str(v or 0))
    return format(d.quantize(Decimal("0.01")), "f")


def _safe_name(raw: str | None) -> str:
    return (raw or "").strip() or "Customer"


def send_order_created_sms(order: Order) -> dict[str, Any]:
    admin_msg = (
        f"New order {order.order_number} created. "
        f"Total NPR { _money(order.total) }. "
        f"Customer: {_safe_name(order.shipping_name)} ({order.shipping_phone or 'N/A'})."
    )
    customer_msg = (
        f"Your order {order.order_number} from {SMS_BRAND} is confirmed. "
        f"Total NPR {_money(order.total)}."
    )
    admin_results = _send_to_many(get_admin_phones(), admin_msg)
    customer_phone = order.shipping_phone or order.billing_phone
    customer_result = send_sms(customer_phone, customer_msg)
    return {
        "success": bool(admin_results or customer_result.get("success")),
        "reason": "success" if customer_result.get("success") else customer_result.get("reason", "no_phone"),
        "admin": admin_results,
        "customer": customer_result,
    }


def send_order_status_changed_sms(order: Order, previous_status: str | None) -> dict[str, Any]:
    prev = (previous_status or "").strip() or "unknown"
    curr = (order.order_status or "").strip() or "unknown"
    admin_msg = f"Order {order.order_number} status changed: {prev} -> {curr}."
    extra = {
        "pending": "We received your order and it is pending confirmation.",
        "processing": "Your order is now being processed.",
        "delivered": "Your order has been delivered. Thank you.",
        "completed": "Your order is completed. Thank you for shopping with us.",
        "cancelled": "Your order was cancelled.",
    }.get(curr, "Your order status was updated.")
    customer_msg = f"Your order {order.order_number} from {SMS_BRAND}. Update: {curr}. {extra}"
    admin_results = _send_to_many(get_admin_phones(), admin_msg)
    customer_result = send_sms(order.shipping_phone or order.billing_phone, customer_msg)
    return {
        "success": bool(admin_results or customer_result.get("success")),
        "reason": "success" if customer_result.get("success") else customer_result.get("reason", "no_phone"),
        "admin": admin_results,
        "customer": customer_result,
    }


def send_prebooking_created_sms(prebooking: PreBooking) -> dict[str, Any]:
    product_name = prebooking.product.name if prebooking.product_id else "Product"
    admin_msg = (
        f"New pre-booking #{prebooking.id} created. "
        f"Product: {product_name}, Qty: {prebooking.quantity}. "
        f"Customer: {_safe_name(prebooking.customer.get_full_name())} ({prebooking.customer.phone or 'N/A'})."
    )
    customer_msg = (
        f"Your pre-booking from {SMS_BRAND} (#{prebooking.id}) for {product_name} "
        f"(Qty: {prebooking.quantity}) is received."
    )
    admin_results = _send_to_many(get_admin_phones(), admin_msg)
    customer_result = send_sms(prebooking.customer.phone, customer_msg)
    return {
        "success": bool(admin_results or customer_result.get("success")),
        "reason": "success" if customer_result.get("success") else customer_result.get("reason", "no_phone"),
        "admin": admin_results,
        "customer": customer_result,
    }


def send_prebooking_status_changed_sms(prebooking: PreBooking, previous_status: str | None) -> dict[str, Any]:
    prev = (previous_status or "").strip() or "unknown"
    curr = (prebooking.status or "").strip() or "unknown"
    admin_msg = f"Pre-booking #{prebooking.id} status changed: {prev} -> {curr}."
    customer_msg = (
        f"Your pre-booking from {SMS_BRAND} (#{prebooking.id}) status update: {prev} -> {curr}."
    )
    admin_results = _send_to_many(get_admin_phones(), admin_msg)
    customer_result = send_sms(prebooking.customer.phone, customer_msg)
    return {
        "success": bool(admin_results or customer_result.get("success")),
        "reason": "success" if customer_result.get("success") else customer_result.get("reason", "no_phone"),
        "admin": admin_results,
        "customer": customer_result,
    }

