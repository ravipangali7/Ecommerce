"""NCM-style webhook test endpoint (Flask `/webhooks/ncm` behavior, Django)."""

from __future__ import annotations

import json
import logging
import threading
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from django.conf import settings
from django.http import HttpResponse, JsonResponse
from django.views.decorators.csrf import csrf_exempt

logger = logging.getLogger(__name__)

_TEST_HOOK_BODY_FILE_MAX = 100 * 1024 * 1024
_PRINT_BODY_MAX = 8192


def _webhook_log_dir() -> Path:
    d = Path(settings.BASE_DIR) / "webhook_logs"
    d.mkdir(parents=True, exist_ok=True)
    return d


def _new_webhook_filename() -> str:
    """One new file per request: YYYY-MM-DD_webhook_HHMMSS_microseconds.txt"""
    now = datetime.now(timezone.utc)
    return (
        f"{now.strftime('%Y-%m-%d')}_webhook_{now.strftime('%H%M%S')}_{now.microsecond:06d}.txt"
    )


def _client_ip(request) -> str:
    xff = (request.META.get("HTTP_X_FORWARDED_FOR") or "").strip()
    if xff:
        return xff.split(",")[0].strip()
    return (request.META.get("REMOTE_ADDR") or "").strip() or "unknown"


def _snapshot_for_log(request) -> dict[str, str]:
    raw = request.body
    try:
        body_text = raw.decode("utf-8", errors="replace")
    except Exception:
        body_text = repr(raw)
    if len(body_text) > _TEST_HOOK_BODY_FILE_MAX:
        body_text = body_text[:_TEST_HOOK_BODY_FILE_MAX] + "\n... [truncated]"

    header_lines = [f"{k}: {v}" for k, v in sorted(request.headers.items())]
    ip = _client_ip(request)
    host = request.get_host()
    return {
        "client_ip": ip,
        "remote_addr": (request.META.get("REMOTE_ADDR") or "").strip() or "(none)",
        "x_forwarded_for": (request.META.get("HTTP_X_FORWARDED_FOR") or "").strip() or "(none)",
        "host": host,
        "scheme": request.scheme,
        "path": request.path,
        "absolute_uri": request.build_absolute_uri(),
        "user_agent": (request.META.get("HTTP_USER_AGENT") or "").strip() or "(none)",
        "referer": (request.META.get("HTTP_REFERER") or "").strip() or "(none)",
        "origin": (request.META.get("HTTP_ORIGIN") or "").strip() or "(none)",
        "server_name": (request.META.get("SERVER_NAME") or "").strip() or "(none)",
        "headers_block": "\n".join(header_lines),
        "body_text": body_text,
    }


def _format_webhook_log(snapshot: dict[str, str]) -> str:
    return (
        "NCM test_hook received a POST.\n\n"
        f"Client IP (best guess): {snapshot['client_ip']}\n"
        f"REMOTE_ADDR: {snapshot['remote_addr']}\n"
        f"X-Forwarded-For: {snapshot['x_forwarded_for']}\n"
        f"Host (domain as seen by Django): {snapshot['host']}\n"
        f"Scheme: {snapshot['scheme']}\n"
        f"Path: {snapshot['path']}\n"
        f"Full URL: {snapshot['absolute_uri']}\n"
        f"SERVER_NAME: {snapshot['server_name']}\n"
        f"User-Agent: {snapshot['user_agent']}\n"
        f"Referer: {snapshot['referer']}\n"
        f"Origin: {snapshot['origin']}\n\n"
        "--- HTTP headers ---\n"
        f"{snapshot['headers_block']}\n\n"
        "--- Raw body ---\n"
        f"{snapshot['body_text']}\n"
    )


def _schedule_webhook_file_write(
    *,
    headers_line: str,
    body_for_print: bytes,
    log_snapshot: dict[str, str],
) -> None:
    """Print + write log file after response is ready (daemon thread; does not block return)."""

    text = _format_webhook_log(log_snapshot)
    out_dir = _webhook_log_dir()
    filename = _new_webhook_filename()

    def run() -> None:
        try:
            print(headers_line)
            if len(body_for_print) > _PRINT_BODY_MAX:
                print(f"<body {len(body_for_print)} bytes, omitted from stdout>")
            else:
                print(body_for_print)
            path = out_dir / filename
            path.write_text(text, encoding="utf-8")
        except Exception:
            logger.exception("test_hook webhook file write failed")

    threading.Thread(target=run, daemon=True).start()


def _parse_json_body(request) -> dict[str, Any]:
    """Best-effort JSON object; never raises (NCM / portals may POST non-JSON test bodies)."""
    raw = request.body
    if not raw.strip():
        return {}
    try:
        text = raw.decode("utf-8")
    except UnicodeDecodeError:
        logger.warning("test_hook: body not valid UTF-8; treating as empty object")
        return {}
    try:
        data = json.loads(text)
    except json.JSONDecodeError:
        logger.warning("test_hook: body is not JSON; treating as empty object")
        return {}
    if not isinstance(data, dict):
        logger.warning("test_hook: JSON root is not an object; treating as empty object")
        return {}
    return data


@csrf_exempt
def test_hook(request):
    if request.method == "OPTIONS":
        r = HttpResponse(status=204)
        r["Allow"] = "POST, OPTIONS"
        return r
    if request.method != "POST":
        return JsonResponse({"detail": "Method not allowed"}, status=405)

    try:
        data = _parse_json_body(request)

        if data.get("test"):
            logger.info("Test webhook received")
            response = JsonResponse({"status": "success"})
        else:
            order_id = data.get("order_id")
            order_ids = data.get("order_ids", [])
            status = data.get("status")
            event = data.get("event")
            timestamp = data.get("timestamp")
            logger.info(
                "Order %s status updated to: %s (event=%s, timestamp=%s, order_ids=%s)",
                order_id or order_ids,
                status,
                event,
                timestamp,
                order_ids,
            )
            response = JsonResponse({"status": "received"})
    except Exception as e:
        logger.exception("Webhook error: %s", e)
        response = JsonResponse({"error": "processing failed"}, status=500)

    log_snapshot = _snapshot_for_log(request)
    body_copy = bytes(request.body)
    _schedule_webhook_file_write(
        headers_line=str(request.headers),
        body_for_print=body_copy,
        log_snapshot=log_snapshot,
    )
    return response
