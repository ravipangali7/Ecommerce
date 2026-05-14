"""Admin APIs for verifying customer-submitted partial payments."""
from __future__ import annotations

from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status as http_status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from core.api_json import partial_payment_admin_dict, refund_admin_dict
from core.models import PartialPayment, Refund
from core.permissions import IsAdminRole
from core.views.admin.admin_list_query import admin_list_response
from core.services.business import (
    BusinessLogicError,
    approve_partial_payment,
    approve_refund,
    reject_partial_payment,
    reject_refund,
)


@api_view(["GET"])
@permission_classes([IsAuthenticated, IsAdminRole])
def admin_partial_payment_list(request):
    base = PartialPayment.objects.select_related(
        "order",
        "pre_booking",
        "pre_booking__product",
        "created_by",
    )

    def _filters(qs, req):
        status_filter = (req.GET.get("status") or "pending").strip().lower()
        if status_filter == "pending":
            return qs.filter(payment_status=PartialPayment.PaymentStatusChoices.PENDING)
        if status_filter == "all":
            return qs
        return qs.filter(payment_status=status_filter)

    payload = admin_list_response(
        request,
        base,
        search_fields=(
            "payment_number",
            "transaction_id",
            "notes",
            "order__order_number",
            "pre_booking__product__name",
            "pre_booking__product__sku",
            "created_by__email",
            "created_by__first_name",
            "created_by__last_name",
        ),
        sort_map={"createdAt": "created_at", "id": "id", "amount": "amount"},
        default_order=("-created_at",),
        serialize=lambda p: partial_payment_admin_dict(request, p),
        apply_filters=_filters,
    )
    return Response(payload)


@api_view(["POST"])
@permission_classes([IsAuthenticated, IsAdminRole])
def admin_partial_payment_approve(request, pk: int):
    p = get_object_or_404(PartialPayment, pk=pk)
    note = str(request.data.get("note") or "")[:500]
    try:
        approve_partial_payment(partial_payment=p, approved_by=request.user, note=note or "Partial payment approved")
    except BusinessLogicError as e:
        return Response({"detail": str(e)}, status=http_status.HTTP_400_BAD_REQUEST)
    p.refresh_from_db()
    return Response(partial_payment_admin_dict(request, p))


@api_view(["POST"])
@permission_classes([IsAuthenticated, IsAdminRole])
def admin_partial_payment_reject(request, pk: int):
    p = get_object_or_404(PartialPayment, pk=pk)
    reason = str(request.data.get("reason") or request.data.get("rejectionReason") or "").strip()
    try:
        reject_partial_payment(partial_payment=p, rejected_by=request.user, reason=reason)
    except BusinessLogicError as e:
        return Response({"detail": str(e)}, status=http_status.HTTP_400_BAD_REQUEST)
    p.refresh_from_db()
    return Response(partial_payment_admin_dict(request, p))


@api_view(["PATCH"])
@permission_classes([IsAuthenticated, IsAdminRole])
def admin_partial_payment_detail(request, pk: int):
    """Update installment status: approve (completed), reject, or mark failed/refunded (no balance move)."""
    p = get_object_or_404(PartialPayment.objects.select_related("order", "pre_booking"), pk=pk)
    data = request.data if isinstance(request.data, dict) else {}
    new_status = str(data.get("paymentStatus") or "").strip()
    allowed = {c for c, _ in PartialPayment.PaymentStatusChoices.choices}
    if new_status not in allowed:
        return Response({"detail": "Invalid payment status."}, status=http_status.HTTP_400_BAD_REQUEST)
    if new_status == p.payment_status:
        return Response(partial_payment_admin_dict(request, p))

    cur = p.payment_status
    PPC = PartialPayment.PaymentStatusChoices

    if cur == PPC.COMPLETED:
        return Response(
            {"detail": "Completed installments cannot be changed from the admin API."},
            status=http_status.HTTP_400_BAD_REQUEST,
        )

    if new_status == PPC.COMPLETED:
        if cur != PPC.PENDING:
            return Response(
                {"detail": "Only pending installments can be approved (completed)."},
                status=http_status.HTTP_400_BAD_REQUEST,
            )
        note = str(data.get("note") or "").strip()[:500] or "Approved from order admin"
        try:
            approve_partial_payment(partial_payment=p, approved_by=request.user, note=note)
        except BusinessLogicError as e:
            return Response({"detail": str(e)}, status=http_status.HTTP_400_BAD_REQUEST)
        p.refresh_from_db()
        return Response(partial_payment_admin_dict(request, p))

    if new_status == PPC.REJECTED:
        if cur != PPC.PENDING:
            return Response(
                {"detail": "Only pending installments can be rejected."},
                status=http_status.HTTP_400_BAD_REQUEST,
            )
        reason = str(data.get("rejectionReason") or data.get("reason") or "").strip()
        if not reason:
            return Response({"detail": "Rejection reason is required."}, status=http_status.HTTP_400_BAD_REQUEST)
        try:
            reject_partial_payment(partial_payment=p, rejected_by=request.user, reason=reason[:2000])
        except BusinessLogicError as e:
            return Response({"detail": str(e)}, status=http_status.HTTP_400_BAD_REQUEST)
        p.refresh_from_db()
        return Response(partial_payment_admin_dict(request, p))

    if new_status in (PPC.FAILED, PPC.REFUNDED):
        if cur != PPC.PENDING:
            return Response(
                {"detail": "Failed or refunded can only be set from pending."},
                status=http_status.HTTP_400_BAD_REQUEST,
            )
        p.payment_status = new_status
        p.processed_at = timezone.now()
        p.save(update_fields=["payment_status", "processed_at", "updated_at"])
        p.refresh_from_db()
        return Response(partial_payment_admin_dict(request, p))

    return Response(
        {"detail": "That status change is not supported from this screen."},
        status=http_status.HTTP_400_BAD_REQUEST,
    )


@api_view(["GET"])
@permission_classes([IsAuthenticated, IsAdminRole])
def admin_refund_list(request):
    base = Refund.objects.select_related("order", "customer", "processed_by")

    def _filters(qs, req):
        status_filter = (req.GET.get("status") or "pending").strip().lower()
        if status_filter == "pending":
            return qs.filter(status=Refund.StatusChoices.PENDING)
        if status_filter == "all":
            return qs
        return qs.filter(status=status_filter)

    payload = admin_list_response(
        request,
        base,
        search_fields=(
            "customer__email",
            "customer__first_name",
            "customer__last_name",
            "order__order_number",
            "admin_notes",
            "customer_reason",
        ),
        sort_map={"createdAt": "created_at", "id": "id", "refundAmount": "refund_amount"},
        default_order=("-created_at",),
        serialize=lambda r: refund_admin_dict(request, r),
        apply_filters=_filters,
    )
    return Response(payload)


@api_view(["POST"])
@permission_classes([IsAuthenticated, IsAdminRole])
def admin_refund_approve(request, pk: int):
    refund = get_object_or_404(Refund.objects.select_related("order", "customer", "processed_by"), pk=pk)
    note = str(request.data.get("note") or request.data.get("adminNotes") or "").strip()[:2000]
    try:
        approve_refund(refund=refund, processed_by=request.user, admin_notes=note or refund.admin_notes)
    except BusinessLogicError as e:
        return Response({"detail": str(e)}, status=http_status.HTTP_400_BAD_REQUEST)
    refund.refresh_from_db()
    return Response(refund_admin_dict(request, refund))


@api_view(["POST"])
@permission_classes([IsAuthenticated, IsAdminRole])
def admin_refund_reject(request, pk: int):
    refund = get_object_or_404(Refund.objects.select_related("order", "customer", "processed_by"), pk=pk)
    reason = str(request.data.get("reason") or request.data.get("rejectedReason") or "").strip()
    try:
        reject_refund(refund=refund, processed_by=request.user, reason=reason[:2000])
    except BusinessLogicError as e:
        return Response({"detail": str(e)}, status=http_status.HTTP_400_BAD_REQUEST)
    refund.refresh_from_db()
    return Response(refund_admin_dict(request, refund))
