import PDFDocument from 'pdfkit';

export function escapeXml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getBounds(objects) {
  const drawable = (objects || []).filter((o) => o && o.type !== 'connector');
  if (drawable.length === 0) {
    return { minX: 0, minY: 0, maxX: 960, maxY: 600, width: 960, height: 600 };
  }
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const o of drawable) {
    const x = Number(o.x) || 0;
    const y = Number(o.y) || 0;
    const w = Math.max(Number(o.width) || 40, 20);
    const h = Math.max(Number(o.height) || 40, 20);
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x + w);
    maxY = Math.max(maxY, y + h);
  }
  const pad = 48;
  minX -= pad;
  minY -= pad;
  maxX += pad;
  maxY += pad;
  return {
    minX,
    minY,
    maxX,
    maxY,
    width: Math.max(400, maxX - minX),
    height: Math.max(300, maxY - minY),
  };
}

function getCenter(o) {
  return {
    x: (Number(o.x) || 0) + (Number(o.width) || 120) / 2,
    y: (Number(o.y) || 0) + (Number(o.height) || 60) / 2,
  };
}

function sanitizeColor(value, fallback) {
  const s = String(value || '').trim();
  if (/^#[0-9a-fA-F]{3,8}$/.test(s) || /^rgba?\([\d.,\s]+\)$/.test(s)) return s;
  return fallback;
}

export function renderBoardToSvg(board, objects = board?.objects || [], { thumbnail = false } = {}) {
  const sorted = [...objects].sort((a, b) => (Number(a.z_index) || 0) - (Number(b.z_index) || 0));
  const bounds = getBounds(sorted);
  const byId = new Map(sorted.map((o) => [o.id, o]));
  const targetW = thumbnail ? 400 : Math.round(bounds.width);
  const targetH = thumbnail ? 240 : Math.round(bounds.height);

  const lines = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${bounds.minX.toFixed(1)} ${bounds.minY.toFixed(1)} ${bounds.width.toFixed(1)} ${bounds.height.toFixed(1)}" width="${targetW}" height="${targetH}" role="img" aria-label="${escapeXml(board?.title || 'Whiteboard')}">`,
    `<rect x="${bounds.minX.toFixed(1)}" y="${bounds.minY.toFixed(1)}" width="${bounds.width.toFixed(1)}" height="${bounds.height.toFixed(1)}" fill="#f8fafc"/>`,
    `<defs><marker id="tf-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 1 L 10 5 L 0 9 z" fill="#475569"/></marker></defs>`,
  ];

  for (const obj of sorted) {
    const d = obj.data || {};
    const x = Number(obj.x) || 0;
    const y = Number(obj.y) || 0;
    const w = Math.max(Number(obj.width) || 0, 1);
    const h = Math.max(Number(obj.height) || 0, 1);
    const fill = sanitizeColor(d.fill, '#ffffff');
    const stroke = sanitizeColor(d.stroke, '#334155');
    const strokeWidth = Math.min(Math.max(Number(d.strokeWidth) || 2, 1), 12);
    const opacity = Math.min(Math.max(Number(d.opacity ?? 1), 0.05), 1);
    const text = String(d.text || d.title || '');
    const rot = Number(obj.rotation) || 0;
    const cx = x + w / 2;
    const cy = y + h / 2;
    const tf = rot ? ` transform="rotate(${rot.toFixed(1)} ${cx.toFixed(1)} ${cy.toFixed(1)})"` : '';

    if (obj.type === 'connector') {
      const src = byId.get(d.fromId);
      const dst = byId.get(d.toId);
      if (src && dst) {
        const s = getCenter(src);
        const t = getCenter(dst);
        lines.push(`<line x1="${s.x.toFixed(1)}" y1="${s.y.toFixed(1)}" x2="${t.x.toFixed(1)}" y2="${t.y.toFixed(1)}" stroke="${stroke}" stroke-width="${strokeWidth}" marker-end="url(#tf-arrow)" opacity="${opacity}"/>`);
        if (d.label) {
          lines.push(`<text x="${((s.x + t.x) / 2).toFixed(1)}" y="${((s.y + t.y) / 2 - 6).toFixed(1)}" text-anchor="middle" font-family="sans-serif" font-size="11" fill="#334155">${escapeXml(d.label)}</text>`);
        }
      }
      continue;
    }

    if (obj.type === 'rect' || obj.type === 'sticky') {
      const rx = Number(d.cornerRadius ?? (obj.type === 'sticky' ? 4 : 8));
      lines.push(`<g${tf} opacity="${opacity}"><rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="${rx}" fill="${fill}" stroke="${stroke}" stroke-width="${obj.type === 'sticky' ? 1 : strokeWidth}"/>`);
      if (text) {
        const fs = Math.min(Math.max(Number(d.fontSize) || 14, 10), 40);
        const firstLines = text.split('\n').slice(0, 5);
        firstLines.forEach((ln, i) => {
          const ty = cy - ((firstLines.length - 1) * (fs + 4)) / 2 + i * (fs + 4);
          lines.push(`<text x="${cx.toFixed(1)}" y="${ty.toFixed(1)}" text-anchor="middle" dominant-baseline="central" font-family="sans-serif" font-size="${fs}" fill="#0f172a">${escapeXml(ln)}</text>`);
        });
      }
      lines.push('</g>');
    } else if (obj.type === 'uml_class') {
      lines.push(`<g${tf} opacity="${opacity}"><rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="6" fill="${fill}" stroke="${stroke}" stroke-width="${strokeWidth}"/>`);
      lines.push(`<line x1="${x.toFixed(1)}" y1="${(y + 34).toFixed(1)}" x2="${(x + w).toFixed(1)}" y2="${(y + 34).toFixed(1)}" stroke="${stroke}" stroke-width="1"/>`);
      lines.push(`<text x="${cx.toFixed(1)}" y="${(y + 18).toFixed(1)}" text-anchor="middle" dominant-baseline="central" font-family="sans-serif" font-size="13" font-weight="bold" fill="#0f172a">${escapeXml(d.title || text || 'Class')}</text>`);
      const attrs = String(d.attributes || '').split('\n').slice(0, 5);
      attrs.forEach((ln, i) => {
        lines.push(`<text x="${(x + 10).toFixed(1)}" y="${(y + 52 + i * 16).toFixed(1)}" font-family="monospace" font-size="11" fill="#334155">${escapeXml(ln)}</text>`);
      });
      lines.push('</g>');
    } else if (obj.type === 'cylinder') {
      const ry = Math.min(14, h * 0.18);
      lines.push(`<g${tf} opacity="${opacity}"><rect x="${x.toFixed(1)}" y="${(y + ry).toFixed(1)}" width="${w.toFixed(1)}" height="${Math.max(h - ry * 2, 10).toFixed(1)}" fill="${fill}" stroke="${stroke}" stroke-width="${strokeWidth}"/><ellipse cx="${cx.toFixed(1)}" cy="${(y + ry).toFixed(1)}" rx="${(w / 2).toFixed(1)}" ry="${ry.toFixed(1)}" fill="${fill}" stroke="${stroke}" stroke-width="${strokeWidth}"/><ellipse cx="${cx.toFixed(1)}" cy="${(y + h - ry).toFixed(1)}" rx="${(w / 2).toFixed(1)}" ry="${ry.toFixed(1)}" fill="${fill}" stroke="${stroke}" stroke-width="${strokeWidth}"/>`);
      if (text) {
        lines.push(`<text x="${cx.toFixed(1)}" y="${cy.toFixed(1)}" text-anchor="middle" dominant-baseline="central" font-family="sans-serif" font-size="12" fill="#0f172a">${escapeXml(text.split('\n')[0])}</text>`);
      }
      lines.push('</g>');
    } else if (obj.type === 'circle') {
      lines.push(`<g${tf} opacity="${opacity}"><ellipse cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" rx="${(w / 2).toFixed(1)}" ry="${(h / 2).toFixed(1)}" fill="${fill}" stroke="${stroke}" stroke-width="${strokeWidth}"/>`);
      if (text) {
        lines.push(`<text x="${cx.toFixed(1)}" y="${cy.toFixed(1)}" text-anchor="middle" dominant-baseline="central" font-family="sans-serif" font-size="13" fill="#0f172a">${escapeXml(text.split('\n')[0])}</text>`);
      }
      lines.push('</g>');
    } else if (obj.type === 'diamond') {
      const pts = `${cx.toFixed(1)},${y.toFixed(1)} ${(x + w).toFixed(1)},${cy.toFixed(1)} ${cx.toFixed(1)},${(y + h).toFixed(1)} ${x.toFixed(1)},${cy.toFixed(1)}`;
      lines.push(`<g${tf} opacity="${opacity}"><polygon points="${pts}" fill="${fill}" stroke="${stroke}" stroke-width="${strokeWidth}"/>`);
      if (text) {
        lines.push(`<text x="${cx.toFixed(1)}" y="${cy.toFixed(1)}" text-anchor="middle" dominant-baseline="central" font-family="sans-serif" font-size="13" fill="#0f172a">${escapeXml(text.split('\n')[0])}</text>`);
      }
      lines.push('</g>');
    } else if (obj.type === 'triangle') {
      const pts = `${cx.toFixed(1)},${y.toFixed(1)} ${(x + w).toFixed(1)},${(y + h).toFixed(1)} ${x.toFixed(1)},${(y + h).toFixed(1)}`;
      lines.push(`<g${tf} opacity="${opacity}"><polygon points="${pts}" fill="${fill}" stroke="${stroke}" stroke-width="${strokeWidth}"/></g>`);
    } else if (obj.type === 'text' && text) {
      const fs = Math.min(Math.max(Number(d.fontSize) || 16, 10), 64);
      lines.push(`<text${tf} x="${x.toFixed(1)}" y="${(y + fs).toFixed(1)}" font-family="sans-serif" font-size="${fs}" fill="${sanitizeColor(d.fill, '#0f172a')}" opacity="${opacity}">${escapeXml(text)}</text>`);
    } else if ((obj.type === 'line' || obj.type === 'arrow' || obj.type === 'pen') && Array.isArray(d.points) && d.points.length >= 4) {
      const pts = [];
      for (let i = 0; i < d.points.length - 1; i += 2) {
        pts.push(`${(x + Number(d.points[i])).toFixed(1)},${(y + Number(d.points[i + 1])).toFixed(1)}`);
      }
      const marker = obj.type === 'arrow' ? ' marker-end="url(#tf-arrow)"' : '';
      const dash = d.dash === 'dashed' ? ' stroke-dasharray="6,4"' : '';
      lines.push(`<polyline points="${pts.join(' ')}" fill="none" stroke="${stroke}" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round"${dash}${marker} opacity="${opacity}"/>`);
    }
  }

  lines.push('</svg>');
  return lines.join('\n');
}

export function renderBoardToPdfBuffer(board, objects = board?.objects || []) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ layout: 'landscape', size: 'LETTER', margin: 36 });
    const chunks = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const pageW = doc.page.width - 72;
    const pageH = doc.page.height - 120;
    const originX = 36;
    const originY = 82;

    doc.fillColor('#0f172a').fontSize(18).font('Helvetica-Bold').text(String(board?.title || 'Whiteboard'), 36, 30);
    doc.fillColor('#64748b').fontSize(10).font('Helvetica').text(
      `TeamFlow Infinite Whiteboard · ${objects.length} objects · Exported ${new Date().toISOString().slice(0, 10)}`,
      36,
      54
    );
    doc.rect(originX, originY, pageW, pageH).strokeColor('#e2e8f0').lineWidth(1).stroke();

    const bounds = getBounds(objects);
    const scale = Math.min(pageW / bounds.width, pageH / bounds.height, 1.2);
    const offsetX = originX + (pageW - bounds.width * scale) / 2 - bounds.minX * scale;
    const offsetY = originY + (pageH - bounds.height * scale) / 2 - bounds.minY * scale;

    const mapX = (val) => offsetX + (Number(val) || 0) * scale;
    const mapY = (val) => offsetY + (Number(val) || 0) * scale;
    const byId = new Map(objects.map((o) => [o.id, o]));
    const sorted = [...objects].sort((a, b) => (Number(a.z_index) || 0) - (Number(b.z_index) || 0));

    for (const obj of sorted) {
      const d = obj.data || {};
      const fill = /^#[0-9a-fA-F]{6}$/.test(d.fill || '') ? d.fill : '#ffffff';
      const stroke = /^#[0-9a-fA-F]{6}$/.test(d.stroke || '') ? d.stroke : '#334155';
      const text = String(d.text || d.title || '');
      const x = mapX(obj.x);
      const y = mapY(obj.y);
      const w = Math.max((Number(obj.width) || 0) * scale, 1);
      const h = Math.max((Number(obj.height) || 0) * scale, 1);

      if (obj.type === 'connector') {
        const src = byId.get(d.fromId);
        const dst = byId.get(d.toId);
        if (src && dst) {
          const s = getCenter(src);
          const t = getCenter(dst);
          doc.moveTo(mapX(s.x), mapY(s.y)).lineTo(mapX(t.x), mapY(t.y)).strokeColor(stroke).lineWidth(1.2).stroke();
        }
      } else if (obj.type === 'rect' || obj.type === 'sticky' || obj.type === 'uml_class' || obj.type === 'cylinder') {
        doc.roundedRect(x, y, w, h, 4).fillAndStroke(fill, stroke);
        if (text) {
          doc.fillColor('#0f172a').fontSize(Math.max(7, Math.min(11, 12 * scale))).text(
            text.slice(0, 120),
            x + 4,
            y + 6,
            { width: Math.max(w - 8, 12), align: 'center' }
          );
        }
      } else if (obj.type === 'circle') {
        doc.ellipse(x + w / 2, y + h / 2, w / 2, h / 2).fillAndStroke(fill, stroke);
        if (text) {
          doc.fillColor('#0f172a').fontSize(8).text(text.slice(0, 60), x + 4, y + h / 2 - 5, { width: Math.max(w - 8, 12), align: 'center' });
        }
      } else if (obj.type === 'diamond') {
        doc.polygon([x + w / 2, y], [x + w, y + h / 2], [x + w / 2, y + h], [x, y + h / 2]).fillAndStroke(fill, stroke);
        if (text) {
          doc.fillColor('#0f172a').fontSize(8).text(text.slice(0, 60), x + 4, y + h / 2 - 5, { width: Math.max(w - 8, 12), align: 'center' });
        }
      } else if (obj.type === 'text' && text) {
        doc.fillColor('#0f172a').fontSize(Math.max(8, Math.min(16, (Number(d.fontSize) || 14) * scale))).text(text, x, y);
      } else if ((obj.type === 'line' || obj.type === 'arrow' || obj.type === 'pen') && Array.isArray(d.points) && d.points.length >= 4) {
        doc.moveTo(mapX((Number(obj.x) || 0) + Number(d.points[0])), mapY((Number(obj.y) || 0) + Number(d.points[1])));
        for (let i = 2; i < d.points.length - 1; i += 2) {
          doc.lineTo(mapX((Number(obj.x) || 0) + Number(d.points[i])), mapY((Number(obj.y) || 0) + Number(d.points[i + 1])));
        }
        doc.strokeColor(stroke).lineWidth(Math.max(0.8, (Number(d.strokeWidth) || 2) * scale)).stroke();
      }
    }

    doc.end();
  });
}
