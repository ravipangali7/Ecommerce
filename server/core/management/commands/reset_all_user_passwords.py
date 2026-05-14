from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand


class Command(BaseCommand):
    help = (
        "Set every user's password to a single value (hashed via Django's default hasher). "
        "Intended for local/dev only."
    )

    def add_arguments(self, parser):
        parser.add_argument(
            "--password",
            default="12345678",
            help="Plain password to hash and assign to all users (default: 12345678).",
        )
        parser.add_argument(
            "--yes",
            action="store_true",
            help="Skip the confirmation prompt (use only in scripts).",
        )

    def handle(self, *args, **options):
        User = get_user_model()
        raw_password = options["password"]
        if not raw_password:
            self.stderr.write(self.style.ERROR("--password must be non-empty."))
            return

        qs = User.objects.all()
        total = qs.count()
        if total == 0:
            self.stdout.write(self.style.WARNING("No users to update."))
            return

        if not options["yes"]:
            self.stdout.write(
                self.style.WARNING(
                    f"This will set the password for ALL {total} user(s) to the given value (stored hashed)."
                )
            )
            confirm = input('Type "yes" to continue: ').strip().lower()
            if confirm != "yes":
                self.stdout.write(self.style.ERROR("Aborted."))
                return

        updated = 0
        for user in qs.iterator():
            user.set_password(raw_password)
            user.save(update_fields=["password"])
            updated += 1

        self.stdout.write(self.style.SUCCESS(f"Updated passwords for {updated} user(s)."))
