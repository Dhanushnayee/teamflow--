"""Safe, idempotent migration ensuring teamflow_organization_memberships.employee_code exists.

Compatible with TiDB Cloud Starter (MySQL-compatible), MySQL, and SQLite.
- On a fresh database where 0001_initial created employee_code + employee_id (FK): safe no-op.
- On a legacy database where employee_id is a string/varchar code column: renames to employee_code,
  preserving all existing employee-code values.
- On a legacy database where employee_id is already the integer FK column and employee_code is
  missing: adds employee_code, backfills unique EMP-<id> codes for blank rows, and leaves the FK
  column and all records completely untouched.
"""
from django.db import migrations


TABLE_NAME = "teamflow_organization_memberships"
STRING_TYPE_KEYWORDS = ("char", "varchar", "text")


def _column_info_map(connection):
    with connection.cursor() as cursor:
        existing_tables = connection.introspection.table_names(cursor)
        if TABLE_NAME not in existing_tables:
            return None
        description = connection.introspection.get_table_description(cursor, TABLE_NAME)
        return {col.name: col for col in description}


def _is_string_column(connection, col_desc):
    with connection.cursor() as cursor:
        vendor = connection.vendor
        if vendor == "mysql":
            cursor.execute(
                "SELECT DATA_TYPE FROM information_schema.columns "
                "WHERE table_schema = DATABASE() AND table_name = %s AND column_name = %s",
                [TABLE_NAME, col_desc.name],
            )
            row = cursor.fetchone()
            if row and row[0]:
                return any(kw in str(row[0]).lower() for kw in STRING_TYPE_KEYWORDS)
        elif vendor == "sqlite":
            cursor.execute(f'PRAGMA table_info("{TABLE_NAME}")')
            for _cid, name, col_type, _notnull, _dflt, _pk in cursor.fetchall():
                if name == col_desc.name:
                    return any(kw in str(col_type).lower() for kw in STRING_TYPE_KEYWORDS)
    return False


def ensure_employee_code_column(apps, schema_editor):
    connection = schema_editor.connection
    cols = _column_info_map(connection)
    if cols is None or "employee_code" in cols:
        return

    vendor = connection.vendor
    is_string_emp_id = "employee_id" in cols and _is_string_column(connection, cols["employee_id"])
    with connection.cursor() as cursor:
        if is_string_emp_id:
            # Legacy schema where employee_id stored the string employee code.
            if vendor == "mysql":
                cursor.execute(
                    f"ALTER TABLE `{TABLE_NAME}` "
                    "RENAME COLUMN `employee_id` TO `employee_code`"
                )
            else:
                cursor.execute(
                    f'ALTER TABLE "{TABLE_NAME}" '
                    'RENAME COLUMN "employee_id" TO "employee_code"'
                )
            return

        # Legacy schema where employee_id is the FK column and employee_code is missing.
        if vendor == "mysql":
            cursor.execute(
                f"ALTER TABLE `{TABLE_NAME}` "
                "ADD COLUMN `employee_code` varchar(40) NOT NULL DEFAULT ''"
            )
            cursor.execute(
                f"UPDATE `{TABLE_NAME}` "
                "SET `employee_code` = CONCAT('EMP-', `id`) "
                "WHERE `employee_code` = ''"
            )
        else:
            cursor.execute(
                f'ALTER TABLE "{TABLE_NAME}" '
                "ADD COLUMN \"employee_code\" varchar(40) NOT NULL DEFAULT ''"
            )
            cursor.execute(
                f'UPDATE "{TABLE_NAME}" '
                "SET \"employee_code\" = 'EMP-' || \"id\" "
                "WHERE \"employee_code\" = ''"
            )


class Migration(migrations.Migration):
    # MySQL / TiDB implicitly commit DDL (ALTER TABLE), so run outside a transaction wrapper.
    atomic = False

    dependencies = [
        ("organizations", "0001_initial"),
    ]

    operations = [
        migrations.SeparateDatabaseAndState(
            state_operations=[],
            database_operations=[
                migrations.RunPython(
                    ensure_employee_code_column,
                    reverse_code=migrations.RunPython.noop,
                ),
            ],
        ),
    ]
