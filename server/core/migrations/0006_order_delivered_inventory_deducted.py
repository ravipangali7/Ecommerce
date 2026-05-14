# Generated manually for fulfillment inventory.

from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("core", "0005_setting_qr_and_related"),
    ]

    operations = [
        migrations.AddField(
            model_name="order",
            name="inventory_deducted_at",
            field=models.DateTimeField(blank=True, null=True),
        ),
        migrations.AlterField(
            model_name="order",
            name="order_status",
            field=models.CharField(
                choices=[
                    ("pending", "Pending"),
                    ("processing", "Processing"),
                    ("delivered", "Delivered"),
                    ("completed", "Completed"),
                    ("cancelled", "Cancelled"),
                ],
                default="pending",
                max_length=20,
            ),
        ),
    ]
