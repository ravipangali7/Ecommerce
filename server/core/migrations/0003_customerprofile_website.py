# Generated manually for customer profile website field

from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("core", "0002_contactmessage_location_subscriber_and_more"),
    ]

    operations = [
        migrations.AddField(
            model_name="customerprofile",
            name="website",
            field=models.CharField(blank=True, max_length=500),
        ),
    ]
