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


if __name__ == "__main__":
    unittest.main()
