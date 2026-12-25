"""Unit tests for safe SPA asset path resolution (pure stdlib)."""
import tempfile
import unittest
from pathlib import Path

from apps.health.spa_views import resolve_safe_spa_path


class SpaPathResolutionTests(unittest.TestCase):
    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.dist = Path(self._tmp.name)
        (self.dist / "assets").mkdir()
        (self.dist / "index.html").write_text("<html>ok</html>", encoding="utf-8")
        (self.dist / "assets" / "app-abc123.js").write_text("console.log(1);", encoding="utf-8")
        self.secret = self.dist.parent / f"{self.dist.name}_secret.txt"
        self.secret.write_text("secret", encoding="utf-8")

    def tearDown(self):
        if self.secret.exists():
            self.secret.unlink()
        self._tmp.cleanup()

    def test_resolves_valid_asset(self):
        resolved = resolve_safe_spa_path(self.dist, "assets/app-abc123.js")
        self.assertEqual(resolved, (self.dist / "assets" / "app-abc123.js").resolve())

    def test_blocks_path_traversal(self):
        self.assertIsNone(resolve_safe_spa_path(self.dist, f"../{self.secret.name}"))
        self.assertIsNone(resolve_safe_spa_path(self.dist, "assets/../../etc/passwd"))
        self.assertIsNone(resolve_safe_spa_path(self.dist, "assets/app\x00.js"))

    def test_returns_none_for_missing_or_directory(self):
        self.assertIsNone(resolve_safe_spa_path(self.dist, "assets"))
        self.assertIsNone(resolve_safe_spa_path(self.dist, "dashboard"))
        self.assertIsNone(resolve_safe_spa_path(self.dist, ""))


if __name__ == "__main__":
    unittest.main()
