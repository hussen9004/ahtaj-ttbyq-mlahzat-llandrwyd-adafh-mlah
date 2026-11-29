import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlignLeft,
  AlignRight,
  ArrowRight,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  FilePlus2,
  Languages,
  Layers,
  Loader2,
  Maximize2,
  Minimize2,
  Minus,
  Palette,
  Printer,
  RotateCcw,
  Save,
  Share2,
  SpellCheck,
  Trash2,
  Type,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { NoteItem, PdfOverlayAnnotation } from '../utils/pdfTools';
import {
  compressPdfBytes,
  inspectAndRenderPdf,
  modifyPdfDocument,
  RenderedPdfPage,
} from '../utils/pdfTools';
import { ALL_FONTS, base64ToUint8, downloadBlob, uint8ToBase64 } from '../utils/helpers';
import { convertContentToFormat, SupportedFormat } from '../utils/fileConverter';
import { applyAllSpellFixes, translateText } from '../utils/spellAndTranslate';

// Re-export type for external use
export type { PdfOverlayAnnotation };

interface PdfStudioProps {
  note: NoteItem;
  onSave: (updated: NoteItem) => void;
  onClose: () => void;
  onNotify: (msg: string) => void;
}

interface PendingAnnotation {
  id: string;
  pageIndex: number;
  text: string;
  xPercent: number;
  yPercent: number;
  fontSize: number;
  color: string;
  fontFamily: string;
  underlineRect: boolean;
  lineStyle: 'none' | 'solid' | 'dashed';
  numbered: boolean;
  direction: 'rtl' | 'ltr';
}

const TEXT_COLORS_PDF = [
  '#0f172a', '#1e293b', '#fbbf24', '#f59e0b', '#10b981', '#3b82f6',
  '#8b5cf6', '#ec4899', '#ef4444', '#f97316', '#ffffff',
];

export const PdfStudio: React.FC<PdfStudioProps> = ({ note, onSave, onClose, onNotify }) => {
  const [pages, setPages] = useState<RenderedPdfPage[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentPage, setCurrentPage] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [layout, setLayout] = useState<'scroll' | 'side-by-side'>('scroll');
  const [pendingAnnotations, setPendingAnnotations] = useState<PendingAnnotation[]>([]);
  const [addingAnnotation, setAddingAnnotation] = useState(false);
  const [annotText, setAnnotText] = useState('');
  const [annotFontSize, setAnnotFontSize] = useState(14);
  const [annotColor, setAnnotColor] = useState('#0f172a');
  const [annotFont, setAnnotFont] = useState("'Cairo', sans-serif");
  const [annotUnderline, setAnnotUnderline] = useState(false);
  const [annotLineStyle, setAnnotLineStyle] = useState<'none' | 'solid' | 'dashed'>('none');
  const [annotNumbered, setAnnotNumbered] = useState(false);
  const [annotDir, setAnnotDir] = useState<'rtl' | 'ltr'>('rtl');
  const [saving, setSaving] = useState(false);
  const [compressing, setCompressing] = useState(false);
  const [exporting, setExporting] = useState<SupportedFormat | null>(null);
  const [pagesToDelete, setPagesToDelete] = useState<number[]>([]);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [showExportPanel, setShowExportPanel] = useState(false);
  const [showSpellTranslate, setShowSpellTranslate] = useState<'spell' | 'translate' | null>(null);
  const [translateDir, setTranslateDir] = useState<'ar-en' | 'en-ar'>('ar-en');
  const [translatedText, setTranslatedText] = useState('');
  const [translating, setTranslating] = useState(false);
  const [pdfBytes, setPdfBytes] = useState<Uint8Array | null>(null);
  const thumbnailsRef = useRef<HTMLDivElement>(null);

  const extractedFullText = pages.map((p) => p.extractedText).join('\n\n');

  useEffect(() => {
    if (!note.pdfBase64) {
      onNotify('لا يوجد محتوى PDF في هذه الملاحظة');
      return;
    }
    const bytes = base64ToUint8(note.pdfBase64);
    setPdfBytes(bytes);
    setLoading(true);
    inspectAndRenderPdf(bytes, 1.4)
      .then((res) => {
        setPages(res.pages);
        setLoading(false);
      })
      .catch(() => {
        onNotify('تعذر تحميل ملف PDF');
        setLoading(false);
      });
  }, [note.pdfBase64]);

  const scrollToPage = useCallback((idx: number) => {
    setCurrentPage(idx);
    document.getElementById(`pdf-page-${idx}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    // Scroll thumbnail strip
    thumbnailsRef.current?.children[idx]?.scrollIntoView({ behavior: 'smooth', inline: 'center' });
  }, []);

  const handlePageCanvasClick = (e: React.MouseEvent<HTMLDivElement>, pageIndex: number) => {
    if (!addingAnnotation) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const xPercent = ((e.clientX - rect.left) / rect.width) * 100;
    const yPercent = ((e.clientY - rect.top) / rect.height) * 100;

    if (!annotText.trim()) {
      onNotify('اكتب النص الذي تريد إضافته أولاً');
      return;
    }

    const ann: PendingAnnotation = {
      id: `ann_${Date.now()}`,
      pageIndex,
      text: annotText,
      xPercent,
      yPercent,
      fontSize: annotFontSize,
      color: annotColor,
      fontFamily: annotFont,
      underlineRect: annotUnderline,
      lineStyle: annotLineStyle,
      numbered: annotNumbered,
      direction: annotDir,
    };
    setPendingAnnotations((prev) => [...prev, ann]);
    setAnnotText('');
    setAddingAnnotation(false);
    onNotify('تم تعيين موضع التعليق — احفظ لتطبيقه على الـ PDF');
  };

  const handleSaveWithAnnotations = async () => {
    if (!pdfBytes) return;
    setSaving(true);
    try {
      const annotations: PdfOverlayAnnotation[] = pendingAnnotations.map((a) => ({
        pageIndex: a.pageIndex,
        text: a.text,
        xPercent: a.xPercent,
        yPercent: a.yPercent,
        fontSize: a.fontSize,
        color: a.color,
        fontFamily: a.fontFamily,
        underlineRect: a.underlineRect,
        lineStyle: a.lineStyle,
        numbered: a.numbered,
        direction: a.direction,
      }));

      const modified = await modifyPdfDocument(pdfBytes, { annotations });
      const newBase64 = uint8ToBase64(modified);

      // Re-render
      const reRendered = await inspectAndRenderPdf(modified, 1.4);
      setPages(reRendered.pages);
      setPdfBytes(modified);
      setPendingAnnotations([]);

      const updated: NoteItem = {
        ...note,
        pdfBase64: newBase64,
        pdfPageCount: reRendered.pageCount,
        updatedAt: Date.now(),
      };
      onSave(updated);
      onNotify('تم حفظ التعديلات على الـ PDF ✅');
    } catch (err) {
      onNotify('خطأ أثناء الحفظ: ' + (err instanceof Error ? err.message : ''));
    } finally {
      setSaving(false);
    }
  };

  const handleAddBlankPage = async () => {
    if (!pdfBytes) return;
    const modified = await modifyPdfDocument(pdfBytes, { addBlankPages: 1, addLinedPages: true });
    const reRendered = await inspectAndRenderPdf(modified, 1.4);
    setPages(reRendered.pages);
    setPdfBytes(modified);
    onNotify('تمت إضافة صفحة مسطرة جديدة');
  };

  const handleDeletePages = async () => {
    if (!pdfBytes || pagesToDelete.length === 0) return;
    if (pages.length - pagesToDelete.length < 1) {
      onNotify('يجب أن تبقى صفحة واحدة على الأقل');
      return;
    }
    const modified = await modifyPdfDocument(pdfBytes, { deletePageIndices: pagesToDelete });
    const reRendered = await inspectAndRenderPdf(modified, 1.4);
    setPages(reRendered.pages);
    setPdfBytes(modified);
    setPagesToDelete([]);
    setShowDeleteModal(false);

    const updated: NoteItem = {
      ...note,
      pdfBase64: uint8ToBase64(modified),
      pdfPageCount: reRendered.pageCount,
      updatedAt: Date.now(),
    };
    onSave(updated);
    onNotify(`تم حذف ${pagesToDelete.length} صفحة`);
  };

  const handleCompress = async () => {
    if (!pdfBytes) return;
    setCompressing(true);
    try {
      const compressed = await compressPdfBytes(pdfBytes, 0.6, 1.1);
      const blob = new Blob([compressed.buffer as ArrayBuffer], { type: 'application/pdf' });
      downloadBlob(blob, `${note.title || 'document'}_compressed.pdf`);
      onNotify(`تم ضغط الـ PDF وتحميله ✅ (من ${(pdfBytes.length / 1024).toFixed(0)}KB إلى ${(compressed.length / 1024).toFixed(0)}KB)`);
    } finally {
      setCompressing(false);
    }
  };

  const handleExport = async (fmt: SupportedFormat) => {
    setExporting(fmt);
    try {
      const { blob, filename } = await convertContentToFormat({
        title: note.title,
        text: extractedFullText,
        pdfBase64: note.pdfBase64,
        targetFormat: fmt,
      });
      downloadBlob(blob, filename);
      onNotify(`تم تحويل الـ PDF إلى ${fmt.toUpperCase()} وحفظه ✅`);
    } finally {
      setExporting(null);
    }
  };

  const handleShare = async () => {
    if (!pdfBytes) return;
    const blob = new Blob([pdfBytes.buffer as ArrayBuffer], { type: 'application/pdf' });
    if (navigator.share) {
      try {
        const file = new File([blob], `${note.title || 'document'}.pdf`, { type: 'application/pdf' });
        if (navigator.canShare?.({ files: [file] })) {
          await navigator.share({ files: [file], title: note.title });
          return;
        }
      } catch { /* continue */ }
    }
    downloadBlob(blob, `${note.title || 'document'}.pdf`);
    onNotify('تم تحميل ملف PDF');
  };

  const handleRunTranslate = async () => {
    setTranslating(true);
    const [from, to] = translateDir === 'ar-en' ? (['ar', 'en'] as const) : (['en', 'ar'] as const);
    const res = await translateText(extractedFullText.slice(0, 800), from, to);
    setTranslatedText(res.translated);
    setTranslating(false);
  };

  const handlePrint = () => window.print();

  const renderPage = (page: RenderedPdfPage, idx: number) => {
    const pageAnnotations = pendingAnnotations.filter((a) => a.pageIndex === idx);
    return (
      <div key={page.pageNumber} id={`pdf-page-${idx}`} className="relative mx-auto">
        <div
          style={{ width: page.width * zoom, position: 'relative' }}
          className={`mx-auto cursor-${addingAnnotation ? 'crosshair' : 'default'}`}
          onClick={(e) => handlePageCanvasClick(e, idx)}
        >
          <img
            src={page.dataUrl}
            alt={`صفحة ${page.pageNumber}`}
            style={{ width: page.width * zoom, height: page.height * zoom }}
            className="rounded-lg shadow-xl block"
            draggable={false}
          />

          {/* Overlay for pending annotations */}
          {pageAnnotations.map((ann) => (
            <div
              key={ann.id}
              style={{
                position: 'absolute',
                left: `${ann.xPercent}%`,
                top: `${ann.yPercent}%`,
                transform: 'translate(-50%, -50%)',
                fontSize: ann.fontSize * zoom,
                color: ann.color,
                fontFamily: ann.fontFamily,
                direction: ann.direction,
                pointerEvents: 'none',
                whiteSpace: 'pre-wrap',
                textAlign: ann.direction === 'rtl' ? 'right' : 'left',
                background: 'rgba(255,255,255,0.75)',
                borderRadius: 4,
                padding: '2px 4px',
                maxWidth: '70%',
              }}
            >
              {ann.text}
              <button
                type="button"
                style={{ pointerEvents: 'auto', fontSize: 10, marginInlineStart: 4 }}
                onClick={(e) => {
                  e.stopPropagation();
                  setPendingAnnotations((prev) => prev.filter((a) => a.id !== ann.id));
                }}
                className="text-rose-500 ml-1"
              >
                ✕
              </button>
            </div>
          ))}

          {/* Page number badge */}
          <div className="absolute bottom-2 right-2 bg-slate-900/80 text-white text-xs px-2 py-0.5 rounded-full">
            {page.pageNumber} / {pages.length}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-40 bg-slate-950 flex flex-col overflow-hidden">
      {/* Top Toolbar */}
      <header className="no-print bg-slate-900 border-b border-slate-700 px-3 py-2 flex items-center gap-1.5 overflow-x-auto shrink-0">
        <button onClick={onClose} className="p-2 rounded-xl bg-slate-800 text-slate-200 hover:bg-slate-700 shrink-0">
          <ArrowRight className="w-5 h-5" />
        </button>

        <span className="text-sm font-bold text-amber-400 mr-1 truncate max-w-[140px] shrink-0">
          {note.title}
        </span>

        <div className="w-px h-6 bg-slate-700 mx-1 shrink-0" />

        {/* Annotation Mode */}
        <button
          type="button"
          onClick={() => setAddingAnnotation((v) => !v)}
          className={`flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap ${
            addingAnnotation ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-200'
          }`}
        >
          <Type className="w-3.5 h-3.5" />
          {addingAnnotation ? 'انقر موضع التعليق ↓' : 'إضافة نص'}
        </button>

        {/* Add page */}
        <button
          type="button"
          onClick={handleAddBlankPage}
          className="flex items-center gap-1 px-2 py-1.5 rounded-xl text-xs bg-slate-800 text-slate-200 whitespace-nowrap"
        >
          <FilePlus2 className="w-3.5 h-3.5" />
          إضافة صفحة
        </button>

        {/* Delete pages */}
        <button
          type="button"
          onClick={() => { setPagesToDelete([]); setShowDeleteModal(true); }}
          className="flex items-center gap-1 px-2 py-1.5 rounded-xl text-xs bg-slate-800 text-rose-300 whitespace-nowrap"
        >
          <Trash2 className="w-3.5 h-3.5" />
          حذف صفحة
        </button>

        {/* Layout toggle */}
        <button
          type="button"
          onClick={() => setLayout((l) => l === 'scroll' ? 'side-by-side' : 'scroll')}
          className="flex items-center gap-1 px-2 py-1.5 rounded-xl text-xs bg-slate-800 text-slate-200 whitespace-nowrap"
          title="تبديل اتجاه العرض"
        >
          {layout === 'scroll' ? <AlignLeft className="w-3.5 h-3.5" /> : <AlignRight className="w-3.5 h-3.5" />}
          {layout === 'scroll' ? 'عرض جانبي' : 'عرض عمودي'}
        </button>

        {/* Zoom */}
        <button onClick={() => setZoom((z) => Math.max(0.4, z - 0.15))} className="p-1.5 rounded-lg bg-slate-800 text-slate-200"><ZoomOut className="w-4 h-4" /></button>
        <span className="text-xs text-slate-300 w-10 text-center">{Math.round(zoom * 100)}%</span>
        <button onClick={() => setZoom((z) => Math.min(3, z + 0.15))} className="p-1.5 rounded-lg bg-slate-800 text-slate-200"><ZoomIn className="w-4 h-4" /></button>
        <button onClick={() => setZoom(1)} className="p-1.5 rounded-lg bg-slate-800 text-slate-300" title="إعادة تعيين">
          <RotateCcw className="w-3.5 h-3.5" />
        </button>

        <div className="w-px h-6 bg-slate-700 mx-1 shrink-0" />

        {/* Spell / Translate */}
        <button
          type="button"
          onClick={() => setShowSpellTranslate('spell')}
          className="flex items-center gap-1 px-2 py-1.5 rounded-xl text-xs bg-slate-800 text-amber-300 whitespace-nowrap"
        >
          <SpellCheck className="w-3.5 h-3.5" />
          تدقيق
        </button>
        <button
          type="button"
          onClick={() => setShowSpellTranslate('translate')}
          className="flex items-center gap-1 px-2 py-1.5 rounded-xl text-xs bg-slate-800 text-cyan-300 whitespace-nowrap"
        >
          <Languages className="w-3.5 h-3.5" />
          ترجمة
        </button>

        <div className="w-px h-6 bg-slate-700 mx-1 shrink-0" />

        {/* Save with annotations */}
        {pendingAnnotations.length > 0 && (
          <button
            type="button"
            onClick={handleSaveWithAnnotations}
            disabled={saving}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs bg-emerald-500 text-slate-950 font-bold whitespace-nowrap"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            حفظ ({pendingAnnotations.length} تعليق)
          </button>
        )}

        {/* Compress */}
        <button
          type="button"
          onClick={handleCompress}
          disabled={compressing}
          className="flex items-center gap-1 px-2 py-1.5 rounded-xl text-xs bg-slate-800 text-violet-300 whitespace-nowrap"
        >
          {compressing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Layers className="w-3.5 h-3.5" />}
          ضغط
        </button>

        {/* Export */}
        <button
          type="button"
          onClick={() => setShowExportPanel((v) => !v)}
          className={`flex items-center gap-1 px-2 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap ${
            showExportPanel ? 'bg-indigo-500 text-white' : 'bg-slate-800 text-indigo-300'
          }`}
        >
          <Download className="w-3.5 h-3.5" />
          تحويل
        </button>

        {/* Share */}
        <button
          type="button"
          onClick={handleShare}
          className="flex items-center gap-1 px-2 py-1.5 rounded-xl text-xs bg-slate-800 text-slate-200 whitespace-nowrap"
        >
          <Share2 className="w-3.5 h-3.5" />
          مشاركة
        </button>

        {/* Print */}
        <button
          type="button"
          onClick={handlePrint}
          className="p-1.5 rounded-lg bg-slate-800 text-slate-200"
        >
          <Printer className="w-4 h-4" />
        </button>
      </header>

      {/* Annotation Input Bar */}
      {addingAnnotation && (
        <div className="no-print bg-amber-900/30 border-b border-amber-500/40 px-3 py-2 flex flex-wrap items-center gap-2 text-xs shrink-0">
          <input
            type="text"
            value={annotText}
            onChange={(e) => setAnnotText(e.target.value)}
            placeholder="اكتب النص الذي تريد إضافته فوق الـ PDF ثم انقر موضعه..."
            dir="auto"
            className="flex-1 min-w-48 bg-slate-900 border border-amber-500/40 rounded-xl px-3 py-2 text-slate-100 focus:outline-none focus:border-amber-400 text-sm"
          />
          <select
            value={annotFont}
            onChange={(e) => setAnnotFont(e.target.value)}
            className="bg-slate-800 text-slate-200 rounded-xl px-2 py-2 border border-slate-700"
          >
            {ALL_FONTS.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
          </select>
          <select
            value={annotFontSize}
            onChange={(e) => setAnnotFontSize(Number(e.target.value))}
            className="bg-slate-800 text-slate-200 rounded-xl px-2 py-2 border border-slate-700 w-20"
          >
            {[10, 12, 14, 16, 18, 20, 24, 28, 32].map((s) => <option key={s}>{s}</option>)}
          </select>
          <div className="flex items-center gap-1">
            {TEXT_COLORS_PDF.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setAnnotColor(c)}
                className={`w-5 h-5 rounded-full border-2 ${annotColor === c ? 'border-amber-400 scale-125' : 'border-slate-600'}`}
                style={{ backgroundColor: c }}
              />
            ))}
          </div>
          <button
            type="button"
            onClick={() => setAnnotUnderline((v) => !v)}
            className={`px-2 py-1 rounded-lg font-bold ${annotUnderline ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-300'}`}
          >
            مستطيل تحت النص
          </button>
          <button
            type="button"
            onClick={() => setAnnotNumbered((v) => !v)}
            className={`px-2 py-1 rounded-lg ${annotNumbered ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-300'}`}
          >
            ترقيم
          </button>
          <select
            value={annotLineStyle}
            onChange={(e) => setAnnotLineStyle(e.target.value as 'none' | 'solid' | 'dashed')}
            className="bg-slate-800 text-slate-200 rounded-xl px-2 py-2 border border-slate-700"
          >
            <option value="none">بدون سطر</option>
            <option value="solid">سطر كامل</option>
            <option value="dashed">سطر متقطع</option>
          </select>
          <button
            type="button"
            onClick={() => setAnnotDir((d) => d === 'rtl' ? 'ltr' : 'rtl')}
            className="px-2 py-1 rounded-lg bg-slate-800 text-cyan-300 font-bold"
          >
            {annotDir === 'rtl' ? 'عربي RTL' : 'EN LTR'}
          </button>
          <button
            type="button"
            onClick={() => setAddingAnnotation(false)}
            className="p-1.5 rounded-lg bg-rose-500/20 text-rose-300"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Export Panel */}
      {showExportPanel && (
        <div className="no-print bg-indigo-950/60 border-b border-indigo-500/30 px-3 py-2 flex flex-wrap gap-2 text-xs shrink-0">
          <span className="text-indigo-300 font-bold py-1">تحويل الـ PDF إلى:</span>
          {(['docx', 'png', 'jpeg', 'txt', 'html', 'md', 'svg', 'eps', 'zip'] as SupportedFormat[]).map((fmt) => (
            <button
              key={fmt}
              type="button"
              disabled={exporting !== null}
              onClick={() => handleExport(fmt)}
              className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-indigo-500 hover:text-white text-slate-200 font-semibold transition"
            >
              {exporting === fmt ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : fmt.toUpperCase()}
            </button>
          ))}
          <button
            type="button"
            onClick={handleCompress}
            disabled={compressing}
            className="px-3 py-1.5 rounded-xl bg-violet-700/40 text-violet-200 font-semibold"
          >
            {compressing ? 'جاري الضغط...' : 'ضغط الحجم'}
          </button>
        </div>
      )}

      {/* Main Canvas Area */}
      <div className="flex flex-1 overflow-hidden">
        {/* Thumbnail Strip (left) */}
        <div
          ref={thumbnailsRef}
          className="hidden sm:flex flex-col gap-2 p-2 w-24 overflow-y-auto bg-slate-900 border-r border-slate-800 shrink-0"
        >
          {pages.map((p, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => scrollToPage(idx)}
              className={`relative rounded-xl overflow-hidden border-2 transition ${
                currentPage === idx ? 'border-amber-400 shadow-amber-400/40 shadow-md' : 'border-transparent hover:border-slate-500'
              }`}
            >
              <img src={p.dataUrl} alt={`${idx + 1}`} className="w-full" />
              <span className="absolute bottom-0 left-0 right-0 text-center bg-slate-950/70 text-white text-[9px] py-0.5">
                {idx + 1}
              </span>
            </button>
          ))}
        </div>

        {/* Page Viewer */}
        <div className="flex-1 overflow-y-auto bg-slate-800/50 p-4">
          {loading && (
            <div className="flex flex-col items-center justify-center h-full gap-4 text-amber-400">
              <Loader2 className="w-12 h-12 animate-spin" />
              <p className="text-sm font-medium">جاري تحميل ملف PDF...</p>
            </div>
          )}

          {!loading && pages.length === 0 && (
            <div className="flex items-center justify-center h-full text-slate-400">
              لم يتم العثور على صفحات في الملف
            </div>
          )}

          {!loading && pages.length > 0 && (
            <div
              className={`space-y-6 ${
                layout === 'side-by-side'
                  ? 'grid grid-cols-2 gap-4 space-y-0'
                  : ''
              }`}
              onScroll={(e) => {
                // Update current page based on scroll position
                const container = e.currentTarget;
                for (let i = 0; i < pages.length; i++) {
                  const el = document.getElementById(`pdf-page-${i}`);
                  if (el) {
                    const rect = el.getBoundingClientRect();
                    if (rect.top >= 0 && rect.top < window.innerHeight / 2) {
                      setCurrentPage(i);
                      break;
                    }
                  }
                }
              }}
            >
              {pages.map((p, idx) => renderPage(p, idx))}
            </div>
          )}
        </div>

        {/* Page Navigation (right side on mobile, top on small screens) */}
        <div className="hidden lg:flex flex-col items-center justify-center gap-2 px-2 bg-slate-900 border-l border-slate-800 shrink-0">
          <button
            onClick={() => scrollToPage(Math.max(0, currentPage - 1))}
            disabled={currentPage === 0}
            className="p-2 rounded-xl bg-slate-800 disabled:opacity-30"
          >
            <ChevronLeft className="w-5 h-5 text-slate-300" />
          </button>
          <span className="text-xs text-slate-400 text-center">
            {currentPage + 1}<br />/&nbsp;{pages.length}
          </span>
          <button
            onClick={() => scrollToPage(Math.min(pages.length - 1, currentPage + 1))}
            disabled={currentPage >= pages.length - 1}
            className="p-2 rounded-xl bg-slate-800 disabled:opacity-30"
          >
            <ChevronRight className="w-5 h-5 text-slate-300" />
          </button>
        </div>
      </div>

      {/* Mobile page navigation bar */}
      <div className="sm:hidden no-print flex items-center justify-between px-4 py-2 bg-slate-900 border-t border-slate-700 shrink-0">
        <button
          onClick={() => scrollToPage(Math.max(0, currentPage - 1))}
          disabled={currentPage === 0}
          className="p-2 rounded-xl bg-slate-800 disabled:opacity-30"
        >
          <ChevronRight className="w-5 h-5 text-slate-300" />
        </button>
        <span className="text-xs text-slate-300">صفحة {currentPage + 1} من {pages.length}</span>
        <button
          onClick={() => scrollToPage(Math.min(pages.length - 1, currentPage + 1))}
          disabled={currentPage >= pages.length - 1}
          className="p-2 rounded-xl bg-slate-800 disabled:opacity-30"
        >
          <ChevronLeft className="w-5 h-5 text-slate-300" />
        </button>
      </div>

      {/* Delete Pages Modal */}
      {showDeleteModal && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-slate-900 border border-slate-700 rounded-3xl p-5 space-y-4">
            <h3 className="font-bold text-rose-300">حذف صفحة أو أكثر</h3>
            <div className="max-h-64 overflow-y-auto space-y-2">
              {pages.map((p, idx) => (
                <label key={idx} className="flex items-center gap-3 p-2.5 rounded-xl bg-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pagesToDelete.includes(idx)}
                    onChange={(e) =>
                      setPagesToDelete((prev) =>
                        e.target.checked ? [...prev, idx] : prev.filter((i) => i !== idx)
                      )
                    }
                    className="w-4 h-4 accent-rose-500"
                  />
                  <img src={p.dataUrl} alt="" className="w-10 h-14 object-cover rounded" />
                  <span className="text-sm text-slate-200">صفحة {idx + 1}</span>
                </label>
              ))}
            </div>
            <div className="flex gap-2">
              <button onClick={() => setShowDeleteModal(false)} className="flex-1 py-2.5 rounded-xl bg-slate-800 text-slate-300 text-sm">إلغاء</button>
              <button
                onClick={handleDeletePages}
                className="flex-1 py-2.5 rounded-xl bg-rose-500 text-white font-bold text-sm"
              >
                حذف ({pagesToDelete.length})
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Spell / Translate Panel */}
      {showSpellTranslate && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-end sm:items-center justify-center p-4">
          <div className="w-full max-w-lg bg-slate-900 border border-slate-700 rounded-3xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-amber-400">
                {showSpellTranslate === 'spell' ? '✏️ تدقيق نص الـ PDF' : '🌐 ترجمة نص الـ PDF'}
              </h3>
              <button onClick={() => setShowSpellTranslate(null)} className="p-1 text-slate-400"><X className="w-5 h-5" /></button>
            </div>

            {showSpellTranslate === 'spell' && (
              <div className="space-y-3">
                <p className="text-xs text-slate-400">النص المستخرج من الـ PDF (للمراجعة):</p>
                <div className="bg-slate-950 rounded-xl p-3 max-h-48 overflow-y-auto text-sm text-slate-300" dir="auto">
                  {extractedFullText || '(لا يوجد نص قابل للاستخراج في هذا الـ PDF)'}
                </div>
                {extractedFullText && (
                  <button
                    type="button"
                    onClick={() => {
                      const fixed = applyAllSpellFixes(extractedFullText);
                      onNotify('تم تطبيق تصحيحات الإملاء — يمكنك إضافة النص كتعليق');
                      setAnnotText(fixed.slice(0, 300));
                      setAddingAnnotation(true);
                      setShowSpellTranslate(null);
                    }}
                    className="w-full py-2.5 rounded-xl bg-emerald-500 text-slate-950 font-bold text-sm"
                  >
                    تصحيح الأخطاء الشائعة وإضافة كتعليق
                  </button>
                )}
              </div>
            )}

            {showSpellTranslate === 'translate' && (
              <div className="space-y-3">
                <div className="flex gap-2">
                  {(['ar-en', 'en-ar'] as const).map((dir) => (
                    <button
                      key={dir}
                      type="button"
                      onClick={() => setTranslateDir(dir)}
                      className={`flex-1 py-2 rounded-xl text-xs font-bold ${
                        translateDir === dir ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      {dir === 'ar-en' ? 'عربي → إنجليزي' : 'English → عربي'}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={handleRunTranslate}
                  disabled={translating || !extractedFullText}
                  className="w-full py-2.5 rounded-xl bg-cyan-500 text-slate-950 font-bold text-sm"
                >
                  {translating ? 'جاري الترجمة...' : 'ترجمة نص الـ PDF'}
                </button>
                {translatedText && (
                  <div className="space-y-2">
                    <textarea
                      readOnly
                      value={translatedText}
                      rows={4}
                      dir={translateDir === 'en-ar' ? 'rtl' : 'ltr'}
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl p-3 text-sm text-slate-200"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setAnnotText(translatedText.slice(0, 300));
                        setAddingAnnotation(true);
                        setShowSpellTranslate(null);
                      }}
                      className="w-full py-2 rounded-xl bg-emerald-500 text-slate-950 font-bold text-sm"
                    >
                      إضافة الترجمة كتعليق على الـ PDF
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
