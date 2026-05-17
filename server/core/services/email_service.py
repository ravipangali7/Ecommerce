from __future__ import annotations

import logging
import re
from decimal import Decimal
from email.utils import formataddr
from typing import Any

from django.conf import settings
from django.core.mail import EmailMultiAlternatives, get_connection
from django.utils.html import strip_tags

from core.models import Order, PreBooking, Setting

logger = logging.getLogger(__name__)

# Common tags from rich editors — avoids treating "x < 3" as HTML.
_HTML_TAG_RE = re.compile(
    r"<\s*(p|div|span|br|table|thead|tbody|tr|td|th|h[1-6]|ul|ol|li|a|img|blockquote|section|"
    r"strong|em|b|i|u|pre|code)\b",
    re.I,
)
_BLOCK_CLOSE_RE = re.compile(r"</(p|div|h[1-6]|li|tr|blockquote|section|article)\s*>", re.I)
_BR_RE = re.compile(r"<br\s*/?>", re.I)


def looks_like_html_email_body(s: str) -> bool:
    return bool(_HTML_TAG_RE.search(s or ""))


def html_email_plain_fallback(html: str) -> str:
    """Derive a readable plain-text part from HTML for multipart/alternative."""
    s = html or ""
    s = _BR_RE.sub("\n", s)
    s = _BLOCK_CLOSE_RE.sub("\n", s)
    text = strip_tags(s)
    text = re.sub(r"[ \t]+\n", "\n", text)
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


def newsletter_body_has_substance(body: str) -> bool:
    """True if the newsletter body is non-empty after stripping HTML (or whitespace for plain text)."""
    raw = (body or "").strip()
    if not raw:
        return False
    if looks_like_html_email_body(raw):
        return bool(html_email_plain_fallback(raw))
    return bool(raw)


def _first_non_empty(*values: Any) -> str:
    for value in values:
        text = str(value or "").strip()
        if text:
            return text
    return ""


def _result(success: bool, message: str, reason: str) -> dict[str, Any]:
    return {"success": success, "message": message, "reason": reason}


def _money(v: Decimal | int | float | None) -> str:
    d = v if isinstance(v, Decimal) else Decimal(str(v or 0))
    return format(d.quantize(Decimal("0.01")), "f")


def _safe_name(raw: str | None) -> str:
    return (raw or "").strip() or "Customer"


def _setting() -> Setting:
    s = Setting.objects.first()
    if s:
        return s
    return Setting.objects.create(site_name="Ecommerce Store")


def _parse_admin_emails(raw: str | None) -> list[str]:
    if not raw:
        return []
    emails = [part.strip() for part in str(raw).replace(";", ",").split(",")]
    return [e for e in emails if "@" in e and "." in e]


def _site_name() -> str:
    return (_setting().site_name or "Ecommerce Store").strip()


def _smtp_connection(setting: Setting):
    username = _first_non_empty(setting.email_username, getattr(settings, "SMTP_FALLBACK_USERNAME", ""))
    password = _first_non_empty(setting.email_password, getattr(settings, "SMTP_FALLBACK_PASSWORD", ""))
    from_email = _first_non_empty(setting.email_from_email, getattr(settings, "SMTP_FALLBACK_FROM_EMAIL", ""))
    if not username or not password or not from_email:
        return None
    host = str(getattr(settings, "SMTP_HOST", "smtp.gmail.com")).strip() or "smtp.gmail.com"
    port = int(getattr(settings, "SMTP_PORT", 587) or 587)
    use_ssl = bool(getattr(settings, "SMTP_USE_SSL", False))
    use_tls = bool(getattr(settings, "SMTP_USE_TLS", not use_ssl))
    return get_connection(
        backend="core.mail_backend.CertifiEmailBackend",
        host=host,
        port=port,
        username=username,
        password=password,
        use_tls=use_tls,
        use_ssl=use_ssl,
        fail_silently=False,
    )


def _send_email(*, recipients: list[str], subject: str, text_body: str, html_body: str = "") -> dict[str, Any]:
    setting = _setting()
    connection = _smtp_connection(setting)
    if not connection:
        return _result(False, "Email not sent: SMTP setting is incomplete.", "smtp_not_configured")
    to = [e.strip() for e in recipients if e and "@" in e]
    if not to:
        return _result(False, "Email not sent: recipient list is empty.", "no_recipient")
    from_name = (
        _first_non_empty(setting.email_from_name, getattr(settings, "SMTP_FALLBACK_FROM_NAME", ""))
        or _site_name()
    )
    from_email = _first_non_empty(setting.email_from_email, getattr(settings, "SMTP_FALLBACK_FROM_EMAIL", ""))
    sender = formataddr((from_name, from_email))
    try:
        msg = EmailMultiAlternatives(
            subject=subject.strip(),
            body=text_body,
            from_email=sender,
            to=to,
            connection=connection,
        )
        if html_body:
            msg.attach_alternative(html_body, "text/html")
        sent = msg.send(fail_silently=False)
        if sent > 0:
            return _result(True, "Email sent.", "success")
        return _result(False, "Email backend accepted request but sent 0 messages.", "send_zero")
    except Exception as exc:
        logger.exception("Email send failed")
        return _result(False, f"Email send failed: {exc}", "exception")


def _recipient_admin_and_customer(customer_email: str | None) -> tuple[list[str], list[str]]:
    s = _setting()
    admin_emails = _parse_admin_emails(s.contact_email)
    customer = (customer_email or "").strip()
    return admin_emails, ([customer] if customer else [])


def send_password_reset_otp_email(*, destination: str, otp_code: str, minutes: int, full_name: str) -> dict[str, Any]:
    site_name = _site_name()
    subject = f"{site_name} password reset verification code"
    text_body = (
        f"Hello {full_name or 'Customer'},\n\n"
        f"Your {site_name} password reset code is: {otp_code}\n"
        f"This code expires in {minutes} minutes.\n\n"
        "If you did not request this reset, you can ignore this message."
    )
    html_body = (
        f"<p>Hello {full_name or 'Customer'},</p>"
        f"<p>Your <strong>{site_name}</strong> password reset code is:</p>"
        f"<p style='font-size:28px;letter-spacing:4px'><strong>{otp_code}</strong></p>"
        f"<p>This code expires in {minutes} minutes.</p>"
    )
    return _send_email(recipients=[destination], subject=subject, text_body=text_body, html_body=html_body)


def send_order_created_email(order: Order) -> dict[str, Any]:
    site_name = _site_name()
    admin_to, customer_to = _recipient_admin_and_customer(order.shipping_email or order.billing_email)
    admin_subject = f"[{site_name}] New order {order.order_number}"
    admin_text = (
        f"New order {order.order_number} created.\n"
        f"Total: NPR {_money(order.total)}\n"
        f"Customer: {_safe_name(order.shipping_name)}\n"
        f"Email: {order.shipping_email or 'N/A'}\n"
        f"Phone: {order.shipping_phone or 'N/A'}"
    )
    customer_subject = f"{site_name} order confirmation ({order.order_number})"
    customer_text = (
        f"Hello {_safe_name(order.shipping_name)},\n\n"
        f"Your order {order.order_number} is confirmed.\n"
        f"Total amount: NPR {_money(order.total)}.\n\n"
        "Thank you for shopping with us."
    )
    return {
        "admin": _send_email(recipients=admin_to, subject=admin_subject, text_body=admin_text),
        "customer": _send_email(recipients=customer_to, subject=customer_subject, text_body=customer_text),
    }


def send_order_status_changed_email(order: Order, previous_status: str | None) -> dict[str, Any]:
    site_name = _site_name()
    prev = (previous_status or "").strip() or "unknown"
    curr = (order.order_status or "").strip() or "unknown"
    admin_to, customer_to = _recipient_admin_and_customer(order.shipping_email or order.billing_email)
    admin_subject = f"[{site_name}] Order {order.order_number} status changed"
    admin_text = f"Order {order.order_number} status changed: {prev} -> {curr}."
    customer_subject = f"{site_name} order update ({order.order_number})"
    customer_text = (
        f"Hello {_safe_name(order.shipping_name)},\n\n"
        f"Your order status changed from {prev} to {curr}."
    )
    return {
        "admin": _send_email(recipients=admin_to, subject=admin_subject, text_body=admin_text),
        "customer": _send_email(recipients=customer_to, subject=customer_subject, text_body=customer_text),
    }


def send_prebooking_created_email(prebooking: PreBooking) -> dict[str, Any]:
    site_name = _site_name()
    product_name = prebooking.product.name if prebooking.product_id else "Product"
    admin_to = _parse_admin_emails(_setting().contact_email)
    customer_to = [prebooking.customer.email] if prebooking.customer_id and prebooking.customer.email else []
    admin_subject = f"[{site_name}] New pre-booking #{prebooking.id}"
    admin_text = (
        f"New pre-booking #{prebooking.id} created.\n"
        f"Product: {product_name}\n"
        f"Qty: {prebooking.quantity}\n"
        f"Customer: {_safe_name(prebooking.customer.get_full_name())}\n"
        f"Email: {prebooking.customer.email or 'N/A'}"
    )
    customer_subject = f"{site_name} pre-booking received (#{prebooking.id})"
    customer_text = (
        f"Hello {_safe_name(prebooking.customer.get_full_name())},\n\n"
        f"Your pre-booking #{prebooking.id} for {product_name} (Qty: {prebooking.quantity}) is received."
    )
    return {
        "admin": _send_email(recipients=admin_to, subject=admin_subject, text_body=admin_text),
        "customer": _send_email(recipients=customer_to, subject=customer_subject, text_body=customer_text),
    }


def send_newsletter_individual_emails(*, subject: str, text_body: str, recipient_emails: list[str]) -> dict[str, Any]:
    """Send the same newsletter to each address using one SMTP connection.

    When ``text_body`` looks like HTML, sends multipart/alternative with a derived plain-text part.
    """
    setting = _setting()
    connection = _smtp_connection(setting)
    if not connection:
        return {
            "success": False,
            "sent_count": 0,
            "failed_count": 0,
            "message": "Email not sent: SMTP setting is incomplete.",
            "reason": "smtp_not_configured",
        }
    to_list = [e.strip() for e in recipient_emails if e and "@" in e]
    if not to_list:
        return {
            "success": False,
            "sent_count": 0,
            "failed_count": 0,
            "message": "Email not sent: recipient list is empty.",
            "reason": "no_recipient",
        }
    from_name = (
        _first_non_empty(setting.email_from_name, getattr(settings, "SMTP_FALLBACK_FROM_NAME", ""))
        or _site_name()
    )
    from_email = _first_non_empty(setting.email_from_email, getattr(settings, "SMTP_FALLBACK_FROM_EMAIL", ""))
    sender = formataddr((from_name, from_email))
    subj = (subject or "").strip()
    raw_body = text_body or ""
    plain_body = raw_body
    html_body: str | None = None
    if looks_like_html_email_body(raw_body):
        plain_body = html_email_plain_fallback(raw_body) or "(No text content)"
        html_body = raw_body
    sent_count = 0
    failed_count = 0
    last_error = ""
    try:
        connection.open()
        for dest in to_list:
            try:
                msg = EmailMultiAlternatives(
                    subject=subj,
                    body=plain_body,
                    from_email=sender,
                    to=[dest],
                    connection=connection,
                )
                if html_body:
                    msg.attach_alternative(html_body, "text/html")
                n = msg.send(fail_silently=False)
                if n and n > 0:
                    sent_count += 1
                else:
                    failed_count += 1
            except Exception as exc:
                logger.exception("Newsletter send failed for recipient=%s", dest)
                failed_count += 1
                last_error = str(exc)
    except Exception as exc:
        logger.exception("Newsletter SMTP connection failed")
        return {
            "success": False,
            "sent_count": sent_count,
            "failed_count": len(to_list) - sent_count,
            "message": f"Email send failed: {exc}",
            "reason": "exception",
        }
    finally:
        try:
            connection.close()
        except Exception:
            pass

    ok = sent_count > 0 and failed_count == 0
    partial = sent_count > 0 and failed_count > 0
    msg = (
        f"Sent to {sent_count} subscriber(s)."
        if sent_count
        else ("No messages were delivered." + (f" Last error: {last_error}" if last_error else ""))
    )
    if partial:
        msg = f"Sent to {sent_count} subscriber(s); {failed_count} failed."
    return {
        "success": ok or partial,
        "sent_count": sent_count,
        "failed_count": failed_count,
        "message": msg,
        "reason": "success" if (ok or partial) else "send_failed",
        "last_error": last_error,
    }


def send_prebooking_status_changed_email(prebooking: PreBooking, previous_status: str | None) -> dict[str, Any]:
    site_name = _site_name()
    prev = (previous_status or "").strip() or "unknown"
    curr = (prebooking.status or "").strip() or "unknown"
    admin_to = _parse_admin_emails(_setting().contact_email)
    customer_to = [prebooking.customer.email] if prebooking.customer_id and prebooking.customer.email else []
    admin_subject = f"[{site_name}] Pre-booking #{prebooking.id} status changed"
    admin_text = f"Pre-booking #{prebooking.id} status changed: {prev} -> {curr}."
    customer_subject = f"{site_name} pre-booking update (#{prebooking.id})"
    customer_text = f"Your pre-booking #{prebooking.id} status changed from {prev} to {curr}."
    return {
        "admin": _send_email(recipients=admin_to, subject=admin_subject, text_body=admin_text),
        "customer": _send_email(recipients=customer_to, subject=customer_subject, text_body=customer_text),
    }
