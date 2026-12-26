"""Safe, idempotent migration adding indexes and self-referential FK on teamflow_chat_messages.

Runs strictly AFTER 0002_message_threads_and_pin so is_pinned, topic, and parent_message_id
are guaranteed to exist and be committed in TiDB Cloud Starter's schema before any index or
foreign key references them.
- Compatible with TiDB Cloud Starter (MySQL-compatible), MySQL, and SQLite.
- Checks existing indexes by leading column name (SEQ_IN_INDEX = 1) to avoid duplicate indexes.
- Creates the parent_message_id index BEFORE adding the self-referential FK constraint.
- Skips FK creation if a matching self-referential constraint already exists.
- Refuses to proceed if orphaned non-NULL parent_message_id rows exist (never deletes data).
- Synchronizes Django migration state with backend/apps/chat/models.py exactly.
"""
import django.db.models.deletion
from django.db import migrations, models

TABLE_NAME = "teamflow_chat_messages"
INDEX_SPECS = (
    ("is_pinned", "tf_chat_msg_is_pinned_idx"),
    ("topic", "tf_chat_msg_topic_idx"),
    ("parent_message_id", "tf_chat_msg_parent_msg_idx"),
)
FK_NAME = "tf_chat_msg_parent_msg_fk"


def _table_exists(cursor, connection):
    return TABLE_NAME in connection.introspection.table_names(cursor)


def _get_column_names(cursor, connection):
    vendor = connection.vendor
    if vendor == "mysql":
        cursor.execute(
            "SELECT COLUMN_NAME FROM information_schema.columns "
            "WHERE table_schema = DATABASE() AND table_name = %s",
            [TABLE_NAME],
        )
        return {str(row[0]) for row in cursor.fetchall()}
    if vendor == "sqlite":
        cursor.execute(f'PRAGMA table_info("{TABLE_NAME}")')
        return {str(row[1]) for row in cursor.fetchall()}
    description = connection.introspection.get_table_description(cursor, TABLE_NAME)
    return {col.name for col in description}


def _get_leading_indexed_columns(cursor, connection):
    vendor = connection.vendor
    indexed = set()
    if vendor == "mysql":
        cursor.execute(
            "SELECT COLUMN_NAME FROM information_schema.statistics "
            "WHERE table_schema = DATABASE() AND table_name = %s AND seq_in_index = 1",
            [TABLE_NAME],
        )
        for (col_name,) in cursor.fetchall():
            indexed.add(str(col_name))
        return indexed
    if vendor == "sqlite":
        cursor.execute(f'PRAGMA index_list("{TABLE_NAME}")')
        idx_names = [str(row[1]) for row in cursor.fetchall()]
        for idx_name in idx_names:
            escaped = idx_name.replace('"', '""')
            cursor.execute(f'PRAGMA index_info("{escaped}")')
            cols = cursor.fetchall()
            if cols:
                first = sorted(cols, key=lambda r: r[0])[0]
                if first[2]:
                    indexed.add(str(first[2]))
        return indexed
    return indexed


def _has_self_fk(cursor, connection):
    if connection.vendor != "mysql":
        return False
    cursor.execute(
        "SELECT CONSTRAINT_NAME FROM information_schema.KEY_COLUMN_USAGE "
        "WHERE table_schema = DATABASE() "
        "AND table_name = %s "
        "AND column_name = %s "
        "AND referenced_table_name = %s "
        "AND referenced_column_name = %s",
        [TABLE_NAME, "parent_message_id", TABLE_NAME, "id"],
    )
    return cursor.fetchone() is not None


def _count_orphaned_parent_ids(cursor):
    cursor.execute(
        f"SELECT COUNT(*) FROM `{TABLE_NAME}` AS m "
        f"LEFT JOIN `{TABLE_NAME}` AS p ON m.`parent_message_id` = p.`id` "
        "WHERE m.`parent_message_id` IS NOT NULL AND p.`id` IS NULL"
    )
    row = cursor.fetchone()
    return int(row[0]) if row and row[0] is not None else 0


def ensure_message_thread_indexes_and_fk(apps, schema_editor):
    connection = schema_editor.connection
    vendor = connection.vendor
    with connection.cursor() as cursor:
        if not _table_exists(cursor, connection):
            return

        cols = _get_column_names(cursor, connection)
        missing = [col for col, _idx in INDEX_SPECS if col not in cols]
        if missing:
            raise RuntimeError(
                f"Cannot create indexes/FK on {TABLE_NAME}: missing column(s) {missing}. "
                "Inspect table schema with SHOW COLUMNS FROM teamflow_chat_messages."
            )

        leading_indexed = _get_leading_indexed_columns(cursor, connection)
        for col_name, idx_name in INDEX_SPECS:
            if col_name in leading_indexed:
                continue
            if vendor == "mysql":
                cursor.execute(
                    f"CREATE INDEX `{idx_name}` ON `{TABLE_NAME}` (`{col_name}`)"
                )
            else:
                cursor.execute(
                    f'CREATE INDEX IF NOT EXISTS "{idx_name}" ON "{TABLE_NAME}" ("{col_name}")'
                )

        if vendor != "mysql":
            # SQLite cannot ALTER TABLE to add a FK constraint without rebuilding the table.
            return

        if _has_self_fk(cursor, connection):
            return

        orphans = _count_orphaned_parent_ids(cursor)
        if orphans > 0:
            raise RuntimeError(
                f"Cannot add self-referential FK on {TABLE_NAME}.parent_message_id: "
                f"found {orphans} orphaned non-NULL reference(s). No records were modified."
            )

        cursor.execute(
            f"ALTER TABLE `{TABLE_NAME}` "
            f"ADD CONSTRAINT `{FK_NAME}` "
            "FOREIGN KEY (`parent_message_id`) "
            f"REFERENCES `{TABLE_NAME}` (`id`)"
        )


class Migration(migrations.Migration):
    # MySQL / TiDB implicitly commit DDL (CREATE INDEX / ALTER TABLE), so run outside a transaction.
    atomic = False

    dependencies = [
        ("chat", "0002_message_threads_and_pin"),
    ]

    operations = [
        migrations.SeparateDatabaseAndState(
            state_operations=[
                migrations.AlterField(
                    model_name="message",
                    name="is_pinned",
                    field=models.BooleanField(db_index=True, default=False),
                ),
                migrations.AlterField(
                    model_name="message",
                    name="topic",
                    field=models.CharField(blank=True, db_index=True, default="", max_length=80),
                ),
                migrations.AlterField(
                    model_name="message",
                    name="parent_message",
                    field=models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="replies",
                        to="chat.message",
                    ),
                ),
            ],
            database_operations=[
                migrations.RunPython(
                    ensure_message_thread_indexes_and_fk,
                    reverse_code=migrations.RunPython.noop,
                ),
            ],
        ),
    ]
