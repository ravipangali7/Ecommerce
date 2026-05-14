from django.db import migrations, models
import django.db.models.deletion


class Migration(migrations.Migration):
    dependencies = [
        ("core", "0008_faqentry"),
    ]

    operations = [
        migrations.AddField(
            model_name="cart",
            name="is_free_gift",
            field=models.BooleanField(default=False),
        ),
        migrations.AddField(
            model_name="cart",
            name="parent_product",
            field=models.ForeignKey(
                blank=True,
                null=True,
                on_delete=django.db.models.deletion.CASCADE,
                related_name="free_gift_cart_lines",
                to="core.product",
            ),
        ),
    ]
