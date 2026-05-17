"""Admin dashboard aggregates (function-based). Prefix: /api/admin/ — see dynamic.md."""
from __future__ import annotations

from decimal import Decimal

from django.db.models import Count, Sum
from django.db.models.functions import TruncMonth
from django.utils import timezone
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from core.api_json import setting_admin_dict
from core.models import Order, Product, Setting, User
from core.permissions import IsAdminRole


def _get_or_create_setting() -> Setting:
    s = Setting.objects.first()
    if s:
        return s
    return Setting.objects.create(site_name="Ecommerce Store")


@api_view(["GET"])
@permission_classes([IsAuthenticated, IsAdminRole])
def admin_dashboard_summary(request):
    setting = _get_or_create_setting()
    orders = Order.objects.all()
    paid = orders.filter(payment_status=Order.PaymentStatusChoices.PAID)
    revenue = paid.aggregate(total=Sum("total"))["total"] or Decimal("0")

    order_status_rows = (
        orders.values("order_status").annotate(value=Count("id")).order_by()
    )
    order_status_chart = [
        {"name": str(r["order_status"]).replace("_", " ").title(), "value": r["value"]}
        for r in order_status_rows
    ]

    revenue_by_month = []
    for row in (
        paid.annotate(month=TruncMonth("placed_at"))
        .values("month")
        .annotate(revenue=Sum("total"))
        .order_by("month")[:12]
    ):
        if row["month"]:
            revenue_by_month.append(
                {
                    "month": row["month"].strftime("%b"),
                    "revenue": float(row["revenue"] or 0),
                }
            )

    low_stock_threshold = 10
    low_stock = Product.objects.filter(is_active=True, stock__lte=low_stock_threshold, stock__gt=0).count()

    from datetime import timedelta

    today = timezone.now().date()
    month_ago = timezone.now() - timedelta(days=30)

    payload = {
        "stats": {
            "totalRevenue": float(revenue),
            "ordersToday": orders.filter(placed_at__date=today).count(),
            "newCustomers": User.objects.filter(
                role=User.RoleChoices.CUSTOMER, date_joined__gte=month_ago
            ).count(),
            "activeProducts": Product.objects.filter(is_active=True).count(),
            "lowStockProducts": low_stock,
            "revenueTrend": 0,
            "ordersTrend": 0,
            "customersTrend": 0,
        },
        "revenueChart": revenue_by_month,
        "orderStatusChart": order_status_chart,
        "setting": _setting_safe(setting_admin_dict(request, setting)),
    }
    return Response(payload)


def _setting_safe(d: dict) -> dict:
    return {**d}
