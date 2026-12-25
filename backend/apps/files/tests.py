from io import BytesIO

from django.core.exceptions import ValidationError
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import SimpleTestCase

from .storage import (
    generate_safe_storage_name,
    resolve_confined_path,
    validate_uploaded_file_content,
)


class FileStorageValidationTests(SimpleTestCase):
    def test_valid_png_passes_magic_byte_check(self):
        png = b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR"
        f = SimpleUploadedFile("diagram.png", png, content_type="image/png")
        meta = validate_uploaded_file_content(f)
        self.assertEqual(meta["extension"], "png")
        self.assertEqual(meta["mime_type"], "image/png")

    def test_spoofed_png_is_rejected(self):
        f = SimpleUploadedFile("fake.png", b"not-a-png", content_type="image/png")
        with self.assertRaises(ValidationError):
            validate_uploaded_file_content(f)

    def test_dangerous_extension_is_rejected(self):
        f = SimpleUploadedFile("shell.sh", b"echo hi", content_type="text/plain")
        with self.assertRaises(ValidationError):
            validate_uploaded_file_content(f)

    def test_valid_pdf_and_txt_pass(self):
        pdf = SimpleUploadedFile("spec.pdf", b"%PDF-1.4\n%%EOF", content_type="application/pdf")
        self.assertEqual(validate_uploaded_file_content(pdf)["mime_type"], "application/pdf")
        txt = SimpleUploadedFile("notes.txt", b"hello teamflow", content_type="text/plain")
        self.assertEqual(validate_uploaded_file_content(txt)["extension"], "txt")

    def test_safe_filename_and_path_confinement(self):
        name = generate_safe_storage_name("../../evil/report.pdf")
        self.assertTrue(name.endswith(".pdf"))
        self.assertNotIn("..", name)
        resolved = resolve_confined_path("/tmp/teamflow_docs", "../../secret.txt")
        self.assertTrue(str(resolved).startswith("/tmp/teamflow_docs/"))
