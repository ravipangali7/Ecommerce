from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand


class Command(BaseCommand):
    help = "Seed core admin/customer users for local development."

    def handle(self, *args, **options):
        User = get_user_model()

        users_to_seed = [
            {
                "email": "admin@Ecommerce.local",
                "username": "admin",
                "first_name": "Ecommerce",
                "last_name": "Admin",
                "role": User.RoleChoices.ADMIN,
                "is_staff": True,
                "is_superuser": True,
                "phone": "9800000000",
            },
            {
                "email": "customer1@Ecommerce.local",
                "username": "customer1",
                "first_name": "Demo",
                "last_name": "Customer",
                "role": User.RoleChoices.CUSTOMER,
                "is_staff": False,
                "is_superuser": False,
                "phone": "9811111111",
            },
            {
                "email": "customer2@Ecommerce.local",
                "username": "customer2",
                "first_name": "Sample",
                "last_name": "Buyer",
                "role": User.RoleChoices.CUSTOMER,
                "is_staff": False,
                "is_superuser": False,
                "phone": "9822222222",
            },
        ]

        created_count = 0
        for payload in users_to_seed:
            email = payload["email"]
            user, created = User.objects.get_or_create(email=email, defaults=payload)
            if created:
                user.set_password("Admin@12345" if payload["role"] == User.RoleChoices.ADMIN else "Customer@12345")
                user.save()
                created_count += 1

        self.stdout.write(self.style.SUCCESS(f"User seeding done. Created: {created_count}, total preset users: {len(users_to_seed)}"))
