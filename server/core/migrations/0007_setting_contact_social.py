from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("core", "0006_order_delivered_inventory_deducted"),
    ]

    operations = [
        migrations.AddField(
            model_name="setting",
            name="contact_email",
            field=models.CharField(blank=True, default="", max_length=254),
            preserve_default=False,
        ),
        migrations.AddField(
            model_name="setting",
            name="contact_address",
            field=models.TextField(blank=True, default=""),
            preserve_default=False,
        ),
        migrations.AddField(
            model_name="setting",
            name="facebook_url",
            field=models.URLField(blank=True, max_length=500, default=""),
            preserve_default=False,
        ),
        migrations.AddField(
            model_name="setting",
            name="instagram_url",
            field=models.URLField(blank=True, max_length=500, default=""),
            preserve_default=False,
        ),
        migrations.AddField(
            model_name="setting",
            name="youtube_url",
            field=models.URLField(blank=True, max_length=500, default=""),
            preserve_default=False,
        ),
        migrations.AddField(
            model_name="setting",
            name="tiktok_url",
            field=models.URLField(blank=True, max_length=500, default=""),
            preserve_default=False,
        ),
    ]
