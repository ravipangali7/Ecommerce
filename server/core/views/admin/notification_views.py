from __future__ import annotations

from pathlib import Path
from uuid import uuid4

from django.core.files.storage import default_storage
from rest_framework import status
from rest_framework.decorators import api_view, parser_classes, permission_classes
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from core.models import Coupon, FlashDeal, Product, PushNotificationCampaign, User
from core.permissions import IsAdminRole
from core.services.push_notification_service import send_web_push_multicast


@api_view(["POST"])
@permission_classes([IsAuthenticated, IsAdminRole])
@parser_classes([JSONParser, MultiPartParser, FormParser])
def admin_push_notification_send(request):
    notification_type = str(request.data.get("type") or "").strip()
    title = str(request.data.get("title") or "").strip()
    body = str(request.data.get("body") or "").strip()
    image_url = str(request.data.get("imageUrl") or "").strip()
    redirect_url = str(request.data.get("redirectUrl") or "").strip()
    product_id = request.data.get("productId")
    flash_deal_id = request.data.get("flashDealId")
    coupon_id = request.data.get("couponId")

    if notification_type not in PushNotificationCampaign.TypeChoices.values:
        return Response({"detail": "Invalid notification type."}, status=status.HTTP_400_BAD_REQUEST)
    if not title or not body:
        return Response({"detail": "title and body are required."}, status=status.HTTP_400_BAD_REQUEST)

    product = None
    flash_deal = None
    coupon = None
    if notification_type == PushNotificationCampaign.TypeChoices.NEW_PRODUCT:
        if not product_id:
            return Response({"detail": "productId is required for New Product."}, status=status.HTTP_400_BAD_REQUEST)
        product = Product.objects.filter(pk=product_id).first()
        if not product:
            return Response({"detail": "Product not found."}, status=status.HTTP_400_BAD_REQUEST)
    elif notification_type == PushNotificationCampaign.TypeChoices.FLASH_DEAL:
        if not flash_deal_id:
            return Response({"detail": "flashDealId is required for Flash Deal."}, status=status.HTTP_400_BAD_REQUEST)
        flash_deal = FlashDeal.objects.filter(pk=flash_deal_id).first()
        if not flash_deal:
            return Response({"detail": "Flash deal not found."}, status=status.HTTP_400_BAD_REQUEST)
    elif notification_type == PushNotificationCampaign.TypeChoices.COUPON:
        if not coupon_id:
            return Response({"detail": "couponId is required for Coupon."}, status=status.HTTP_400_BAD_REQUEST)
        coupon = Coupon.objects.filter(pk=coupon_id).first()
        if not coupon:
            return Response({"detail": "Coupon not found."}, status=status.HTTP_400_BAD_REQUEST)

    image_file = request.FILES.get("image")
    if image_file:
        ext = Path(getattr(image_file, "name", "")).suffix or ".webp"
        stored_path = default_storage.save(f"push-notifications/{uuid4().hex}{ext}", image_file)
        resolved = default_storage.url(stored_path)
        image_url = resolved if str(resolved).startswith("http") else request.build_absolute_uri(resolved)

    token_rows = User.objects.exclude(fcm_token="").values_list("fcm_token", flat=True).distinct()
    tokens = [str(t).strip() for t in token_rows if str(t).strip()]
    if not tokens:
        return Response({"detail": "No active web push tokens found."}, status=status.HTTP_400_BAD_REQUEST)

    payload_data = {
        "type": notification_type,
        "campaignTitle": title[:150],
    }
    if product:
        payload_data["productId"] = str(product.id)
    if flash_deal:
        payload_data["flashDealId"] = str(flash_deal.id)
    if coupon:
        payload_data["couponId"] = str(coupon.id)

    try:
        send_result = send_web_push_multicast(
            tokens=tokens,
            title=title,
            body=body,
            image_url=image_url,
            redirect_url=redirect_url,
            data=payload_data,
        )
    except Exception as exc:
        return Response({"detail": str(exc)}, status=status.HTTP_502_BAD_GATEWAY)

    campaign = PushNotificationCampaign.objects.create(
        type=notification_type,
        title=title[:150],
        body=body,
        image_url=image_url,
        redirect_url=redirect_url,
        product=product,
        flash_deal=flash_deal,
        coupon=coupon,
        sent_count=send_result["sent"],
        failed_count=send_result["failed"],
        created_by=request.user if request.user.is_authenticated else None,
    )
    return Response(
        {
            "id": campaign.id,
            "sentCount": send_result["sent"],
            "failedCount": send_result["failed"],
            "totalTokens": len(tokens),
        }
    )
