from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("core", "0022_setting_chatbot_script"),
    ]

    operations = [
        migrations.AddField(
            model_name="blogpost",
            name="featured_image_alt",
            field=models.CharField(blank=True, max_length=255),
        ),
    ]
