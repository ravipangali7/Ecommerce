from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand


class Command(BaseCommand):
    help = "Create or update the default ecommerce superuser."

    def add_arguments(self, parser):
        parser.add_argument("--email", default="admin@atoz.local")
        parser.add_argument("--password", default="Admin@12345")
        parser.add_argument("--name", default="ATOZ Admin")
        parser.add_argument("--phone", default="9800000000")

    def handle(self, *args, **options):
        User = get_user_model()
        email = options["email"].strip().lower()
        password = options["password"]

        user, created = User.objects.get_or_create(
            email=email,
            defaults={
                "username": email.split("@")[0],
                "first_name": options["name"],
                "phone": options["phone"],
                "role": User.RoleChoices.ADMIN,
                "is_active": True,
                "is_staff": True,
                "is_superuser": True,
            },
        )

        if created:
            user.set_password(password)
            user.save()
            self.stdout.write(self.style.SUCCESS(f"Superuser created: {email}"))
            return

        changed = False
        if not user.is_superuser:
            user.is_superuser = True
            changed = True
        if not user.is_staff:
            user.is_staff = True
            changed = True
        if user.role != User.RoleChoices.ADMIN:
            user.role = User.RoleChoices.ADMIN
            changed = True
        if password:
            user.set_password(password)
            changed = True
        if changed:
            user.save()
            self.stdout.write(self.style.WARNING(f"Existing user updated to superuser: {email}"))
        else:
            self.stdout.write(self.style.SUCCESS(f"Superuser already valid: {email}"))
