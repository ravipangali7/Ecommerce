from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("core", "0031_booking_models"),
    ]

    operations = [
        migrations.AddField(
            model_name="setting",
            name="storefront_theme",
            field=models.CharField(
                choices=[("general", "General (blue)"), ("cosmetic", "Cosmetic (pink)")],
                default="general",
                help_text="Storefront layout and default color palette (general or cosmetic).",
                max_length=20,
            ),
        ),
    ]
