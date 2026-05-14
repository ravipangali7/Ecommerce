from django.db.models.signals import post_save
from django.dispatch import receiver

from core.models import CustomerProfile, PaymentMethod, User


@receiver(post_save, sender=User)
def create_customer_profile(sender, instance, created, **kwargs):
    if created:
        CustomerProfile.objects.get_or_create(user=instance)


@receiver(post_save, sender=PaymentMethod)
def ensure_single_default_payment_method(sender, instance, **kwargs):
    if not instance.is_default:
        return
    PaymentMethod.objects.filter(user=instance.user, is_default=True).exclude(pk=instance.pk).update(
        is_default=False
    )

