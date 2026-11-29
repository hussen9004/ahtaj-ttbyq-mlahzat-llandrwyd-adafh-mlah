import mammoth from 'mammoth';
import JSZip from 'jszip';
import { Document, Packer, Paragraph, TextRun, HeadingLevel } from 'docx';
import { PDFDocument } from 'pdf-lib';
import { base64ToUint8, uint8ToBase64 } from './helpers';
import { inspectAndRenderPdf } from './pdfTools';

export type SupportedFormat = 'pdf' | 'docx' | 'png' | 'jpeg' | 'eps' | 'txt' | 'html' | 'md' | 'svg' | 'zip';

export interface ImportedFileResult {
  fileName: string;
  detectedFormat: SupportedFormat;
  sizeBytes: number;
  extractedText: string;
  htmlContent?: string;
  previewDataUrl?: string;
  pdfBase64?: string;
  pdfPageCount?: number;
  metadataSummary: string;
}

function parseEpsToPreviewAndText(epsText: string): { previewDataUrl: string; extractedText: string; summary: string } {
  const bboxMatch = epsText.match(/%%BoundingBox:\s*(-?\d+)\s+(-?\d+)\s+(-?\d+)\s+(-?\d+)/);
  const x1 = bboxMatch ? parseInt(bboxMatch[1], 10) : 0;
  const y1 = bboxMatch ? parseInt(bboxMatch[2], 10) : 0;
  const x2 = bboxMatch ? parseInt(bboxMatch[3], 10) : 400;
  const y2 = bboxMatch ? parseInt(bboxMatch[4], 10) : 300;
  const width = Math.max(200, Math.min(900, x2 - x1 || 400));
  const height = Math.max(150, Math.min(900, y2 - y1 || 300));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  const extractedStrings: string[] = [];

  if (ctx) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 2;

    const lines = epsText.split(/\r?\n/);
    let curX = 20;
    let curY = 20;
    let currentColor = '#0f172a';
    ctx.beginPath();

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line || line.startsWith('%')) continue;

      // Capture PostScript text literals: (Hello) show
      const strMatches = [...line.matchAll(/\(([^()]*)\)\s*(?:show|ashow|xyshow|TJ)?/g)];
      for (const m of strMatches) {
        if (m[1]) {
          extractedStrings.push(m[1]);
          ctx.fillStyle = currentColor;
          ctx.font = '14px Inter, Cairo, sans-serif';
          ctx.fillText(m[1], curX, Math.max(20, Math.min(height - 16, height - curY)));
        }
      }

      const rgbMatch = line.match(/([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+setrgbcolor/);
      if (rgbMatch) {
        const r = Math.round(parseFloat(rgbMatch[1]) * 255);
        const g = Math.round(parseFloat(rgbMatch[2]) * 255);
        const b = Math.round(parseFloat(rgbMatch[3]) * 255);
        currentColor = `rgb(${r},${g},${b})`;
        ctx.strokeStyle = currentColor;
      }

      const moveMatch = line.match(/(-?[\d.]+)\s+(-?[\d.]+)\s+moveto/);
      if (moveMatch) {
        curX = parseFloat(moveMatch[1]) - x1;
        curY = parseFloat(moveMatch[2]) - y1;
        ctx.moveTo(curX, height - curY);
      }

      const lineMatch = line.match(/(-?[\d.]+)\s+(-?[\d.]+)\s+lineto/);
      if (lineMatch) {
        curX = parseFloat(lineMatch[1]) - x1;
        curY = parseFloat(lineMatch[2]) - y1;
        ctx.lineTo(curX, height - curY);
      }

      if (line.includes('stroke')) {
        ctx.stroke();
        ctx.beginPath();
      }
      if (line.includes('fill')) {
        ctx.fillStyle = currentColor;
        ctx.fill();
        ctx.beginPath();
      }
    }
    ctx.stroke();

    // Subtle EPS badge if minimal paths were drawn
    if (extractedStrings.length === 0 && !epsText.includes('lineto')) {
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 18px Inter, sans-serif';
      ctx.fillText('EPS Vector Document', 24, 48);
      ctx.font = '13px Inter, sans-serif';
      ctx.fillStyle = '#475569';
      ctx.fillText(`BoundingBox: ${x1} ${y1} ${x2} ${y2}`, 24, 76);
    }
  }

  return {
    previewDataUrl: canvas.toDataURL('image/png'),
    extractedText:
      extractedStrings.join(' ').trim() ||
      `EPS PostScript File • BoundingBox: ${x1} ${y1} ${x2} ${y2}`,
    summary: `EPS (${width}×${height})`,
  };
}

export async function importAndRecognizeFile(file: File): Promise<ImportedFileResult> {
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);

  if (ext === 'pdf' || file.type === 'application/pdf') {
    const info = await inspectAndRenderPdf(bytes, 1.2);
    return {
      fileName: file.name,
      detectedFormat: 'pdf',
      sizeBytes: file.size,
      extractedText: info.fullText || '(ملف PDF بدون طبقة نصية - يمكنك استخدام OCR)',
      previewDataUrl: info.pages[0]?.dataUrl,
      pdfBase64: uint8ToBase64(bytes),
      pdfPageCount: info.pageCount,
      metadataSummary: `PDF • ${info.pageCount} صفحة`,
    };
  }

  if (ext === 'docx' || file.type.includes('wordprocessingml')) {
    const htmlRes = await mammoth.convertToHtml({ arrayBuffer: buffer });
    const txtRes = await mammoth.extractRawText({ arrayBuffer: buffer });
    return {
      fileName: file.name,
      detectedFormat: 'docx',
      sizeBytes: file.size,
      extractedText: txtRes.value.trim(),
      htmlContent: htmlRes.value,
      metadataSummary: `Word DOCX • ${txtRes.value.length} حرف`,
    };
  }

  if (ext === 'eps' || ext === 'ps') {
    const text = new TextDecoder().decode(bytes);
    const parsed = parseEpsToPreviewAndText(text);
    return {
      fileName: file.name,
      detectedFormat: 'eps',
      sizeBytes: file.size,
      extractedText: parsed.extractedText,
      previewDataUrl: parsed.previewDataUrl,
      metadataSummary: parsed.summary,
    };
  }

  if (ext === 'png' || ext === 'jpg' || ext === 'jpeg' || file.type.startsWith('image/')) {
    const mime = ext === 'png' || file.type === 'image/png' ? 'image/png' : 'image/jpeg';
    const dataUrl = `data:${mime};base64,${uint8ToBase64(bytes)}`;
    return {
      fileName: file.name,
      detectedFormat: ext === 'png' ? 'png' : 'jpeg',
      sizeBytes: file.size,
      extractedText: '',
      previewDataUrl: dataUrl,
      metadataSummary: `صورة ${ext.toUpperCase()} • ${(file.size / 1024).toFixed(1)} KB`,
    };
  }

  if (ext === 'svg') {
    const svgText = new TextDecoder().decode(bytes);
    const dataUrl = `data:image/svg+xml;base64,${uint8ToBase64(bytes)}`;
    return {
      fileName: file.name,
      detectedFormat: 'svg',
      sizeBytes: file.size,
      extractedText: svgText.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(),
      previewDataUrl: dataUrl,
      metadataSummary: `SVG Vector • ${(file.size / 1024).toFixed(1)} KB`,
    };
  }

  const rawText = new TextDecoder().decode(bytes);
  const fmt: SupportedFormat = ext === 'html' ? 'html' : ext === 'md' ? 'md' : 'txt';
  return {
    fileName: file.name,
    detectedFormat: fmt,
    sizeBytes: file.size,
    extractedText: fmt === 'html' ? rawText.replace(/<[^>]+>/g, ' ').trim() : rawText,
    htmlContent: fmt === 'html' ? rawText : undefined,
    metadataSummary: `${fmt.toUpperCase()} • ${rawText.length} حرف`,
  };
}

export async function runOcrOnImageDataUrl(
  imageDataUrl: string,
  lang: 'ara+eng' | 'ara' | 'eng' = 'ara+eng',
  onProgress?: (pct: number) => void
): Promise<string> {
  const { createWorker } = await import('tesseract.js');
  const worker = await createWorker(lang, 1, {
    logger: (m) => {
      if (m.status === 'recognizing text' && typeof m.progress === 'number' && onProgress) {
        onProgress(Math.round(m.progress * 100));
      }
    },
  });
  try {
    const { data } = await worker.recognize(imageDataUrl);
    return data.text.trim();
  } finally {
    await worker.terminate();
  }
}

export async function compressImageDataUrl(
  dataUrl: string,
  quality = 0.65,
  maxWidth = 1400,
  outputMime: 'image/jpeg' | 'image/webp' = 'image/jpeg'
): Promise<{ blob: Blob; dataUrl: string; width: number; height: number }> {
  const img = new Image();
  img.src = dataUrl;
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('Image load failed'));
  });

  const ratio = img.width > maxWidth ? maxWidth / img.width : 1;
  const w = Math.max(1, Math.round(img.width * ratio));
  const h = Math.max(1, Math.round(img.height * ratio));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
  }

  const outDataUrl = canvas.toDataURL(outputMime, quality);
  const blob = await (await fetch(outDataUrl)).blob();
  return { blob, dataUrl: outDataUrl, width: w, height: h };
}

export async function createDocxBlob(title: string, bodyText: string): Promise<Blob> {
  const lines = bodyText.split(/\r?\n/).filter((l) => l.trim().length > 0);
  const doc = new Document({
    sections: [
      {
        children: [
          new Paragraph({
            heading: HeadingLevel.HEADING_1,
            bidirectional: /[\u0600-\u06FF]/.test(title),
            children: [new TextRun({ text: title || 'Document', bold: true, size: 32 })],
          }),
          ...(lines.length > 0 ? lines : ['']).map(
            (line) =>
              new Paragraph({
                bidirectional: /[\u0600-\u06FF]/.test(line),
                children: [new TextRun({ text: line, size: 24 })],
              })
          ),
        ],
      },
    ],
  });
  return await Packer.toBlob(doc);
}

export async function convertContentToFormat(options: {
  title: string;
  text: string;
  html?: string;
  imageDataUrl?: string;
  pdfBase64?: string;
  targetFormat: SupportedFormat;
}): Promise<{ blob: Blob; filename: string }> {
  const baseName = (options.title || 'document').replace(/[\\/:*?"<>|]/g, '_');
  const fmt = options.targetFormat;

  if (fmt === 'txt') {
    return {
      blob: new Blob([`${options.title}\n\n${options.text}`], { type: 'text/plain;charset=utf-8' }),
      filename: `${baseName}.txt`,
    };
  }

  if (fmt === 'md') {
    return {
      blob: new Blob([`# ${options.title}\n\n${options.text}`], { type: 'text/markdown;charset=utf-8' }),
      filename: `${baseName}.md`,
    };
  }

  if (fmt === 'html') {
    const dir = /[\u0600-\u06FF]/.test(options.text + options.title) ? 'rtl' : 'ltr';
    const html = `<!doctype html>
<html lang="${dir === 'rtl' ? 'ar' : 'en'}" dir="${dir}">
<head><meta charset="utf-8"><title>${options.title}</title>
<style>body{font-family:Cairo,Arial,sans-serif;max-width:820px;margin:2rem auto;padding:1rem;line-height:1.8;color:#0f172a}</style>
</head>
<body><h1>${options.title}</h1>${options.html || `<p>${options.text.replace(/\n/g, '<br/>')}</p>`}</body>
</html>`;
    return {
      blob: new Blob([html], { type: 'text/html;charset=utf-8' }),
      filename: `${baseName}.html`,
    };
  }

  if (fmt === 'docx') {
    const blob = await createDocxBlob(options.title, options.text);
    return { blob, filename: `${baseName}.docx` };
  }

  if (fmt === 'svg') {
    const escapedTitle = options.title.replace(/[<>&]/g, '');
    const lines = options.text.split(/\n/).slice(0, 18);
    const tspans = lines
      .map(
        (l, idx) =>
          `<text x="32" y="${96 + idx * 26}" font-size="15" fill="#1e293b" font-family="Cairo, Arial, sans-serif">${l
            .slice(0, 80)
            .replace(/[<>&]/g, '')}</text>`
      )
      .join('\n');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="${Math.max(320, 140 + lines.length * 26)}">
  <rect width="100%" height="100%" fill="#ffffff"/>
  <text x="32" y="50" font-size="22" font-weight="bold" fill="#0f172a" font-family="Cairo, Arial, sans-serif">${escapedTitle}</text>
  <line x1="32" y1="66" x2="768" y2="66" stroke="#f59e0b" stroke-width="3"/>
  ${tspans}
</svg>`;
    return {
      blob: new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }),
      filename: `${baseName}.svg`,
    };
  }

  if (fmt === 'eps') {
    const safeLines = options.text
      .replace(/[^\x20-\x7E\n]/g, ' ')
      .split('\n')
      .slice(0, 20);
    const psBody = safeLines
      .map((l, i) => `40 ${720 - i * 24} moveto (${l.replace(/[()\\]/g, '')}) show`)
      .join('\n');
    const eps = `%!PS-Adobe-3.0 EPSF-3.0
%%BoundingBox: 0 0 600 800
%%Title: ${baseName}
/Helvetica findfont 14 scalefont setfont
0.06 0.09 0.16 setrgbcolor
40 760 moveto (${baseName.replace(/[^\x20-\x7E]/g, 'Doc')}) show
${psBody}
showpage
%%EOF`;
    return {
      blob: new Blob([eps], { type: 'application/postscript' }),
      filename: `${baseName}.eps`,
    };
  }

  if (fmt === 'png' || fmt === 'jpeg') {
    const mime = fmt === 'png' ? 'image/png' : 'image/jpeg';
    if (options.imageDataUrl) {
      const img = new Image();
      img.src = options.imageDataUrl;
      await new Promise<void>((res) => {
        img.onload = () => res();
        img.onerror = () => res();
      });
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(400, img.width || 800);
      canvas.height = Math.max(300, img.height || 600);
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      }
      const url = canvas.toDataURL(mime, 0.92);
      const blob = await (await fetch(url)).blob();
      return { blob, filename: `${baseName}.${fmt === 'jpeg' ? 'jpg' : 'png'}` };
    }

    const canvas = document.createElement('canvas');
    canvas.width = 900;
    canvas.height = 1100;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      const isRtl = /[\u0600-\u06FF]/.test(options.title + options.text);
      ctx.direction = isRtl ? 'rtl' : 'ltr';
      ctx.textAlign = isRtl ? 'right' : 'left';
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 28px Cairo, Arial, sans-serif';
      ctx.fillText(options.title, isRtl ? 850 : 50, 70);
      ctx.fillStyle = '#334155';
      ctx.font = '18px Cairo, Arial, sans-serif';
      const lines = options.text.split(/\n/);
      let y = 125;
      for (const l of lines) {
        if (y > 1050) break;
        ctx.fillText(l.slice(0, 75), isRtl ? 850 : 50, y);
        y += 30;
      }
    }
    const url = canvas.toDataURL(mime, 0.92);
    const blob = await (await fetch(url)).blob();
    return { blob, filename: `${baseName}.${fmt === 'jpeg' ? 'jpg' : 'png'}` };
  }

  if (fmt === 'zip') {
    const zip = new JSZip();
    zip.file(`${baseName}.txt`, `${options.title}\n\n${options.text}`);
    const docxBlob = await createDocxBlob(options.title, options.text);
    zip.file(`${baseName}.docx`, docxBlob);
    if (options.pdfBase64) {
      zip.file(`${baseName}.pdf`, base64ToUint8(options.pdfBase64));
    }
    const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 9 } });
    return { blob, filename: `${baseName}.zip` };
  }

  // Default: PDF
  if (options.pdfBase64) {
    return {
      blob: new Blob([base64ToUint8(options.pdfBase64).buffer as ArrayBuffer], { type: 'application/pdf' }),
      filename: `${baseName}.pdf`,
    };
  }

  const pdfDoc = await PDFDocument.create();
  const canvas = document.createElement('canvas');
  canvas.width = 1190;
  canvas.height = 1684;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    if (options.imageDataUrl) {
      const img = new Image();
      img.src = options.imageDataUrl;
      await new Promise<void>((res) => {
        img.onload = () => res();
        img.onerror = () => res();
      });
      const scale = Math.min(1080 / Math.max(1, img.width), 1400 / Math.max(1, img.height));
      ctx.drawImage(img, 55, 110, img.width * scale, img.height * scale);
    } else {
      const isRtl = /[\u0600-\u06FF]/.test(options.title + options.text);
      ctx.direction = isRtl ? 'rtl' : 'ltr';
      ctx.textAlign = isRtl ? 'right' : 'left';
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 38px Cairo, Arial, sans-serif';
      ctx.fillText(options.title, isRtl ? 1120 : 70, 95);
      ctx.font = '26px Cairo, Arial, sans-serif';
      ctx.fillStyle = '#1e293b';
      let y = 165;
      for (const line of options.text.split('\n')) {
        if (y > 1600) break;
        ctx.fillText(line.slice(0, 80), isRtl ? 1120 : 70, y);
        y += 42;
      }
    }
  }
  const jpgUrl = canvas.toDataURL('image/jpeg', 0.92);
  const jpgBytes = base64ToUint8(jpgUrl);
  const embedded = await pdfDoc.embedJpg(jpgBytes);
  const page = pdfDoc.addPage([595, 842]);
  page.drawImage(embedded, { x: 0, y: 0, width: 595, height: 842 });
  const pdfBytes = await pdfDoc.save();
  return {
    blob: new Blob([pdfBytes.buffer as ArrayBuffer], { type: 'application/pdf' }),
    filename: `${baseName}.pdf`,
  };
}

export async function zipMultipleFiles(files: { name: string; data: Blob | Uint8Array | string }[]): Promise<Blob> {
  const zip = new JSZip();
  for (const f of files) {
    zip.file(f.name, f.data);
  }
  return await zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: { level: 9 },
  });
}
