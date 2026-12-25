"""Django management command to idempotently initialize the isolated TeamFlow Demo Workspace."""
from django.core.management.base import BaseCommand

from apps.accounts.demo_service import ensure_demo_workspace, is_demo_account_enabled


class Command(BaseCommand):
    help = "Create or verify isolated TeamFlow demo accounts and sample workspace data in MySQL."

    def add_arguments(self, parser):
        parser.add_argument(
            "--force",
            action="store_true",
            help="Provision demo records even if DEMO_ACCOUNT_ENABLED is currently set to false.",
        )
        parser.add_argument(
            "--accounts-only",
            action="store_true",
            help="Create or verify demo organization and accounts without seeding sample records.",
        )

    def handle(self, *args, **options):
        if not options["force"] and not is_demo_account_enabled():
            self.stdout.write(
                self.style.WARNING(
                    "DEMO_ACCOUNT_ENABLED is explicitly disabled; skipping demo workspace initialization."
                )
            )
            return

        summary = ensure_demo_workspace(seed_sample_data=not options["accounts_only"])
        self.stdout.write(
            self.style.SUCCESS(
                "Demo workspace verified: "
                f"org_created={summary['organization_created']}, "
                f"users_created={summary['users_created']}, "
                f"memberships_created={summary['memberships_created']}, "
                f"teams_created={summary['teams_created']}, "
                f"projects_created={summary['projects_created']}, "
                f"tasks_created={summary['tasks_created']}, "
                f"conversations_created={summary['conversations_created']}, "
                f"messages_created={summary['messages_created']}, "
                f"events_created={summary['events_created']}"
            )
        )
