"""Unit tests for pure-stdlib TEAMFLOW_FREE_TIER runtime mode and render.free.yaml."""
from pathlib import Path
import unittest

from runtime_mode import (
    is_celery_beat_enabled,
    is_free_tier_enabled,
    resolve_runtime_execution_config,
)

REPO_ROOT = Path(__file__).resolve().parent.parent.parent


class RuntimeModeTests(unittest.TestCase):
    def test_default_paid_mode_preserves_async_celery_beat_and_gmail_fallback(self):
        self.assertFalse(is_free_tier_enabled({}))
        cfg = resolve_runtime_execution_config({})
        self.assertFalse(cfg["free_tier"])
        self.assertFalse(cfg["celery_task_always_eager"])
        self.assertFalse(cfg["celery_task_eager_propagates"])
        self.assertTrue(cfg["celery_beat_enabled"])
        self.assertEqual(cfg["email_provider"], "resend")
        self.assertEqual(cfg["email_fallback_provider"], "gmail")
        self.assertFalse(cfg["storage_is_ephemeral"])
        self.assertTrue(cfg["allow_ephemeral_uploads"])

    def test_free_tier_enables_eager_disables_beat_and_gmail_fallback(self):
        env = {
            "TEAMFLOW_FREE_TIER": "true",
            "EMAIL_FALLBACK_PROVIDER": "gmail",  # Must still be disabled in free mode
            "CELERY_BEAT_ENABLED": "true",       # Must still be disabled in free mode
        }
        self.assertTrue(is_free_tier_enabled(env))
        cfg = resolve_runtime_execution_config(env)
        self.assertTrue(cfg["free_tier"])
        self.assertTrue(cfg["celery_task_always_eager"])
        self.assertFalse(cfg["celery_task_eager_propagates"])
        self.assertFalse(cfg["celery_beat_enabled"])
        self.assertEqual(cfg["email_provider"], "resend")
        self.assertEqual(cfg["email_fallback_provider"], "")
        self.assertTrue(cfg["storage_is_ephemeral"])
        self.assertFalse(cfg["allow_ephemeral_uploads"])

    def test_free_tier_with_external_object_storage_allows_persistent_uploads(self):
        cfg = resolve_runtime_execution_config(
            {"TEAMFLOW_FREE_TIER": "true", "S3_BUCKET_NAME": "teamflow-uploads"}
        )
        self.assertTrue(cfg["external_storage_configured"])
        self.assertFalse(cfg["storage_is_ephemeral"])
        self.assertTrue(cfg["allow_ephemeral_uploads"])

    def test_free_tier_explicit_ephemeral_opt_in(self):
        cfg = resolve_runtime_execution_config(
            {"TEAMFLOW_FREE_TIER": "true", "ALLOW_EPHEMERAL_UPLOADS": "true"}
        )
        self.assertTrue(cfg["storage_is_ephemeral"])
        self.assertTrue(cfg["allow_ephemeral_uploads"])

    def test_is_celery_beat_enabled_respects_settings_and_env(self):
        class FakeSettings:
            CELERY_BEAT_ENABLED = False

        self.assertFalse(is_celery_beat_enabled(FakeSettings(), {}))
        self.assertFalse(is_celery_beat_enabled(None, {"TEAMFLOW_FREE_TIER": "true"}))
        self.assertTrue(is_celery_beat_enabled(None, {"TEAMFLOW_FREE_TIER": "false"}))

    def test_explicit_eager_mode_outside_free_tier(self):
        cfg = resolve_runtime_execution_config(
            {"CELERY_TASK_ALWAYS_EAGER": "true", "EMAIL_FALLBACK_PROVIDER": "none"}
        )
        self.assertFalse(cfg["free_tier"])
        self.assertTrue(cfg["celery_task_always_eager"])
        self.assertFalse(cfg["celery_task_eager_propagates"])
        self.assertEqual(cfg["email_fallback_provider"], "")

    def test_render_free_yaml_matches_zero_cost_architecture(self):
        text = (REPO_ROOT / "render.free.yaml").read_text(encoding="utf-8")
        self.assertIn("name: teamflow", text)
        self.assertIn("type: web", text)
        self.assertIn("type: keyvalue", text)
        self.assertEqual(text.count("plan: free"), 2)
        self.assertIn("ipAllowList: []", text)
        self.assertIn("TEAMFLOW_FREE_TIER", text)
        self.assertIn('value: "true"', text)
        self.assertIn("CELERY_TASK_ALWAYS_EAGER", text)
        self.assertIn("CELERY_BEAT_ENABLED", text)
        self.assertIn("ALLOW_EPHEMERAL_UPLOADS", text)
        self.assertIn("DB_PORT", text)
        self.assertIn('value: "4000"', text)
        self.assertIn("VERIFY_IDENTITY", text)
        self.assertIn("/api/health/ready/", text)
        self.assertNotIn("teamflow-celery-worker", text)
        self.assertNotIn("teamflow-celery-beat", text)
        self.assertNotIn("disk:", text)
        self.assertNotIn("postgres", text.lower())
        self.assertNotIn("GMAIL_APP_PASSWORD", text)

    def test_paid_render_yaml_is_preserved(self):
        paid_text = (REPO_ROOT / "render.yaml").read_text(encoding="utf-8")
        self.assertIn("teamflow-celery-worker", paid_text)
        self.assertIn("teamflow-celery-beat", paid_text)
        self.assertIn("plan: starter", paid_text)

    def test_settings_modules_explicitly_import_private_base_symbols(self):
        import ast

        settings_dir = REPO_ROOT / "backend" / "config" / "settings"
        base_tree = ast.parse((settings_dir / "base.py").read_text(encoding="utf-8"))
        base_private = set()
        for node in base_tree.body:
            if isinstance(node, ast.FunctionDef) and node.name.startswith("_"):
                base_private.add(node.name)
            elif isinstance(node, ast.Assign):
                for target in node.targets:
                    if isinstance(target, ast.Name) and target.id.startswith("_"):
                        base_private.add(target.id)

        for name in ("production.py", "development.py", "testing.py", "staging.py"):
            tree = ast.parse((settings_dir / name).read_text(encoding="utf-8"))
            locally_defined = set()
            explicitly_imported = set()
            for node in ast.walk(tree):
                if isinstance(node, ast.ImportFrom):
                    for alias in node.names:
                        if alias.name != "*":
                            explicitly_imported.add(alias.asname or alias.name)
                elif isinstance(node, ast.Assign):
                    for target in node.targets:
                        if isinstance(target, ast.Name):
                            locally_defined.add(target.id)
                elif isinstance(node, ast.FunctionDef):
                    locally_defined.add(node.name)

            referenced_private_from_base = {
                node.id
                for node in ast.walk(tree)
                if isinstance(node, ast.Name)
                and isinstance(node.ctx, ast.Load)
                and node.id in base_private
                and node.id not in locally_defined
                and node.id not in explicitly_imported
            }
            self.assertEqual(
                referenced_private_from_base,
                set(),
                f"{name} uses private symbol(s) from base.py without explicit import: {referenced_private_from_base}",
            )

    def test_celery_module_avoids_premature_django_settings_import(self):
        celery_text = (REPO_ROOT / "backend" / "config" / "celery.py").read_text(encoding="utf-8")
        self.assertNotIn("from django.conf import settings", celery_text)
        self.assertIn("is_celery_beat_enabled(None, os.environ)", celery_text)

    def test_all_backend_internal_imports_resolve(self):
        import ast

        backend_root = REPO_ROOT / "backend"
        module_exports = {}
        trees = {}

        def to_module_name(path: Path) -> str:
            parts = list(path.relative_to(backend_root).parts)
            if parts[-1] == "__init__.py":
                parts = parts[:-1]
            else:
                parts[-1] = parts[-1][:-3]
            return ".".join(parts)

        for path in sorted(backend_root.rglob("*.py")):
            if "__pycache__" in path.parts:
                continue
            tree = ast.parse(path.read_text(encoding="utf-8"), str(path))
            mod = to_module_name(path)
            trees[mod] = (path, tree)
            exports = set()
            for node in tree.body:
                if isinstance(node, (ast.ClassDef, ast.FunctionDef, ast.AsyncFunctionDef)):
                    exports.add(node.name)
                elif isinstance(node, ast.Assign):
                    for target in node.targets:
                        if isinstance(target, ast.Name):
                            exports.add(target.id)
                elif isinstance(node, ast.AnnAssign) and isinstance(node.target, ast.Name):
                    exports.add(node.target.id)
                elif isinstance(node, ast.ImportFrom):
                    for alias in node.names:
                        exports.add("__STAR__" if alias.name == "*" else (alias.asname or alias.name))
                elif isinstance(node, ast.Import):
                    for alias in node.names:
                        exports.add(alias.asname or alias.name.split(".")[0])
            module_exports[mod] = exports

        def resolve_module(cur_mod: str, is_pkg: bool, level: int, module):
            if level == 0:
                return module
            parts = cur_mod.split(".") if is_pkg else cur_mod.split(".")[:-1]
            up = level - 1
            if up > len(parts):
                return None
            base = parts[: len(parts) - up] if up else parts
            return ".".join(base + module.split(".")) if module else ".".join(base)

        bad_imports = []
        for mod, (path, tree) in sorted(trees.items()):
            is_pkg = path.name == "__init__.py"
            for node in ast.walk(tree):
                if not isinstance(node, ast.ImportFrom):
                    continue
                target_mod = resolve_module(mod, is_pkg, node.level, node.module)
                if not target_mod:
                    continue
                if target_mod in module_exports:
                    exports = module_exports[target_mod]
                    if "__STAR__" in exports:
                        continue
                    for alias in node.names:
                        if alias.name == "*":
                            continue
                        if alias.name not in exports and f"{target_mod}.{alias.name}" not in module_exports:
                            bad_imports.append(
                                f"{path.relative_to(REPO_ROOT)}:{node.lineno}: from {target_mod} import {alias.name}"
                            )
                elif target_mod.startswith(("apps.", "config.")):
                    bad_imports.append(
                        f"{path.relative_to(REPO_ROOT)}:{node.lineno}: missing module {target_mod}"
                    )

        self.assertEqual(bad_imports, [], f"Invalid internal backend imports found: {bad_imports}")

    def test_membership_queries_use_organization_membership_field(self):
        import ast

        backend_root = REPO_ROOT / "backend"
        valid_fields = {
            "ProjectMembership": {
                "id",
                "project",
                "project_id",
                "organization_membership",
                "organization_membership_id",
                "role",
                "joined_at",
                "created_at",
            },
            "TeamMembership": {
                "id",
                "team",
                "team_id",
                "organization_membership",
                "organization_membership_id",
                "role",
                "joined_at",
                "created_at",
            },
        }
        bad_queries = []
        for path in sorted(backend_root.rglob("*.py")):
            if "__pycache__" in path.parts:
                continue
            tree = ast.parse(path.read_text(encoding="utf-8"), str(path))
            for node in ast.walk(tree):
                if isinstance(node, ast.Call) and isinstance(node.func, ast.Attribute):
                    if (
                        isinstance(node.func.value, ast.Attribute)
                        and node.func.value.attr == "objects"
                        and isinstance(node.func.value.value, ast.Name)
                        and node.func.value.value.id in valid_fields
                    ):
                        model = node.func.value.value.id
                        for kw in node.keywords:
                            if kw.arg and kw.arg != "defaults":
                                base = kw.arg.split("__")[0]
                                if base not in valid_fields[model]:
                                    bad_queries.append(
                                        f"{path.relative_to(REPO_ROOT)}:{node.lineno}: {model}.{node.func.attr}({kw.arg}=...)"
                                    )
        self.assertEqual(bad_queries, [], f"Invalid membership query kwargs: {bad_queries}")

    def test_no_model_fk_attname_collisions(self):
        import ast

        collisions = []
        for path in sorted((REPO_ROOT / "backend" / "apps").glob("*/models.py")):
            tree = ast.parse(path.read_text(encoding="utf-8"), str(path))
            for node in tree.body:
                if not isinstance(node, ast.ClassDef):
                    continue
                fields = {}
                fk_attnames = {}
                for stmt in node.body:
                    if (
                        isinstance(stmt, ast.Assign)
                        and len(stmt.targets) == 1
                        and isinstance(stmt.targets[0], ast.Name)
                        and isinstance(stmt.value, ast.Call)
                        and isinstance(stmt.value.func, ast.Attribute)
                        and isinstance(stmt.value.func.value, ast.Name)
                        and stmt.value.func.value.id == "models"
                    ):
                        fname = stmt.targets[0].id
                        ftype = stmt.value.func.attr
                        if fname in fields:
                            collisions.append(f"{path.name}:{node.name}.{fname} duplicate")
                        fields[fname] = ftype
                        if ftype in {"ForeignKey", "OneToOneField"}:
                            fk_attnames[f"{fname}_id"] = fname
                for attname, fkname in fk_attnames.items():
                    if attname in fields:
                        collisions.append(
                            f"{path.name}:{node.name}.{fkname} ({fields[fkname]}) clashes with {attname}"
                        )
        self.assertEqual(collisions, [], f"Model E006/duplicate collisions found: {collisions}")

    def test_employee_code_migration_preserves_data(self):
        import importlib.util
        import sqlite3
        import sys
        import types
        from unittest import mock

        class _DummyMigration:
            pass

        class _DummyMigrations:
            Migration = _DummyMigration

            class SeparateDatabaseAndState:
                def __init__(self, state_operations=None, database_operations=None):
                    self.state_operations = state_operations
                    self.database_operations = database_operations

            class RunPython:
                noop = staticmethod(lambda *args, **kwargs: None)

                def __init__(self, code, reverse_code=None):
                    self.code = code
                    self.reverse_code = reverse_code

        fake_django = types.ModuleType("django")
        fake_db = types.ModuleType("django.db")
        fake_db.migrations = _DummyMigrations

        mig_path = (
            REPO_ROOT
            / "backend"
            / "apps"
            / "organizations"
            / "migrations"
            / "0002_ensure_employee_code_column.py"
        )
        with mock.patch.dict(sys.modules, {"django": fake_django, "django.db": fake_db}):
            spec = importlib.util.spec_from_file_location("mig_0002_emp_code", mig_path)
            mod = importlib.util.module_from_spec(spec)
            spec.loader.exec_module(mod)

        class _SqliteIntrospection:
            def table_names(self, cursor):
                cursor.execute("SELECT name FROM sqlite_master WHERE type='table'")
                return [r[0] for r in cursor.fetchall()]

            def get_table_description(self, cursor, table_name):
                cursor.execute(f'PRAGMA table_info("{table_name}")')
                return [types.SimpleNamespace(name=row[1]) for row in cursor.fetchall()]

        class _SqliteConnection:
            vendor = "sqlite"

            def __init__(self, conn):
                self._conn = conn
                self.introspection = _SqliteIntrospection()

            def cursor(self):
                class _CursorCtx:
                    def __init__(self, cur):
                        self._cur = cur

                    def __enter__(self):
                        return self._cur

                    def __exit__(self, *args):
                        self._cur.close()

                return _CursorCtx(self._conn.cursor())

        # Case A: Fresh schema already has employee_code + employee_id FK -> safe no-op
        conn_a = sqlite3.connect(":memory:")
        conn_a.execute(
            "CREATE TABLE teamflow_organization_memberships "
            "(id INTEGER PRIMARY KEY, employee_code VARCHAR(40), employee_id INTEGER)"
        )
        conn_a.execute(
            "INSERT INTO teamflow_organization_memberships (id, employee_code, employee_id) "
            "VALUES (1, 'EMP-100', 42)"
        )
        mod.ensure_employee_code_column(None, types.SimpleNamespace(connection=_SqliteConnection(conn_a)))
        self.assertEqual(
            conn_a.execute(
                "SELECT id, employee_code, employee_id FROM teamflow_organization_memberships"
            ).fetchall(),
            [(1, "EMP-100", 42)],
        )

        # Case B: Legacy schema with string employee_id column -> renamed preserving values
        conn_b = sqlite3.connect(":memory:")
        conn_b.execute(
            "CREATE TABLE teamflow_organization_memberships "
            "(id INTEGER PRIMARY KEY, employee_id VARCHAR(40))"
        )
        conn_b.execute(
            "INSERT INTO teamflow_organization_memberships (id, employee_id) VALUES (1, 'DEMO-1001')"
        )
        mod.ensure_employee_code_column(None, types.SimpleNamespace(connection=_SqliteConnection(conn_b)))
        self.assertEqual(
            conn_b.execute(
                "SELECT id, employee_code FROM teamflow_organization_memberships"
            ).fetchall(),
            [(1, "DEMO-1001")],
        )

        # Case C: Legacy schema with integer employee_id FK only -> adds & backfills employee_code
        conn_c = sqlite3.connect(":memory:")
        conn_c.execute(
            "CREATE TABLE teamflow_organization_memberships "
            "(id INTEGER PRIMARY KEY, employee_id INTEGER)"
        )
        conn_c.execute(
            "INSERT INTO teamflow_organization_memberships (id, employee_id) VALUES (7, 99)"
        )
        mod.ensure_employee_code_column(None, types.SimpleNamespace(connection=_SqliteConnection(conn_c)))
        self.assertEqual(
            conn_c.execute(
                "SELECT id, employee_code, employee_id FROM teamflow_organization_memberships"
            ).fetchall(),
            [(7, "EMP-7", 99)],
        )

    def test_auth_password_policy_and_on_commit_emails(self):
        base_settings = (REPO_ROOT / "backend" / "config" / "settings" / "base.py").read_text(encoding="utf-8")
        self.assertIn('"min_length": 8', base_settings)
        self.assertNotIn('"min_length": 10', base_settings)

        accounts_views = (REPO_ROOT / "backend" / "apps" / "accounts" / "views.py").read_text(encoding="utf-8")
        self.assertIn("transaction.on_commit(_dispatch_signup_emails)", accounts_views)
        self.assertIn("transaction.on_commit(_dispatch_reset_alert)", accounts_views)

        accounts_serializers = (
            REPO_ROOT / "backend" / "apps" / "accounts" / "serializers.py"
        ).read_text(encoding="utf-8")
        self.assertIn('{"password": list(exc.messages)}', accounts_serializers)
        self.assertIn('{"new_password": list(exc.messages)}', accounts_serializers)

    def test_no_known_invalid_orm_lookups(self):
        import re

        forbidden = [
            (r"select_related\([^)]*(project_manager|team_lead)", "invalid select_related"),
            (r"\.(project_manager|team_lead)(_id)?\b", "invalid Project/Team FK attr"),
            (r"Q\([^)]*assignee__full_name", "invalid assignee__full_name lookup"),
            (r"Q\(\s*(full_name|email)__icontains", "direct OrganizationMembership full_name/email Q"),
            (r"\.values\([^)]*\"full_name\"", "invalid OrganizationMembership.values(full_name)"),
            (r"memberships\.values_list\(\"employee_id\"", "invalid ProjectMembership.values_list(employee_id)"),
        ]
        hits = []
        for path in sorted((REPO_ROOT / "backend" / "apps").rglob("*.py")):
            if "migrations" in path.parts or path.name.startswith("test"):
                continue
            text = path.read_text(encoding="utf-8")
            for idx, line in enumerate(text.splitlines(), 1):
                if "organizations/views.py" in str(path) and "email__icontains" in line:
                    continue
                if "accounts/views.py" in str(path) and "email__iexact" in line:
                    continue
                for pattern, reason in forbidden:
                    if re.search(pattern, line):
                        hits.append(f"{path.relative_to(REPO_ROOT)}:{idx}: {reason}: {line.strip()}")
        self.assertEqual(hits, [], f"Invalid ORM lookups found: {hits}")

        org_models = (REPO_ROOT / "backend" / "apps" / "organizations" / "models.py").read_text(encoding="utf-8")
        self.assertIn("def full_name(self)", org_models)
        self.assertIn("def email(self)", org_models)

        task_ser = (REPO_ROOT / "backend" / "apps" / "tasks" / "serializers.py").read_text(encoding="utf-8")
        self.assertIn("full_name = serializers.SerializerMethodField()", task_ser)
        self.assertIn('email = serializers.EmailField(source="employee.email", read_only=True)', task_ser)

    def test_reported_404_routes_registered_in_django_urls(self):
        expected = {
            "backend/apps/teams/urls.py": ['"memberships/"'],
            "backend/apps/projects/urls.py": ['"milestones/"'],
            "backend/apps/calendar_events/urls.py": ['"organization-events/"'],
            "backend/apps/chat/urls.py": [
                '"conversations/<int:pk>/threads/"',
                '"messages/<int:pk>/pin/"',
            ],
            "backend/apps/task_automation/urls.py": ['"task-templates/<int:tpl_id>/duplicate/"'],
            "backend/apps/meeting_intelligence/urls.py": [
                '"meeting-minutes/"',
                '"meeting-action-items/<int:pk>/"',
                '"meetings/<int:pk>/attendance/export/"',
                '"meeting-analytics/"',
            ],
            "backend/apps/ai_assistant/urls.py": [
                '"status/"',
                '"projects/<int:pk>/insights/"',
                '"projects/<int:pk>/analyze/"',
            ],
            "backend/apps/integrations/urls.py": ['"available/"'],
            "backend/apps/integrations/webhook_urls.py": ['"<int:pk>/rotate-secret/"'],
        }
        missing = []
        for rel_path, snippets in expected.items():
            text = (REPO_ROOT / rel_path).read_text(encoding="utf-8")
            for snippet in snippets:
                if snippet not in text:
                    missing.append(f"{rel_path} missing {snippet}")
        self.assertEqual(missing, [], f"Missing Django route registrations: {missing}")

    def test_chat_threads_migration_is_additive_and_mysql_safe(self):
        mig = (
            REPO_ROOT / "backend" / "apps" / "chat" / "migrations" / "0002_message_threads_and_pin.py"
        ).read_text(encoding="utf-8")
        self.assertIn('("chat", "0001_initial")', mig)
        self.assertIn('name="is_pinned"', mig)
        self.assertIn('name="parent_message"', mig)
        self.assertIn('name="topic"', mig)
        self.assertNotIn("DeleteModel", mig)
        self.assertNotIn("RemoveField", mig)
        self.assertNotIn("condition=", mig)
        self.assertNotIn("expressions", mig)

    def test_whiteboard_and_api_safety_hardening(self):
        wb_perms = (REPO_ROOT / "backend" / "apps" / "whiteboards" / "permissions.py").read_text(
            encoding="utf-8"
        )
        self.assertIn('select_related("employee")', wb_perms)
        self.assertIn("except (TypeError, ValueError):", wb_perms)

        wb_views = (REPO_ROOT / "backend" / "apps" / "whiteboards" / "views.py").read_text(
            encoding="utf-8"
        )
        self.assertIn("ALLOWED_BACKGROUNDS", wb_views)
        self.assertIn("_parse_optional_int", wb_views)
        self.assertIn("_resolve_org_team_and_project", wb_views)

        ai_insights = (
            REPO_ROOT / "backend" / "apps" / "ai_assistant" / "services" / "project_insights_service.py"
        ).read_text(encoding="utf-8")
        self.assertNotIn("Project.objects.get(", ai_insights)
        self.assertIn("raise NotFound(", ai_insights)

        meeting_views = (
            REPO_ROOT / "backend" / "apps" / "meeting_intelligence" / "views.py"
        ).read_text(encoding="utf-8")
        self.assertIn("def _safe_csv_cell(", meeting_views)
        self.assertIn('("=", "+", "-", "@", "\\t", "\\r")', meeting_views)

        int_views = (REPO_ROOT / "backend" / "apps" / "integrations" / "views.py").read_text(
            encoding="utf-8"
        )
        self.assertIn("encryption_key_configured", int_views)
        self.assertIn("PROVIDER_CATEGORIES", int_views)
        self.assertIn("class WebhookRotateSecretView", int_views)


if __name__ == "__main__":
    unittest.main()
