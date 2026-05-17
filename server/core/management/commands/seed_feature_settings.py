from django.core.management.base import BaseCommand

from core.models import FeatureSetting

DEFAULTS = [
    # Admin sidebar modules
    ("dashboard", "Dashboard", True, False),
    ("product", "Products", True, False),
    ("category", "Categories", True, False),
    ("subcategory", "Sub categories", True, False),
    ("childcategory", "Child categories", True, False),
    ("brand", "Brands", True, True),
    ("pos", "POS", True, False),
    ("order", "All Orders", True, False),
    ("pickuporder", "Pickup Orders", True, False),
    ("partialpayment", "Partial Payments", True, False),
    ("refund", "Refunds", True, False),
    ("prebooking", "Pre-bookings", True, False),
    ("bookingtype", "Booking types", True, False),
    ("booking", "Book appointment", True, True),
    ("flashdeal", "Flash Deals", True, True),
    ("coupon", "Coupons", True, False),
    ("user", "Customers", True, False),
    ("productreview", "Reviews", True, False),
    ("productinquiry", "Product Q&A", True, False),
    ("emiapplication", "EMI Applications", True, False),
    ("page", "Pages", True, False),
    ("blogcategory", "Blog Category", True, False),
    ("blogpost", "Blog", True, True),
    ("banner", "Banners", True, False),
    ("newslettermessage", "Newsletter", True, False),
    ("pushnotificationcampaign", "Push Notifications", True, False),
    ("contactmessage", "Messages", True, False),
    ("faqentry", "FAQs", True, False),
    ("location", "Locations", True, True),
    ("shippingplace", "Shipping", True, False),
    ("setting", "Settings", True, False),
    # Storefront-only / account modules
    ("emicalculator", "EMI Calculator", True, True),
    ("contact", "Contact", True, True),
    ("redeem", "Redeem", True, True),
    ("referral", "Referrals", True, False),
    ("pointstransaction", "Points & Rewards", True, False),
]


class Command(BaseCommand):
    help = "Seed FeatureSetting rows for admin sidebar and storefront navigation."

    def add_arguments(self, parser):
        parser.add_argument(
            "--reset",
            action="store_true",
            help="Delete all feature settings and reseed from defaults.",
        )

    def handle(self, *args, **options):
        if options["reset"]:
            deleted, _ = FeatureSetting.objects.all().delete()
            self.stdout.write(f"Deleted {deleted} feature setting row(s).")
            for model_name, label, is_active, in_navbar in DEFAULTS:
                FeatureSetting.objects.create(
                    model_name=model_name,
                    label=label,
                    is_active=is_active,
                    in_navbar=in_navbar,
                )
            self.stdout.write(self.style.SUCCESS(f"Feature settings reset ({len(DEFAULTS)} rows)."))
            return

        created = 0
        for model_name, label, is_active, in_navbar in DEFAULTS:
            _, was_created = FeatureSetting.objects.get_or_create(
                model_name=model_name,
                defaults={"label": label, "is_active": is_active, "in_navbar": in_navbar},
            )
            if was_created:
                created += 1
        self.stdout.write(self.style.SUCCESS(f"Feature settings ready ({created} created)."))
