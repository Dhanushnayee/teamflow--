import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit';

/** Neutralize spreadsheet formula injection on untrusted text values. */
export function sanitizeCell(value) {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') return Number.isFinite(value) ? value : '';
  const text = String(value);
  if (text && ['=', '+', '-', '@', '\t', '\r'].includes(text[0])) {
    return `'${text}`;
  }
  return text;
}

export function escapeCsvValue(value) {
  const safe = String(sanitizeCell(value));
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function resolveSafeReportPath(baseDir, storageName) {
  const normalizedBase = path.resolve(baseDir);
  const safeName = path.basename(String(storageName || ''));
  const resolved = path.resolve(normalizedBase, safeName);
  if (!resolved.startsWith(normalizedBase + path.sep)) {
    throw new Error('Invalid report storage path.');
  }
  return resolved;
}

export async function generateReportFile({
  reportsDir,
  reportType,
  exportFormat,
  title,
  columns,
  rows,
  summary = {},
}) {
  const format = String(exportFormat || 'csv').toLowerCase();
  if (!['csv', 'xlsx', 'pdf'].includes(format)) {
    throw new Error(`Unsupported export format: ${format}`);
  }

  fs.mkdirSync(reportsDir, { recursive: true });
  const storageName = `${reportType}_${crypto.randomUUID()}.${format}`;
  const absPath = resolveSafeReportPath(reportsDir, storageName);

  if (format === 'csv') {
    const header = columns.map((c) => escapeCsvValue(c.label)).join(',');
    const body = rows.map((row) =>
      columns.map((c) => escapeCsvValue(row[c.key])).join(',')
    );
    fs.writeFileSync(absPath, [header, ...body].join('\r\n'), 'utf8');
  } else if (format === 'xlsx') {
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'TeamFlow';
    workbook.created = new Date();
    const sheet = workbook.addWorksheet(String(title || 'Report').slice(0, 31));
    sheet.columns = columns.map((c) => ({
      header: c.label,
      key: c.key,
      width: Math.max(14, Math.min(34, c.label.length + 8)),
    }));
    const headerRow = sheet.getRow(1);
    headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    headerRow.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF0F172A' },
    };
    for (const row of rows) {
      const cleaned = {};
      for (const c of columns) cleaned[c.key] = sanitizeCell(row[c.key]);
      sheet.addRow(cleaned);
    }
    await workbook.xlsx.writeFile(absPath);
  } else if (format === 'pdf') {
    await new Promise((resolve, reject) => {
      const doc = new PDFDocument({
        size: 'LETTER',
        layout: 'landscape',
        margin: 36,
      });
      const stream = fs.createWriteStream(absPath);
      stream.on('finish', resolve);
      stream.on('error', reject);
      doc.on('error', reject);
      doc.pipe(stream);

      doc.fontSize(16).fillColor('#0F172A').text(String(title || 'TeamFlow Report'));
      doc
        .fontSize(9)
        .fillColor('#64748B')
        .text(`Generated ${new Date().toISOString().slice(0, 19).replace('T', ' ')} UTC  ·  ${rows.length} record(s)`);
      doc.moveDown(0.75);

      const summaryEntries = Object.entries(summary || {}).filter(
        ([, v]) => v !== null && v !== undefined && typeof v !== 'object'
      );
      if (summaryEntries.length > 0) {
        const line = summaryEntries
          .slice(0, 6)
          .map(([k, v]) => `${k.replace(/_/g, ' ')}: ${v}`)
          .join('   |   ');
        doc.fontSize(8.5).fillColor('#334155').text(line);
        doc.moveDown(0.6);
      }

      const usableWidth = doc.page.width - 72;
      const colWidth = usableWidth / Math.max(columns.length, 1);
      const startX = 36;
      let y = doc.y;

      // Table header
      doc.rect(startX, y, usableWidth, 20).fill('#0F172A');
      doc.fillColor('#FFFFFF').fontSize(8);
      columns.forEach((col, idx) => {
        doc.text(col.label, startX + idx * colWidth + 4, y + 6, {
          width: colWidth - 8,
          ellipsis: true,
        });
      });
      y += 22;

      const visibleRows = rows.slice(0, 250);
      doc.fontSize(7.5);
      visibleRows.forEach((row, rIdx) => {
        if (y > doc.page.height - 52) {
          doc.addPage({ size: 'LETTER', layout: 'landscape', margin: 36 });
          y = 40;
        }
        if (rIdx % 2 === 1) {
          doc.rect(startX, y - 1, usableWidth, 16).fill('#F8FAFC');
        }
        doc.fillColor('#1E293B');
        columns.forEach((col, cIdx) => {
          const val = row[col.key] === null || row[col.key] === undefined ? '' : String(row[col.key]);
          doc.text(val, startX + cIdx * colWidth + 4, y + 3, {
            width: colWidth - 8,
            ellipsis: true,
          });
        });
        y += 16;
      });

      if (rows.length > visibleRows.length) {
        doc.moveDown(0.5);
        doc
          .fontSize(8)
          .fillColor('#64748B')
          .text(`Showing first ${visibleRows.length} of ${rows.length} records in PDF. Export CSV/XLSX for full dataset.`);
      }

      doc.end();
    });
  }

  const stat = fs.statSync(absPath);
  return { storageName, fileSize: stat.size, absPath };
}
