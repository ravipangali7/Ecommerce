"""
Minimal endpoint for NCM merchant portal "Test Webhook" / URL registration.

Plain Django (no DRF), CSRF-exempt, fixed tiny body — responds in milliseconds so NCM’s
10s timeout is never at risk. Use the real `/api/integrations/ncm/webhook/` once the URL
is saved and you disable bypass mode.
"""

from __future__ import annotations

from django.http import HttpResponse
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_http_methods

# Pre-encoded body: no JSON serialization on each request.
_NCM_PING_JSON = b'{"ok":true,"ncm_portal_ping":true}'


@csrf_exempt
@require_http_methods(["GET", "HEAD", "POST", "OPTIONS"])
def ncm_portal_ping(request):
    return HttpResponse(_NCM_PING_JSON, content_type="application/json; charset=utf-8")
