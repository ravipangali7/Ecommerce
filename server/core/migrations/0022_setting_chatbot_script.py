from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("core", "0021_productinquiry"),
    ]

    operations = [
        migrations.AddField(
            model_name="setting",
            name="chatbot_script",
            field=models.TextField(blank=True, default=""),
        ),
    ]
