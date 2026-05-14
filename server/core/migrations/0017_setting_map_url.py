# Generated manually for contact page map embed / link.

from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("core", "0016_setting_tracking_scripts"),
    ]

    operations = [
        migrations.AddField(
            model_name="setting",
            name="map_url",
            field=models.TextField(blank=True, default="", help_text="Google Maps embed URL, iframe HTML, or any map link shown on the contact page."),
        ),
    ]
