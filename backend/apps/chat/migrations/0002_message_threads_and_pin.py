"""Safe, idempotent migration adding thread/pin columns to teamflow_chat_messages.

Compatible with TiDB Cloud Starter (MySQL-compatible), MySQL, and SQLite.
- Runs with atomic = False because MySQL / TiDB implicitly commit DDL.
- Adds only columns (is_pinned, topic, parent_message_id) — NO indexes or FK constraints here.
  Indexes and the self-referential FK are applied in 0003_message_threads_indexes_and_fk so
  parent_message_id is guaranteed to exist and be committed in TiDB's schema before any index
  or foreign key references it (preventing Error 1072).
- Safely skips any column that already exists from a previous partially applied DDL run.
- Preserves all existing Message records with defaults: is_pinned=False, topic='', parent_message_id=NULL.
"""
import re

import django.db.models.deletion
from django.db import migrations, models

TABLE_NAME = "teamflow_chat_messages"
SAFE_INT_TYPE_RE = re.compile(
    r"^(?:tiny|small|medium|big)?int(?:\(\d+\))?(?:\s+unsigned)?$",
    re.IGNORECASE,
)


def _table_exists(cursor, connection):
    return TABLE_NAME in connection.introspection.table_names(cursor)


def _get_columns(cursor, connection):
    vendor = connection.vendor
    if vendor == "mysql":
        cursor.execute(
            "SELECT COLUMN_NAME, COLUMN_TYPE FROM information_schema.columns "
            "WHERE table_schema = DATABASE() AND table_name = %s",
            [TABLE_NAME],
        )
        return {str(name): str(col_type or "") for name, col_type in cursor.fetchall()}
    if vendor == "sqlite":
        cursor.execute(f'PRAGMA table_info("{TABLE_NAME}")')
        return {str(row[1]): str(row[2] or "") for row in cursor.fetchall()}
    description = connection.introspection.get_table_description(cursor, TABLE_NAME)
    return {col.name: "" for col in description}


def _resolve_parent_fk_sql_type(cols, vendor):
    id_type = (cols.get("id") or "").strip()
    if vendor == "mysql":
        if SAFE_INT_TYPE_RE.fullmatch(id_type):
            return id_type
        return "bigint"
    return "bigint"


def ensure_message_thread_columns(apps, schema_editor):
    connection = schema_editor.connection
    vendor = connection.vendor
    with connection.cursor() as cursor:
        if not _table_exists(cursor, connection):
            return
        cols = _get_columns(cursor, connection)

        if "is_pinned" not in cols:
            if vendor == "mysql":
                cursor.execute(
                    f"ALTER TABLE `{TABLE_NAME}` "
                    "ADD COLUMN `is_pinned` tinyint(1) NOT NULL DEFAULT 0"
                )
            else:
                cursor.execute(
                    f'ALTER TABLE "{TABLE_NAME}" '
                    'ADD COLUMN "is_pinned" bool NOT NULL DEFAULT 0'
                )

        if "topic" not in cols:
            if vendor == "mysql":
                cursor.execute(
                    f"ALTER TABLE `{TABLE_NAME}` "
                    "ADD COLUMN `topic` varchar(80) NOT NULL DEFAULT ''"
                )
            else:
                cursor.execute(
                    f'ALTER TABLE "{TABLE_NAME}" '
                    "ADD COLUMN \"topic\" varchar(80) NOT NULL DEFAULT ''"
                )

        if "parent_message_id" not in cols:
            fk_type = _resolve_parent_fk_sql_type(cols, vendor)
            if vendor == "mysql":
                cursor.execute(
                    f"ALTER TABLE `{TABLE_NAME}` "
                    f"ADD COLUMN `parent_message_id` {fk_type} NULL"
                )
            else:
                cursor.execute(
                    f'ALTER TABLE "{TABLE_NAME}" '
                    f'ADD COLUMN "parent_message_id" {fk_type} NULL'
                )

        # Confirm the columns are visible in the database schema before recording 0002 applied.
        verified_cols = _get_columns(cursor, connection)
        missing = [
            col for col in ("is_pinned", "topic", "parent_message_id") if col not in verified_cols
        ]
        if missing:
            raise RuntimeError(
                f"Expected column(s) {missing} missing on {TABLE_NAME} after ALTER TABLE."
            )


class Migration(migrations.Migration):
    # MySQL / TiDB implicitly commit DDL (ALTER TABLE), so run outside a transaction wrapper.
    atomic = False

    dependencies = [
        ("chat", "0001_initial"),
    ]

    operations = [
        migrations.SeparateDatabaseAndState(
            state_operations=[
                migrations.AddField(
                    model_name="message",
                    name="is_pinned",
                    field=models.BooleanField(default=False),
                ),
                migrations.AddField(
                    model_name="message",
                    name="topic",
                    field=models.CharField(blank=True, default="", max_length=80),
                ),
                migrations.AddField(
                    model_name="message",
                    name="parent_message",
                    field=models.ForeignKey(
                        blank=True,
                        db_constraint=False,
                        db_index=False,
                        null=True,
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="replies",
                        to="chat.message",
                    ),
                ),
            ],
            database_operations=[
                migrations.RunPython(
                    ensure_message_thread_columns,
                    reverse_code=migrations.RunPython.noop,
                ),
            ],
        ),
    ]
