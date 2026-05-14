from __future__ import annotations

import json
import os
from functools import lru_cache
from pathlib import Path

from django.conf import settings
from firebase_admin import credentials, initialize_app, messaging

_DEFAULT_SERVICE_ACCOUNT = Path(settings.BASE_DIR) / "firebase-service.json"


def _firebase_cred_from_env():
    # Primary path from Django settings / env (firebase.md: FIREBASE_CREDENTIALS_PATH).
    configured_path = str(getattr(settings, "FIREBASE_CREDENTIALS_PATH", "") or "").strip()
    if configured_path:
        expanded = Path(configured_path).expanduser().resolve()
        if expanded.is_file():
            try:
                return credentials.Certificate(str(expanded))
            except Exception:
                pass

    raw = (os.environ.get("FIREBASE_SERVICE_ACCOUNT_JSON") or "").strip()
    if raw:
        try:
            if raw.startswith("{"):
                return credentials.Certificate(json.loads(raw))
            if os.path.exists(raw):
                return credentials.Certificate(raw)
        except Exception:
            return None
    legacy_path = (os.environ.get("FIREBASE_SERVICE_ACCOUNT_FILE") or "").strip()
    if legacy_path and os.path.exists(legacy_path):
        try:
            return credentials.Certificate(legacy_path)
        except Exception:
            return None
    if _DEFAULT_SERVICE_ACCOUNT.is_file():
        try:
            return credentials.Certificate(str(_DEFAULT_SERVICE_ACCOUNT))
        except Exception:
            return None
    return None


@lru_cache(maxsize=1)
def _firebase_ready() -> bool:
    cred = _firebase_cred_from_env()
    if cred is None:
        return False
    initialize_app(cred)
    return True


def send_web_push_multicast(
    *,
    tokens: list[str],
    title: str,
    body: str,
    image_url: str = "",
    redirect_url: str = "",
    data: dict[str, str] | None = None,
) -> dict[str, int]:
    cleaned_tokens = [t.strip() for t in tokens if str(t).strip()]
    if not cleaned_tokens:
        return {"sent": 0, "failed": 0}
    if not _firebase_ready():
        raise RuntimeError(
            "Firebase is not configured. Set FIREBASE_CREDENTIALS_PATH or place the Admin SDK JSON at "
            f"{_DEFAULT_SERVICE_ACCOUNT} (fallback), or use FIREBASE_SERVICE_ACCOUNT_FILE / FIREBASE_SERVICE_ACCOUNT_JSON."
        )

    payload_data = dict(data or {})
    if redirect_url:
        payload_data["redirectUrl"] = redirect_url

    notification = messaging.Notification(
        title=title[:150],
        body=body[:1000],
        image=image_url or None,
    )
    message = messaging.MulticastMessage(
        tokens=cleaned_tokens,
        notification=notification,
        data=payload_data,
        webpush=messaging.WebpushConfig(
            fcm_options=messaging.WebpushFCMOptions(link=redirect_url or None),
        ),
    )
    response = messaging.send_each_for_multicast(message)
    return {"sent": response.success_count, "failed": response.failure_count}
