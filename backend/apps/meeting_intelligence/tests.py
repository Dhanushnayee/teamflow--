from django.test import TestCase

from apps.meeting_intelligence.sanitizers import sanitize_rich_text


class SanitizerTests(TestCase):
    def test_strips_scripts_and_tags(self):
        cleaned = sanitize_rich_text("<script>alert(1)</script><p>Summary <b>ok</b></p>")
        self.assertEqual(cleaned, "Summary ok")
