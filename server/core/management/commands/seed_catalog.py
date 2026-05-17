from decimal import Decimal

from django.core.management.base import BaseCommand

from core.models import Brand, Category, ChildCategory, Product, ProductImage, SubCategory, Unit


class Command(BaseCommand):
    help = "Seed ecommerce catalog entities (categories, brand, unit, products)."

    def handle(self, *args, **options):
        electronics, _ = Category.objects.get_or_create(name="Electronics", defaults={"featured": True, "status": True})
        mobile, _ = SubCategory.objects.get_or_create(category=electronics, name="Mobile Phones")
        smartphones, _ = ChildCategory.objects.get_or_create(sub_category=mobile, name="Smartphones")
        brand, _ = Brand.objects.get_or_create(name="Ecommerce Tech")
        unit, _ = Unit.objects.get_or_create(name="Piece")

        product, created = Product.objects.get_or_create(
            sku="Ecommerce-PHONE-001",
            defaults={
                "name": "Ecommerce Neo Phone",
                "category": electronics,
                "subcategory": mobile,
                "child_category": smartphones,
                "brand": brand,
                "unit": unit,
                "stock": 30,
                "price": Decimal("55000"),
                "discount": Decimal("5"),
                "discount_type": Product.DiscountTypeChoices.PERCENTAGE,
                "is_active": True,
                "is_featured": True,
                "emi_eligible": True,
                "has_variations": True,
                "variants_data": {"ram": ["8GB", "12GB"], "color": ["Black", "Silver"]},
                "is_guaranteed": True,
                "guarantee_text": "1 year brand warranty",
            },
        )

        if created:
            ProductImage.objects.get_or_create(
                product=product,
                variation="default",
                defaults={"image_url": "products/images/default-product.jpg", "is_main": True},
            )

        self.stdout.write(self.style.SUCCESS(f"Catalog seeded. Product created: {created}"))
