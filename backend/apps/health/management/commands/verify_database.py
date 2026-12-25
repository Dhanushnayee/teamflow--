"""Management command to verify MySQL / TiDB Cloud Starter connectivity and compatibility.

Safe to run in production: NEVER prints credentials, and performs the CRUD/transaction
smoke test strictly inside a rolled-back transaction so no stray records persist.
"""
from __future__ import annotations

import uuid

from django.apps import apps
from django.core.management.base import BaseCommand, CommandError
from django.db import connection, transaction
from django.db.migrations.executor import MigrationExecutor


class _RollbackProbe(Exception):
    """Sentinel exception used to roll back the CRUD verification transaction."""


class Command(BaseCommand):
    help = (
        "Verify MySQL / TiDB Cloud Starter connection, TLS status, migrations, "
        "model tables, and transactional CRUD behavior."
    )

    def add_arguments(self, parser):
        parser.add_argument(
            "--skip-crud",
            action="store_true",
            help="Skip the rolled-back CRUD and transaction probe.",
        )

    def handle(self, *args, **options):
        db_cfg = connection.settings_dict
        host = db_cfg.get("HOST") or "localhost"
        port = db_cfg.get("PORT") or "3306"
        name = db_cfg.get("NAME") or ""
        ssl_configured = bool(db_cfg.get("OPTIONS", {}).get("ssl"))

        self.stdout.write(
            f"Target database: engine={db_cfg.get('ENGINE')} host={host} port={port} "
            f"db={name} tls_option={'enabled' if ssl_configured else 'disabled'}"
        )

        # 1. Connectivity, version & TLS status
        try:
            with connection.cursor() as cursor:
                cursor.execute("SELECT 1")
                cursor.fetchone()
                cursor.execute("SELECT VERSION()")
                version_row = cursor.fetchone()
                server_version = version_row[0] if version_row else "unknown"
                cursor.execute("SHOW STATUS LIKE 'Ssl_cipher'")
                cipher_row = cursor.fetchone()
                ssl_cipher = cipher_row[1] if cipher_row and len(cipher_row) > 1 else ""
                cursor.execute("SHOW STATUS LIKE 'Ssl_version'")
                tls_row = cursor.fetchone()
                ssl_version = tls_row[1] if tls_row and len(tls_row) > 1 else ""
        except Exception as exc:
            raise CommandError(f"Database connectivity check failed: {exc}") from exc

        self.stdout.write(self.style.SUCCESS(f"Connected successfully: version={server_version}"))
        self.stdout.write(
            f"Active TLS session: cipher={ssl_cipher or 'none'} version={ssl_version or 'none'}"
        )
        if host.lower().endswith(".tidbcloud.com") and not ssl_cipher:
            raise CommandError(
                "Connected to TiDB Cloud host without an active TLS cipher."
            )

        # 2. Migration plan check
        executor = MigrationExecutor(connection)
        targets = executor.loader.graph.leaf_nodes()
        unapplied = executor.migration_plan(targets)
        if unapplied:
            names = ", ".join(f"{m.app_label}.{m.name}" for m, _ in unapplied)
            raise CommandError(
                f"Unapplied migrations detected ({len(unapplied)}): {names}. "
                "Run `python manage.py migrate --noinput` first."
            )
        self.stdout.write(self.style.SUCCESS("All migrations are applied."))

        # 3. Verify all concrete Django model tables exist
        existing_tables = set(connection.introspection.table_names())
        missing_tables = []
        model_count = 0
        for model in apps.get_models():
            if model._meta.proxy or not model._meta.managed:
                continue
            model_count += 1
            if model._meta.db_table not in existing_tables:
                missing_tables.append(f"{model._meta.label} ({model._meta.db_table})")

        if missing_tables:
            raise CommandError(
                f"Missing database tables ({len(missing_tables)}): "
                + ", ".join(missing_tables)
            )
        self.stdout.write(
            self.style.SUCCESS(f"Verified all {model_count} model tables exist.")
        )

        # 4. Rolled-back CRUD & transaction verification
        if not options["skip_crud"]:
            from apps.organizations.models import Organization

            probe_slug = f"__tidb_probe_{uuid.uuid4().hex[:12]}"
            try:
                with transaction.atomic():
                    org = Organization.objects.create(
                        name="TiDB Verification Probe",
                        slug=probe_slug,
                        description="Temporary row rolled back immediately.",
                    )
                    fetched = Organization.objects.get(pk=org.pk)
                    if fetched.slug != probe_slug:
                        raise CommandError("CRUD read-back mismatch.")
                    fetched.name = "TiDB Verification Probe Updated"
                    fetched.save(update_fields=["name"])
                    fetched.refresh_from_db()
                    if fetched.name != "TiDB Verification Probe Updated":
                        raise CommandError("CRUD update mismatch.")
                    fetched.delete()
                    if Organization.objects.filter(slug=probe_slug).exists():
                        raise CommandError("CRUD delete failed.")
                    raise _RollbackProbe()
            except _RollbackProbe:
                pass

            if Organization.objects.filter(slug=probe_slug).exists():
                raise CommandError("Transaction rollback failed: probe row still exists.")
            self.stdout.write(
                self.style.SUCCESS("CRUD + transaction rollback probe passed.")
            )

        self.stdout.write(self.style.SUCCESS("Database verification complete."))
