from django.db import migrations, models
import django.db.models.deletion


class Migration(migrations.Migration):
    dependencies = [
        ("core", "0023_blogpost_featured_image_alt"),
    ]

    operations = [
        migrations.AddField(
            model_name="order",
            name="order_type",
            field=models.CharField(
                choices=[("delivery", "Delivery"), ("pickup", "Pickup")],
                default="delivery",
                max_length=20,
            ),
        ),
        migrations.AddField(
            model_name="order",
            name="pickup_date_time",
            field=models.DateTimeField(blank=True, null=True),
        ),
        migrations.AddField(
            model_name="order",
            name="pickup_location",
            field=models.ForeignKey(
                blank=True,
                null=True,
                on_delete=django.db.models.deletion.SET_NULL,
                related_name="pickup_orders",
                to="core.location",
            ),
        ),
    ]
