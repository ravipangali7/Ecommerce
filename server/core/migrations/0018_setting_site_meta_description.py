from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("core", "0017_setting_map_url"),
    ]

    operations = [
        migrations.AddField(
            model_name="setting",
            name="site_meta_description",
            field=models.TextField(
                blank=True,
                default="",
                help_text="Default meta description for the storefront (home page and SEO fallback).",
            ),
        ),
    ]
