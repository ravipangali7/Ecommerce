# Firebase FCM registration on User.fcm_token (firebase.md §1.1).

from django.db import migrations, models


def copy_latest_webpush_to_user_fcm_token(apps, schema_editor):
    User = apps.get_model("core", "User")
    WebPushToken = apps.get_model("core", "WebPushToken")

    distinct_user_ids = WebPushToken.objects.values_list("user_id", flat=True).distinct()

    for user_id in distinct_user_ids:
        latest = (
            WebPushToken.objects.filter(user_id=user_id, is_active=True)
            .order_by("-last_seen_at", "-id")
            .values_list("token", flat=True)
            .first()
        )
        if latest:
            User.objects.filter(pk=user_id).update(fcm_token=latest)


def noop_reverse(apps, schema_editor):
    pass


class Migration(migrations.Migration):

    dependencies = [
        ("core", "0025_webpushtoken_pushnotificationcampaign"),
    ]

    operations = [
        migrations.AddField(
            model_name="user",
            name="fcm_token",
            field=models.TextField(blank=True, default=""),
        ),
        migrations.RunPython(copy_latest_webpush_to_user_fcm_token, noop_reverse),
    ]
