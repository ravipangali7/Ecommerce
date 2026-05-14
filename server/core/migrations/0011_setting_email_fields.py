from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("core", "0010_order_ncm_fields"),
    ]

    operations = [
        migrations.AddField(
            model_name="setting",
            name="email_username",
            field=models.CharField(blank=True, max_length=255),
        ),
        migrations.AddField(
            model_name="setting",
            name="email_password",
            field=models.CharField(blank=True, max_length=255),
        ),
        migrations.AddField(
            model_name="setting",
            name="email_from_email",
            field=models.CharField(blank=True, max_length=254),
        ),
        migrations.AddField(
            model_name="setting",
            name="email_from_name",
            field=models.CharField(blank=True, max_length=255),
        ),
    ]
