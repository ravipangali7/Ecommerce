from decimal import Decimal

from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("core", "0013_setting_free_shipping_above"),
    ]

    operations = [
        migrations.AddField(
            model_name="product",
            name="emi_downpayment_percentage",
            field=models.DecimalField(
                decimal_places=2,
                default=Decimal("0"),
                help_text="Minimum down payment as % of financed price when EMI applies; 0 = no product-specific minimum.",
                max_digits=5,
            ),
        ),
    ]
