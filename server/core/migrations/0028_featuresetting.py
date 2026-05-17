from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("core", "0027_alter_setting_map_url"),
    ]

    operations = [
        migrations.CreateModel(
            name="FeatureSetting",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                (
                    "model_name",
                    models.CharField(
                        help_text="Lowercase module key, e.g. product, flashdeal, blogpost.",
                        max_length=64,
                        unique=True,
                    ),
                ),
                (
                    "label",
                    models.CharField(
                        blank=True,
                        help_text="Custom label in admin sidebar and storefront. Leave blank for the default UI label.",
                        max_length=120,
                    ),
                ),
                ("is_active", models.BooleanField(default=True)),
                (
                    "in_navbar",
                    models.BooleanField(
                        default=False,
                        help_text="When active, show this module in the storefront header/mobile nav.",
                    ),
                ),
            ],
            options={
                "verbose_name": "Feature setting",
                "verbose_name_plural": "Feature settings",
                "ordering": ("model_name",),
            },
        ),
    ]
