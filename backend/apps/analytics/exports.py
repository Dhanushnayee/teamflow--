"""Safe CSV, Excel (XLSX), and PDF exporters for Phase 11 Reports."""

import csv
import io
import os
import uuid
from pathlib import Path

from django.conf import settings


def _sanitize_csv_cell(value):
    """Prevent spreadsheet formula injection in CSV/XLSX cells."""
    text = "" if value is None else str(value)
    if text and text[0] in ("=", "+", "-", "@", "\t", "\r"):
        return f"'{text}"
    return text


def get_reports_dir():
    base = Path(settings.MEDIA_ROOT).resolve() / "reports"
    base.mkdir(parents=True, exist_ok=True)
    return base


def safe_resolve_report_path(filename):
    base = get_reports_dir()
    candidate = (base / os.path.basename(str(filename))).resolve()
    if not str(candidate).startswith(str(base) + os.sep):
        raise ValueError("Invalid report file path.")
    return candidate


def write_report_file(report_type, export_format, title, columns, rows):
    reports_dir = get_reports_dir()
    ext = export_format.lower()
    if ext not in ("csv", "xlsx", "pdf"):
        raise ValueError("Unsupported export format.")

    storage_name = f"{report_type}_{uuid.uuid4().hex}.{ext}"
    abs_path = reports_dir / storage_name

    if ext == "csv":
        with open(abs_path, "w", encoding="utf-8", newline="") as fh:
            writer = csv.writer(fh)
            writer.writerow([c["label"] for c in columns])
            for row in rows:
                writer.writerow([_sanitize_csv_cell(row.get(c["key"], "")) for c in columns])
    elif ext == "xlsx":
        try:
            from openpyxl import Workbook
        except ImportError as exc:
            raise RuntimeError("Excel export requires openpyxl to be installed.") from exc
        wb = Workbook()
        ws = wb.active
        ws.title = str(title)[:31]
        ws.append([c["label"] for c in columns])
        for row in rows:
            ws.append([_sanitize_csv_cell(row.get(c["key"], "")) for c in columns])
        wb.save(abs_path)
    elif ext == "pdf":
        try:
            from reportlab.lib.pagesizes import landscape, letter
            from reportlab.platypus import Paragraph, SimpleDocTemplate, Table, TableStyle
            from reportlab.lib.styles import getSampleStyleSheet
            from reportlab.lib import colors
        except ImportError as exc:
            raise RuntimeError("PDF export requires reportlab to be installed.") from exc
        doc = SimpleDocTemplate(str(abs_path), pagesize=landscape(letter))
        styles = getSampleStyleSheet()
        elements = [Paragraph(str(title), styles["Title"])]
        data = [[c["label"] for c in columns]]
        for row in rows[:500]:
            data.append([str(row.get(c["key"], ""))[:60] for c in columns])
        table = Table(data, repeatRows=1)
        table.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#0F172A")),
                    ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                    ("FONTSIZE", (0, 0), (-1, -1), 8),
                    ("GRID", (0, 0), (-1, -1), 0.25, colors.HexColor("#CBD5E1")),
                    ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#F8FAFC")]),
                ]
            )
        )
        elements.append(table)
        doc.build(elements)

    size = os.path.getsize(abs_path)
    return storage_name, size
