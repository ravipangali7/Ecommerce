from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("core", "0027_alter_setting_map_url"),
    ]

    operations = [
        migrations.AddField(
            model_name="setting",
            name="color_json",
            field=models.JSONField(
                blank=True,
                default=dict,
                help_text="Storefront and admin theme overrides (camelCase keys, e.g. primary, textPrimary).",
            ),
        ),
    ]
