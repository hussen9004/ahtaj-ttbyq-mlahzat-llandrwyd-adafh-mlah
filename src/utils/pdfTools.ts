import { PDFDocument, rgb } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';
import { base64ToUint8, uint8ToBase64 } from './helpers';
import { NoteItem } from '../types';

pdfjsLib.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';

export interface RenderedPdfPage {
  pageNumber: number;
  dataUrl: string;
  width: number;
  height: number;
  extractedText: string;
}

export interface PdfOverlayAnnotation {
  pageIndex: number;
  text: string;
  xPercent: number;
  yPercent: number;
  fontSize: number;
  color: string;
  fontFamily: string;
  underlineRect?: boolean;
  lineStyle?: 'none' | 'solid' | 'dashed';
  numbered?: boolean;
  direction?: 'rtl' | 'ltr';
}

export async function inspectAndRenderPdf(
  pdfBytes: Uint8Array,
  scale = 1.35
): Promise<{ pageCount: number; pages: RenderedPdfPage[]; fullText: string }> {
  const loadingTask = pdfjsLib.getDocument({ data: pdfBytes.slice() });
  const pdf = await loadingTask.promise;
  const pages: RenderedPdfPage[] = [];
  const texts: string[] = [];

  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);

    if (ctx) {
      await page.render({ canvasContext: ctx, viewport, canvas }).promise;
    }

    const textContent = await page.getTextContent();
    const pageText = textContent.items
      .map((item) => ('str' in item ? item.str : ''))
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
    texts.push(pageText);

    pages.push({
      pageNumber: i,
      dataUrl: canvas.toDataURL('image/png'),
      width: canvas.width,
      height: canvas.height,
      extractedText: pageText,
    });
  }

  return {
    pageCount: pdf.numPages,
    pages,
    fullText: texts.join('\n\n'),
  };
}

function renderTextAnnotationCanvas(
  ann: PdfOverlayAnnotation,
  pageWidthPt: number,
  pageHeightPt: number
): HTMLCanvasElement {
  const dpiScale = 2;
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(400, Math.round(pageWidthPt * dpiScale));
  canvas.height = Math.max(120, Math.round(pageHeightPt * dpiScale * 0.45));
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  ctx.scale(dpiScale, dpiScale);
  const dir = ann.direction ?? (/[\u0600-\u06FF]/.test(ann.text) ? 'rtl' : 'ltr');
  ctx.direction = dir;
  ctx.textAlign = dir === 'rtl' ? 'right' : 'left';
  ctx.fillStyle = ann.color || '#0f172a';
  ctx.font = `600 ${ann.fontSize}px ${ann.fontFamily || 'Cairo, Arial, sans-serif'}`;

  const lines = ann.text.split('\n');
  const lineHeight = ann.fontSize * 1.45;
  const startX = dir === 'rtl' ? pageWidthPt - 32 : 32;
  let y = ann.fontSize + 14;

  lines.forEach((line, idx) => {
    const content = ann.numbered ? `${idx + 1}. ${line}` : line;
    ctx.fillText(content, startX, y);

    if (ann.underlineRect) {
      const metrics = ctx.measureText(content);
      const w = Math.min(pageWidthPt - 64, metrics.width);
      ctx.fillStyle = ann.color || '#f59e0b';
      ctx.globalAlpha = 0.35;
      const rx = dir === 'rtl' ? startX - w : startX;
      ctx.fillRect(rx, y + 2, w, 5);
      ctx.globalAlpha = 1;
      ctx.fillStyle = ann.color || '#0f172a';
    }

    if (ann.lineStyle && ann.lineStyle !== 'none') {
      ctx.save();
      ctx.strokeStyle = ann.color || '#64748b';
      ctx.lineWidth = 1.5;
      if (ann.lineStyle === 'dashed') ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(28, y + 8);
      ctx.lineTo(pageWidthPt - 28, y + 8);
      ctx.stroke();
      ctx.restore();
    }

    y += lineHeight;
  });

  return canvas;
}

export async function modifyPdfDocument(
  pdfBytes: Uint8Array,
  options: {
    deletePageIndices?: number[];
    addBlankPages?: number;
    addLinedPages?: boolean;
    annotations?: PdfOverlayAnnotation[];
  }
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(pdfBytes);

  if (options.deletePageIndices && options.deletePageIndices.length > 0) {
    const sortedDesc = [...new Set(options.deletePageIndices)]
      .filter((idx) => idx >= 0 && idx < doc.getPageCount())
      .sort((a, b) => b - a);
    for (const idx of sortedDesc) {
      if (doc.getPageCount() > 1) {
        doc.removePage(idx);
      }
    }
  }

  if (options.addBlankPages && options.addBlankPages > 0) {
    for (let i = 0; i < options.addBlankPages; i++) {
      const page = doc.addPage([595, 842]);
      if (options.addLinedPages) {
        for (let y = 780; y >= 60; y -= 28) {
          page.drawLine({
            start: { x: 40, y },
            end: { x: 555, y },
            thickness: 0.7,
            color: rgb(0.75, 0.8, 0.88),
          });
        }
      }
    }
  }

  if (options.annotations && options.annotations.length > 0) {
    for (const ann of options.annotations) {
      if (ann.pageIndex < 0 || ann.pageIndex >= doc.getPageCount()) continue;
      const page = doc.getPage(ann.pageIndex);
      const { width, height } = page.getSize();
      const overlayCanvas = renderTextAnnotationCanvas(ann, width, height);
      const pngDataUrl = overlayCanvas.toDataURL('image/png');
      const pngBytes = base64ToUint8(pngDataUrl);
      const pngImage = await doc.embedPng(pngBytes);
      const drawHeight = height * 0.45;
      const yPos = Math.max(0, height - (ann.yPercent / 100) * height - drawHeight);
      page.drawImage(pngImage, {
        x: 0,
        y: yPos,
        width,
        height: drawHeight,
      });
    }
  }

  return await doc.save();
}

export async function compressPdfBytes(
  pdfBytes: Uint8Array,
  quality = 0.62,
  scale = 1.15
): Promise<Uint8Array> {
  const rendered = await inspectAndRenderPdf(pdfBytes, scale);
  const newDoc = await PDFDocument.create();

  for (const p of rendered.pages) {
    const img = new Image();
    img.src = p.dataUrl;
    await new Promise<void>((res) => {
      img.onload = () => res();
      img.onerror = () => res();
    });

    const canvas = document.createElement('canvas');
    canvas.width = p.width;
    canvas.height = p.height;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0);
    }

    const jpegUrl = canvas.toDataURL('image/jpeg', quality);
    const jpegBytes = base64ToUint8(jpegUrl);
    const jpgImage = await newDoc.embedJpg(jpegBytes);
    const page = newDoc.addPage([595, (595 * p.height) / Math.max(1, p.width)]);
    page.drawImage(jpgImage, {
      x: 0,
      y: 0,
      width: page.getWidth(),
      height: page.getHeight(),
    });
  }

  return await newDoc.save();
}

export async function createPdfFromNote(note: NoteItem): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const pageWidthPt = 595;
  const pageHeightPt = 842;

  for (let pIdx = 0; pIdx < note.pages.length; pIdx++) {
    const notePage = note.pages[pIdx];
    const canvas = document.createElement('canvas');
    const scale = 2;
    canvas.width = pageWidthPt * scale;
    canvas.height = pageHeightPt * scale;
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;

    ctx.scale(scale, scale);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, pageWidthPt, pageHeightPt);

    // Paper background lines
    if (notePage.paperStyle === 'solid-lines' || notePage.paperStyle === 'dashed-lines') {
      ctx.save();
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 0.8;
      if (notePage.paperStyle === 'dashed-lines') ctx.setLineDash([5, 5]);
      for (let ly = 110; ly < pageHeightPt - 50; ly += 28) {
        ctx.beginPath();
        ctx.moveTo(36, ly);
        ctx.lineTo(pageWidthPt - 36, ly);
        ctx.stroke();
      }
      ctx.restore();
    } else if (notePage.paperStyle === 'grid') {
      ctx.save();
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 0.6;
      for (let gx = 36; gx < pageWidthPt - 36; gx += 24) {
        ctx.beginPath();
        ctx.moveTo(gx, 96);
        ctx.lineTo(gx, pageHeightPt - 40);
        ctx.stroke();
      }
      for (let gy = 96; gy < pageHeightPt - 40; gy += 24) {
        ctx.beginPath();
        ctx.moveTo(36, gy);
        ctx.lineTo(pageWidthPt - 36, gy);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Header
    ctx.fillStyle = '#0f172a';
    const isRtl =
      note.direction === 'rtl' ||
      (note.direction === 'auto' && /[\u0600-\u06FF]/.test(note.title));
    ctx.direction = isRtl ? 'rtl' : 'ltr';
    ctx.textAlign = isRtl ? 'right' : 'left';
    ctx.font = `700 20px ${note.fontFamily || 'Cairo, Arial, sans-serif'}`;
    ctx.fillText(
      pIdx === 0 ? note.title : `${note.title} (${pIdx + 1})`,
      isRtl ? pageWidthPt - 36 : 36,
      54
    );

    // Divider under title
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(36, 70);
    ctx.lineTo(pageWidthPt - 36, 70);
    ctx.stroke();

    // Parse HTML lines
    const parser = new DOMParser();
    const htmlDoc = parser.parseFromString(notePage.htmlContent || '', 'text/html');
    const rawText = (htmlDoc.body.innerText || htmlDoc.body.textContent || '').trim();
    const paragraphs = rawText.split(/\n+/);

    ctx.font = `400 ${Math.min(20, Math.max(12, note.fontSize))}px ${note.fontFamily || 'Cairo, Arial, sans-serif'}`;
    ctx.fillStyle = '#1e293b';

    let y = 104;
    const maxWidth = pageWidthPt - 72;
    const lineHeight = Math.max(22, note.fontSize * 1.55);

    for (const para of paragraphs) {
      const words = para.split(/\s+/);
      let currentLine = '';
      for (const word of words) {
        const testLine = currentLine ? `${currentLine} ${word}` : word;
        if (ctx.measureText(testLine).width > maxWidth && currentLine) {
          ctx.fillText(currentLine, isRtl ? pageWidthPt - 36 : 36, y);
          y += lineHeight;
          currentLine = word;
          if (y > pageHeightPt - 60) break;
        } else {
          currentLine = testLine;
        }
      }
      if (currentLine && y <= pageHeightPt - 60) {
        ctx.fillText(currentLine, isRtl ? pageWidthPt - 36 : 36, y);
        y += lineHeight;
      }
    }

    // Render shapes
    for (const shape of notePage.shapes || []) {
      ctx.save();
      ctx.globalAlpha = shape.opacity;
      const sx = shape.x + shape.width / 2;
      const sy = shape.y + shape.height / 2 + 70;
      ctx.translate(sx, sy);
      ctx.rotate((shape.rotation * Math.PI) / 180);
      ctx.fillStyle = shape.fillColor;
      ctx.strokeStyle = shape.strokeColor;
      ctx.lineWidth = shape.strokeWidth;

      const hw = shape.width / 2;
      const hh = shape.height / 2;
      if (shape.kind === 'circle') {
        ctx.beginPath();
        ctx.ellipse(0, 0, hw, hh, 0, 0, Math.PI * 2);
        if (shape.filled) ctx.fill();
        ctx.stroke();
      } else if (shape.kind === 'triangle') {
        ctx.beginPath();
        ctx.moveTo(0, -hh);
        ctx.lineTo(hw, hh);
        ctx.lineTo(-hw, hh);
        ctx.closePath();
        if (shape.filled) ctx.fill();
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.rect(-hw, -hh, shape.width, shape.height);
        if (shape.filled) ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }

    // Footer timestamp
    ctx.font = '400 10px Inter, Arial, sans-serif';
    ctx.fillStyle = '#64748b';
    ctx.textAlign = 'left';
    ctx.direction = 'ltr';
    ctx.fillText(
      `Modawin Pro • ${new Date(note.updatedAt).toLocaleString()} • Page ${pIdx + 1}/${note.pages.length}`,
      36,
      pageHeightPt - 22
    );

    const jpgUrl = canvas.toDataURL('image/jpeg', 0.92);
    const jpgBytes = base64ToUint8(jpgUrl);
    const img = await doc.embedJpg(jpgBytes);
    const pdfPage = doc.addPage([pageWidthPt, pageHeightPt]);
    pdfPage.drawImage(img, { x: 0, y: 0, width: pageWidthPt, height: pageHeightPt });
  }

  return await doc.save();
}

export async function createBlankPdfBase64(title = 'مستند PDF جديد'): Promise<string> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([595, 842]);
  for (let y = 760; y >= 80; y -= 28) {
    page.drawLine({
      start: { x: 40, y },
      end: { x: 555, y },
      thickness: 0.6,
      color: rgb(0.84, 0.87, 0.92),
    });
  }
  const bytes = await doc.save();
  void title;
  return uint8ToBase64(bytes);
}
