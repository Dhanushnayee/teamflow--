import os
import re
import uuid
from pathlib import Path

from django.conf import settings
from django.core.exceptions import ValidationError
from django.core.files.storage import FileSystemStorage

ALLOWED_EXTENSIONS = {
    "pdf",
    "doc",
    "docx",
    "xls",
    "xlsx",
    "ppt",
    "pptx",
    "csv",
    "txt",
    "png",
    "jpg",
    "jpeg",
    "webp",
    "zip",
}

DANGEROUS_EXTENSIONS = {
    "exe",
    "sh",
    "bat",
    "cmd",
    "msi",
    "dll",
    "js",
    "mjs",
    "cjs",
    "php",
    "py",
    "rb",
    "pl",
    "html",
    "htm",
    "svg",
    "xml",
    "jar",
    "ps1",
    "vbs",
}

EXTENSION_MIME_MAP = {
    "pdf": "application/pdf",
    "doc": "application/msword",
    "docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "xls": "application/vnd.ms-excel",
    "xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "ppt": "application/vnd.ms-powerpoint",
    "pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    "csv": "text/csv",
    "txt": "text/plain",
    "png": "image/png",
    "jpg": "image/jpeg",
    "jpeg": "image/jpeg",
    "webp": "image/webp",
    "zip": "application/zip",
}

ZIP_BASED_EXTS = {"zip", "docx", "xlsx", "pptx"}
OLE2_BASED_EXTS = {"doc", "xls", "ppt"}


def get_max_upload_bytes():
    return int(getattr(settings, "FILES_MAX_UPLOAD_BYTES", 10 * 1024 * 1024))


def get_private_storage():
    """Return configurable private storage backend (never served via public MEDIA_URL)."""
    location = Path(getattr(settings, "FILES_STORAGE_ROOT", Path(settings.MEDIA_ROOT) / "documents")).resolve()
    location.mkdir(parents=True, exist_ok=True)
    return FileSystemStorage(location=str(location))


EPHEMERAL_UPLOAD_ERROR_MESSAGE = (
    "Permanent file uploads are disabled on the ephemeral free-tier filesystem. "
    "Configure external object storage (S3/R2) before storing permanent files."
)


def is_ephemeral_upload_blocked() -> bool:
    """Return True when running on ephemeral free-tier storage without explicit opt-in."""
    return bool(getattr(settings, "STORAGE_IS_EPHEMERAL", False)) and not bool(
        getattr(settings, "ALLOW_EPHEMERAL_UPLOADS", True)
    )


def sanitize_original_filename(filename):
    base = os.path.basename(str(filename or "").replace("\\", "/")).strip()
    base = re.sub(r"[\x00-\x1f\x7f]+", "", base)
    if not base or base in {".", ".."}:
        raise ValidationError("Invalid filename.")
    return base[:200]


def generate_safe_storage_name(original_name):
    clean = sanitize_original_filename(original_name)
    ext = clean.rsplit(".", 1)[-1].lower() if "." in clean else ""
    if ext not in ALLOWED_EXTENSIONS:
        raise ValidationError(f"Unsupported file extension '.{ext}'.")
    return f"{uuid.uuid4().hex}.{ext}"


def validate_uploaded_file_content(uploaded_file):
    """Validate extension, size, and magic-byte file signature without trusting client MIME."""
    clean_name = sanitize_original_filename(getattr(uploaded_file, "name", ""))
    parts = [p.lower() for p in clean_name.split(".") if p]
    if len(parts) < 2:
        raise ValidationError("Uploaded file must include a supported file extension.")
    ext = parts[-1]
    if ext in DANGEROUS_EXTENSIONS or any(p in DANGEROUS_EXTENSIONS for p in parts[:-1]):
        raise ValidationError("Executable or script files are not permitted.")
    if ext not in ALLOWED_EXTENSIONS:
        raise ValidationError(f"File format '.{ext}' is not supported.")

    max_bytes = get_max_upload_bytes()
    size = int(getattr(uploaded_file, "size", 0) or 0)
    if size <= 0:
        raise ValidationError("Uploaded file is empty.")
    if size > max_bytes:
        mb = round(max_bytes / (1024 * 1024), 1)
        raise ValidationError(f"File exceeds the maximum allowed upload size of {mb} MB.")

    pos = uploaded_file.tell() if hasattr(uploaded_file, "tell") else 0
    header = uploaded_file.read(4096)
    if hasattr(uploaded_file, "seek"):
        uploaded_file.seek(pos)

    if ext == "png" and not header.startswith(b"\x89PNG\r\n\x1a\n"):
        raise ValidationError("File content does not match a valid PNG image.")
    elif ext in {"jpg", "jpeg"} and not header.startswith(b"\xff\xd8\xff"):
        raise ValidationError("File content does not match a valid JPEG image.")
    elif ext == "webp" and not (len(header) >= 12 and header[:4] == b"RIFF" and header[8:12] == b"WEBP"):
        raise ValidationError("File content does not match a valid WEBP image.")
    elif ext == "pdf" and not header.startswith(b"%PDF-"):
        raise ValidationError("File content does not match a valid PDF document.")
    elif ext in ZIP_BASED_EXTS and not (
        header.startswith(b"PK\x03\x04")
        or header.startswith(b"PK\x05\x06")
        or header.startswith(b"PK\x07\x08")
    ):
        raise ValidationError(f"File content does not match a valid .{ext.upper()} archive.")
    elif ext in OLE2_BASED_EXTS and not header.startswith(b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1"):
        raise ValidationError(f"File content does not match a valid legacy .{ext.upper()} document.")
    elif ext in {"txt", "csv"}:
        if b"\x00" in header:
            raise ValidationError("Text/CSV file appears to contain binary content.")
        try:
            header.decode("utf-8")
        except UnicodeDecodeError as exc:
            raise ValidationError("Text/CSV file must be valid UTF-8.") from exc

    return {
        "clean_name": clean_name,
        "extension": ext,
        "mime_type": EXTENSION_MIME_MAP[ext],
        "size": size,
    }


def resolve_confined_path(base_dir, stored_filename):
    base = Path(base_dir).resolve()
    target = (base / os.path.basename(str(stored_filename))).resolve()
    if not str(target).startswith(str(base) + os.sep):
        raise ValidationError("Invalid file storage path.")
    return target
