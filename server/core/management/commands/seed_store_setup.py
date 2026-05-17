from datetime import timedelta
from decimal import Decimal

from django.core.management.base import BaseCommand
from django.utils import timezone

from core.models import Coupon, Setting, ShippingPlace


class Command(BaseCommand):
    help = "Seed singleton setting, shipping places, and a sample coupon."

    def handle(self, *args, **options):
        setting, created = Setting.objects.get_or_create(
            id=1,
            defaults={
                "site_name": "Ecommerce Ecommerce",
                "emi_enable": True,
                "emi_minimum_amount": Decimal("5000"),
                "emi_interest_rate": Decimal("12.5"),
                "emi_tenure_options": [3, 6, 9, 12],
                "per_refer_point": 10,
                "per_order_commission": Decimal("100"),
                "per_order_point": 5,
            },
        )
        if not created:
            setting.site_name = setting.site_name or "Ecommerce Ecommerce"
            setting.save(update_fields=["site_name", "updated_at"])

        ShippingPlace.objects.get_or_create(place="Kathmandu Valley", defaults={"price": Decimal("150"), "status": True})
        ShippingPlace.objects.get_or_create(place="Outside Valley", defaults={"price": Decimal("300"), "status": True})

        Coupon.objects.get_or_create(
            code="WELCOME10",
            defaults={
                "description": "10% discount for new customers",
                "discount_type": Coupon.DiscountTypeChoices.PERCENTAGE,
                "discount_value": Decimal("10"),
                "start_date": timezone.now(),
                "end_date": timezone.now() + timedelta(days=180),
                "usage_limit": 1000,
            },
        )

        self.stdout.write(self.style.SUCCESS("Store setup seeded successfully."))
