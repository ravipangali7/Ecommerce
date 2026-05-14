"""Admin catalog and content lists (JWT + admin role)."""
from __future__ import annotations

from django.utils import timezone
from rest_framework import status as http_status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from core.api_json import banner_dict, blog_post_list_dict, brand_dict, category_dict, location_dict, page_public_dict, shipping_place_dict
from core.models import (
    Banner,
    BlogPost,
    Brand,
    Category,
    ContactMessage,
    Location,
    NewsletterMessage,
    Page,
    ProductInquiry,
    ProductReview,
    ShippingPlace,
    Subscriber,
)
from core.permissions import IsAdminRole
from core.services.email_service import newsletter_body_has_substance, send_newsletter_individual_emails
from core.views.admin.admin_list_query import _truthy_param, admin_list_response


@api_view(["GET"])
@permission_classes([IsAuthenticated, IsAdminRole])
def admin_category_list(request):
    qs = Category.objects.all().order_by("name")
    data = []
    for c in qs:
        data.append(category_dict(request, c, c.products.filter(is_active=True).count()))
    return Response(data)


@api_view(["GET"])
@permission_classes([IsAuthenticated, IsAdminRole])
def admin_brand_list(request):
    return Response([brand_dict(request, b) for b in Brand.objects.all().order_by("name")])


@api_view(["GET"])
@permission_classes([IsAuthenticated, IsAdminRole])
def admin_banner_list(request):
    return Response([banner_dict(request, b) for b in Banner.objects.all().order_by("-id")])


@api_view(["GET"])
@permission_classes([IsAuthenticated, IsAdminRole])
def admin_contact_message_list(request):

    def _row(m: ContactMessage):
        return {
            "id": m.id,
            "name": m.name,
            "email": m.email,
            "phone": m.phone,
            "subject": m.subject,
            "message": m.message,
            "isRead": m.is_read,
            "createdAt": m.created_at.isoformat(),
        }

    def _filters(qs, req):
        r = _truthy_param(req.GET.get("isRead"))
        if r is not None:
            qs = qs.filter(is_read=r)
        return qs

    payload = admin_list_response(
        request,
        ContactMessage.objects.all(),
        search_fields=("name", "email", "phone", "subject", "message"),
        sort_map={"createdAt": "created_at", "id": "id"},
        default_order=("-created_at",),
        serialize=_row,
        apply_filters=_filters,
    )
    return Response(payload)


@api_view(["PATCH"])
@permission_classes([IsAuthenticated, IsAdminRole])
def admin_contact_message_patch(request, pk: int):
    m = ContactMessage.objects.filter(pk=pk).first()
    if not m:
        return Response(status=404)
    if "isRead" in request.data:
        m.is_read = bool(request.data.get("isRead"))
        m.save(update_fields=["is_read", "updated_at"])
    return Response({"id": m.id, "isRead": m.is_read})


@api_view(["GET"])
@permission_classes([IsAuthenticated, IsAdminRole])
def admin_review_list(request):

    def _row(r: ProductReview):
        return {
            "id": r.id,
            "customerName": r.customer.get_full_name() or r.customer.email,
            "productId": r.product_id,
            "productName": r.product.name,
            "rating": r.rating,
            "review": r.review,
            "isApproved": r.is_approved,
            "isReported": r.is_reported,
            "createdAt": r.created_at.isoformat(),
        }

    def _filters(qs, req):
        ap = _truthy_param(req.GET.get("isApproved"))
        if ap is not None:
            qs = qs.filter(is_approved=ap)
        rep = _truthy_param(req.GET.get("isReported"))
        if rep is not None:
            qs = qs.filter(is_reported=rep)
        return qs

    payload = admin_list_response(
        request,
        ProductReview.objects.select_related("customer", "product"),
        search_fields=(
            "review",
            "product__name",
            "product__sku",
            "customer__email",
            "customer__first_name",
            "customer__last_name",
        ),
        sort_map={"createdAt": "created_at", "id": "id", "rating": "rating"},
        default_order=("-created_at",),
        serialize=_row,
        apply_filters=_filters,
    )
    return Response(payload)


@api_view(["PATCH"])
@permission_classes([IsAuthenticated, IsAdminRole])
def admin_review_patch(request, pk: int):
    r = ProductReview.objects.filter(pk=pk).first()
    if not r:
        return Response(status=404)
    if "isApproved" in request.data:
        r.is_approved = bool(request.data.get("isApproved"))
        r.save(update_fields=["is_approved", "updated_at"])
    return Response({"id": r.id, "isApproved": r.is_approved})


def _inquiry_admin_row(inq: ProductInquiry) -> dict:
    return {
        "id": inq.id,
        "productId": inq.product_id,
        "productName": inq.product.name if inq.product_id else "",
        "productSlug": inq.product.slug if inq.product_id else "",
        "name": inq.name,
        "email": inq.email,
        "phone": inq.phone,
        "question": inq.question,
        "answer": inq.answer,
        "answeredAt": inq.answered_at.isoformat() if inq.answered_at else "",
        "isPublic": inq.is_public,
        "isRead": inq.is_read,
        "isAnswered": bool(inq.answer.strip()) if inq.answer else False,
        "createdAt": inq.created_at.isoformat(),
    }


@api_view(["GET"])
@permission_classes([IsAuthenticated, IsAdminRole])
def admin_product_inquiry_list(request):
    def _filters(qs, req):
        r = _truthy_param(req.GET.get("isRead"))
        if r is not None:
            qs = qs.filter(is_read=r)
        ans = _truthy_param(req.GET.get("isAnswered"))
        if ans is True:
            qs = qs.exclude(answer="")
        elif ans is False:
            qs = qs.filter(answer="")
        pub = _truthy_param(req.GET.get("isPublic"))
        if pub is not None:
            qs = qs.filter(is_public=pub)
        return qs

    payload = admin_list_response(
        request,
        ProductInquiry.objects.select_related("product"),
        search_fields=("name", "email", "phone", "question", "answer", "product__name"),
        sort_map={"createdAt": "created_at", "id": "id"},
        default_order=("-created_at",),
        serialize=_inquiry_admin_row,
        apply_filters=_filters,
    )
    return Response(payload)


@api_view(["PATCH"])
@permission_classes([IsAuthenticated, IsAdminRole])
def admin_product_inquiry_patch(request, pk: int):
    inq = ProductInquiry.objects.select_related("product").filter(pk=pk).first()
    if not inq:
        return Response(status=404)
    update_fields: list[str] = []
    if "answer" in request.data:
        inq.answer = str(request.data.get("answer") or "").strip()[:5000]
        if inq.answer:
            inq.answered_at = timezone.now()
            inq.answered_by = request.user if request.user.is_authenticated else None
            update_fields.extend(["answered_at", "answered_by"])
        else:
            inq.answered_at = None
            inq.answered_by = None
            update_fields.extend(["answered_at", "answered_by"])
        update_fields.append("answer")
    if "isPublic" in request.data:
        inq.is_public = bool(request.data.get("isPublic"))
        update_fields.append("is_public")
    if "isRead" in request.data:
        inq.is_read = bool(request.data.get("isRead"))
        update_fields.append("is_read")
    if update_fields:
        update_fields.append("updated_at")
        inq.save(update_fields=update_fields)
    return Response(_inquiry_admin_row(inq))


@api_view(["DELETE"])
@permission_classes([IsAuthenticated, IsAdminRole])
def admin_product_inquiry_delete(request, pk: int):
    inq = ProductInquiry.objects.filter(pk=pk).first()
    if not inq:
        return Response(status=404)
    inq.delete()
    return Response(status=http_status.HTTP_204_NO_CONTENT)


@api_view(["GET"])
@permission_classes([IsAuthenticated, IsAdminRole])
def admin_page_list(request):
    qs = Page.objects.all().order_by("position", "title")
    return Response([page_public_dict(request, p) for p in qs])


@api_view(["GET"])
@permission_classes([IsAuthenticated, IsAdminRole])
def admin_blog_list(request):
    qs = BlogPost.objects.select_related("category").order_by("-created_at")[:200]
    return Response([blog_post_list_dict(request, p) for p in qs])


@api_view(["GET"])
@permission_classes([IsAuthenticated, IsAdminRole])
def admin_subscriber_list(request):

    def _row(s: Subscriber):
        return {"id": s.id, "email": s.email, "status": s.status, "createdAt": s.created_at.isoformat()}

    payload = admin_list_response(
        request,
        Subscriber.objects.all(),
        search_fields=("email", "status"),
        sort_map={"createdAt": "created_at", "id": "id", "email": "email"},
        default_order=("-created_at",),
        serialize=_row,
    )
    return Response(payload)


@api_view(["POST"])
@permission_classes([IsAuthenticated, IsAdminRole])
def admin_newsletter_send(request):
    subject = str(request.data.get("subject") or "").strip()
    message = str(request.data.get("message") or "").strip()
    if not subject or not newsletter_body_has_substance(message):
        return Response({"detail": "subject and message are required."}, status=http_status.HTTP_400_BAD_REQUEST)

    emails = list(Subscriber.objects.filter(status=True).order_by("id").values_list("email", flat=True))
    if not emails:
        return Response({"detail": "No active subscribers to send to."}, status=http_status.HTTP_400_BAD_REQUEST)

    result = send_newsletter_individual_emails(subject=subject, text_body=message, recipient_emails=emails)
    sent_count = int(result.get("sent_count") or 0)
    st = NewsletterMessage.StatusChoices.SENT if sent_count else NewsletterMessage.StatusChoices.DRAFT
    NewsletterMessage.objects.create(
        subject=subject[:255],
        message=message,
        status=st,
        sent_at=timezone.now() if sent_count else None,
        sent_count=sent_count,
        created_by=request.user if getattr(request, "user", None) and request.user.is_authenticated else None,
    )

    if not result.get("success"):
        return Response(
            {
                "detail": result.get("message") or "Newsletter could not be sent.",
                "sentCount": sent_count,
                "failedCount": int(result.get("failed_count") or 0),
            },
            status=http_status.HTTP_502_BAD_GATEWAY,
        )

    return Response(
        {
            "sentCount": sent_count,
            "failedCount": int(result.get("failed_count") or 0),
            "message": result.get("message") or "Newsletter sent.",
        },
        status=http_status.HTTP_200_OK,
    )


@api_view(["GET"])
@permission_classes([IsAuthenticated, IsAdminRole])
def admin_shipping_place_list(request):
    return Response([shipping_place_dict(sp) for sp in ShippingPlace.objects.all().order_by("place")])


@api_view(["PATCH"])
@permission_classes([IsAuthenticated, IsAdminRole])
def admin_shipping_place_patch(request, pk: int):
    from decimal import Decimal

    sp = ShippingPlace.objects.filter(pk=pk).first()
    if not sp:
        return Response(status=404)
    if "status" in request.data:
        sp.status = bool(request.data.get("status"))
    if "price" in request.data:
        sp.price = Decimal(str(request.data.get("price")))
    if "place" in request.data:
        sp.place = str(request.data.get("place") or "")[:120]
    sp.save()
    return Response(shipping_place_dict(sp))


@api_view(["GET"])
@permission_classes([IsAuthenticated, IsAdminRole])
def admin_location_list(request):
    return Response([location_dict(request, loc) for loc in Location.objects.all().order_by("name")])
