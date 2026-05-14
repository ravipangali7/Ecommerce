from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("core", "0014_product_emi_downpayment_percentage"),
    ]

    operations = [
        migrations.AlterField(
            model_name="user",
            name="remember_token",
            field=models.TextField(blank=True),
        ),
    ]
