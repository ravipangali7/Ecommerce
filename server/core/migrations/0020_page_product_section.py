from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("core", "0019_setting_scrolling_text_bg_color"),
    ]

    operations = [
        migrations.AddField(
            model_name="page",
            name="is_product_section",
            field=models.BooleanField(default=False),
        ),
        migrations.AddField(
            model_name="page",
            name="products",
            field=models.ManyToManyField(blank=True, related_name="pages", to="core.product"),
        ),
    ]
