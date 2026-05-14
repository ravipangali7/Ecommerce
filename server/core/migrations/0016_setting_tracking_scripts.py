from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("core", "0015_alter_user_remember_token"),
    ]

    operations = [
        migrations.AddField(
            model_name="setting",
            name="facebook_pixel_script",
            field=models.TextField(blank=True, default=""),
        ),
        migrations.AddField(
            model_name="setting",
            name="google_analytics_script",
            field=models.TextField(blank=True, default=""),
        ),
        migrations.AddField(
            model_name="setting",
            name="microsoft_clarity_script",
            field=models.TextField(blank=True, default=""),
        ),
    ]
