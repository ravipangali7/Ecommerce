from django.urls import path

from core.views.integrations import ncm_webhook

urlpatterns = [
    path("ncm/webhook/", ncm_webhook.ncm_webhook, name="api_ncm_webhook"),
]
