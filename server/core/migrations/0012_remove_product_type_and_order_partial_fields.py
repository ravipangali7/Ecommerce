from django.db import migrations
from django.utils import timezone


def reject_pending_order_partials(apps, schema_editor):
    PartialPayment = apps.get_model("core", "PartialPayment")
    qs = PartialPayment.objects.filter(order_id__isnull=False, payment_status="pending")
    now = timezone.now()
    for pp in qs.iterator():
        pp.payment_status = "rejected"
        pp.rejection_reason = "Order installments removed; pending payment closed by migration."
        pp.rejected_at = now
        pp.processed_at = now
        pp.save(
            update_fields=[
                "payment_status",
                "rejection_reason",
                "rejected_at",
                "processed_at",
                "updated_at",
            ]
        )


def noop_reverse(apps, schema_editor):
    pass


class Migration(migrations.Migration):

    dependencies = [
        ("core", "0011_setting_email_fields"),
    ]

    operations = [
        migrations.RunPython(reject_pending_order_partials, noop_reverse),
        migrations.RemoveField(
            model_name="product",
            name="allow_partial_payment",
        ),
        migrations.RemoveField(
            model_name="product",
            name="downpayment",
        ),
        migrations.RemoveField(
            model_name="product",
            name="file",
        ),
        migrations.RemoveField(
            model_name="product",
            name="product_type",
        ),
        migrations.RemoveField(
            model_name="order",
            name="partial_payment_count",
        ),
        migrations.RemoveField(
            model_name="order",
            name="partial_payment_enabled",
        ),
    ]
