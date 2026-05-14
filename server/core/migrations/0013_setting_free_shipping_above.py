from decimal import Decimal

from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("core", "0012_remove_product_type_and_order_partial_fields"),
    ]

    operations = [
        migrations.AddField(
            model_name="setting",
            name="free_shipping_above",
            field=models.DecimalField(
                decimal_places=2,
                default=Decimal("20000"),
                help_text="Orders with subtotal at or above this amount get shipping fee 0.",
                max_digits=12,
            ),
        ),
    ]
