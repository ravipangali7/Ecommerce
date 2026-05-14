from __future__ import annotations

import hashlib
import json
import logging
from typing import Any

from django.db import IntegrityError, transaction
from django.utils import timezone
from rest_framework import status as http_status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from django.conf import settings
from rest_framework.exceptions import ParseError
from rest_framework.response import Response

from core.models import NcmWebhookEvent, Order

logger = logging.getLogger(__name__)


def _webhook_idempotency_key(body: dict[str, Any]) -> str:
    order_ids = body.get("order_ids")
    oid = body.get("order_id")
    event = str(body.get("event") or "")
    ts = str(body.get("timestamp") or "")
    if isinstance(order_ids, list) and order_ids:
        joined = ",".join(sorted(str(x) for x in order_ids))
        return f"bulk:{joined}:{event}:{ts}"[:190]
    if oid is not None and str(oid).strip():
        return f"{str(oid).strip()}:{event}:{ts}"[:190]
    raw = json.dumps(body, sort_keys=True, default=str, separators=(",", ":")).encode("utf-8")
    return "h:" + hashlib.sha256(raw).hexdigest()


def _ncm_ids_from_body(body: dict[str, Any]) -> list[int]:
    out: list[int] = []
    raw_ids = body.get("order_ids")
    if isinstance(raw_ids, list):
        for x in raw_ids:
            try:
                out.append(int(x))
            except (TypeError, ValueError):
                continue
    oid = body.get("order_id")
    if oid is not None and not out:
        try:
            out.append(int(oid))
        except (TypeError, ValueError):
            pass
    return out


def _apply_webhook_to_order(order: Order, body: dict[str, Any]) -> None:
    status_text = str(body.get("status") or "").strip()
    event = str(body.get("event") or "").strip()
    if status_text:
        order.ncm_last_delivery_status = status_text[:255]
    elif event:
        order.ncm_last_delivery_status = event.replace("_", " ").title()[:255]
    order.ncm_status_updated_at = timezone.now()

    if event == "delivery_completed":
        if order.order_status not in (
            Order.OrderStatusChoices.COMPLETED,
            Order.OrderStatusChoices.CANCELLED,
        ):
            order.order_status = Order.OrderStatusChoices.DELIVERED


def _is_allowed_ncm_user_agent(ua: str) -> bool:
    normalized = str(ua or "").strip().lower()
    if not normalized:
        # Some providers omit User-Agent in test callbacks.
        return True
    return (
        normalized.startswith("ncm-webhook/")
        or normalized.startswith("ncmwebhook/")
        or "nepalcanmove" in normalized
        or "ncm" in normalized
    )


@api_view(["GET", "POST"])
@permission_classes([AllowAny])
def ncm_webhook(request):
    if getattr(settings, "NCM_WEBHOOK_BYPASS_MODE", False):
        # Temporary emergency mode to satisfy provider URL verification quickly.
        return Response({"ok": True, "bypass": True, "status": "recevied"})

    if request.method == "GET":
        # Lightweight health response for provider "Test Webhook URL" checks.
        return Response({"ok": True, "detail": "NCM webhook endpoint reachable."})

    secret = str(getattr(settings, "NCM_WEBHOOK_SECRET", "") or "").strip()
    if secret and request.GET.get("secret") != secret:
        return Response({"detail": "Invalid or missing secret."}, status=http_status.HTTP_403_FORBIDDEN)

    if getattr(settings, "NCM_WEBHOOK_VALIDATE_USER_AGENT", True):
        ua = request.META.get("HTTP_USER_AGENT", "") or ""
        if not _is_allowed_ncm_user_agent(str(ua)):
            return Response({"detail": "Invalid User-Agent."}, status=http_status.HTTP_403_FORBIDDEN)

    try:
        data = request.data
    except ParseError:
        return Response({"detail": "Invalid request payload."}, status=http_status.HTTP_400_BAD_REQUEST)

    if not isinstance(data, dict):
        return Response({"detail": "Expected JSON object."}, status=http_status.HTTP_400_BAD_REQUEST)

    body: dict[str, Any] = data
    order_id_text = str(body.get("order_id") or "").strip()
    if body.get("test") is True or order_id_text.upper().startswith("TEST-"):
        # NCM test endpoint sends synthetic payloads. Respond immediately so
        # provider-side reachability checks do not depend on local DB state.
        return Response({"ok": True, "test": True})

    ncm_ids = _ncm_ids_from_body(body)
    if not ncm_ids:
        logger.info("NCM webhook: no order ids in payload keys=%s", list(body.keys()))
        return Response({"ok": True, "updated": 0})

    idem = _webhook_idempotency_key(body)
    payload_hash = hashlib.sha256(
        json.dumps(body, sort_keys=True, default=str, separators=(",", ":")).encode("utf-8")
    ).hexdigest()

    try:
        with transaction.atomic():
            NcmWebhookEvent.objects.create(
                idempotency_key=idem,
                event_name=str(body.get("event") or "")[:80],
                payload_hash=payload_hash[:64],
            )
    except IntegrityError:
        return Response({"ok": True, "duplicate": True})

    updated = 0
    first_order: Order | None = None
    with transaction.atomic():
        locked_rows = list(
            Order.objects.select_for_update()
            .filter(ncm_vendor_order_id__in=ncm_ids)
            .only(
                "id",
                "ncm_vendor_order_id",
                "order_status",
                "ncm_last_delivery_status",
                "ncm_status_updated_at",
                "updated_at",
            )
        )
        by_nid = {o.ncm_vendor_order_id: o for o in locked_rows}
        for nid in ncm_ids:
            order = by_nid.get(nid)
            if not order:
                logger.info("NCM webhook: no local order for ncm_vendor_order_id=%s", nid)
                continue
            _apply_webhook_to_order(order, body)
            order.save(
                update_fields=[
                    "ncm_last_delivery_status",
                    "ncm_status_updated_at",
                    "order_status",
                    "updated_at",
                ]
            )
            updated += 1
            if first_order is None:
                first_order = order

    if first_order is not None:
        NcmWebhookEvent.objects.filter(idempotency_key=idem).update(order_id=first_order.pk)

    return Response({"ok": True, "updated": updated})
