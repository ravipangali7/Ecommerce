from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("core", "0018_setting_site_meta_description"),
    ]

    operations = [
        migrations.AddField(
            model_name="setting",
            name="scrolling_text_bg_color",
            field=models.CharField(blank=True, default="", max_length=20),
        ),
    ]
