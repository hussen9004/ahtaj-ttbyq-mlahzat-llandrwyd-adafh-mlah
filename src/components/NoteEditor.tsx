import React, { useEffect, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  ArrowRight,
  CalendarClock,
  Camera,
  Check,
  CheckSquare,
  Download,
  Eye,
  FilePlus2,
  Image as ImageIcon,
  Languages,
  List,
  ListOrdered,
  Lock,
  Mic,
  Minus,
  MoreHorizontal,
  Palette,
  Printer,
  Save,
  ScanText,
  Share2,
  Shapes,
  Sparkles,
  SpellCheck,
  Trash2,
  Type,
  Underline,
  Unlock,
  Volume2,
  X,
} from 'lucide-react';
import {
  AudioAttachment,
  CanvasShape,
  CardShape,
  ClipboardEntry,
  ImageAttachment,
  NoteItem,
  PaperStyle,
  ShapeKind,
  TitleShape,
} from '../types';
import {
  ALL_FONTS,
  CARD_COLORS,
  detectTextDirection,
  downloadBlob,
  formatDateTime,
  uid,
} from '../utils/helpers';
import { TitleBanner, TITLE_SHAPE_OPTIONS } from './TitleBanner';
import { SHAPE_PALETTE, ShapeOverlayLayer } from './ShapeOverlayLayer';
import { CameraAndVoiceModal } from './CameraAndVoiceModal';
import { applyAllSpellFixes, checkSpelling, translateText } from '../utils/spellAndTranslate';
import { convertContentToFormat, runOcrOnImageDataUrl, SupportedFormat } from '../utils/fileConverter';
import { createPdfFromNote } from '../utils/pdfTools';

interface NoteEditorProps {
  note: NoteItem;
  clipboard: ClipboardEntry[];
  onSave: (updated: NoteItem) => void;
  onDelete: (noteId: string) => void;
  onClose: () => void;
  onOpenLockSetup: (note: NoteItem) => void;
  onCopyToClipboard: (text: string) => void;
  onNotify: (msg: string) => void;
}

const TEXT_COLORS = ['#f8fafc', '#fbbf24', '#34d399', '#60a5fa', '#f472b6', '#f87171', '#c084fc', '#0f172a'];

const QUICK_KEYBOARD_CHIPS = [
  '📌 مهم:',
  '✅ تم الإنجاز',
  '⚠️ تنبيه:',
  '📅 الموعد:',
  '💡 فكرة:',
  '—',
  '•',
  '✓',
  '★',
  '←',
  '→',
  '﴾ ﴿',
];

export const NoteEditor: React.FC<NoteEditorProps> = ({
  note,
  clipboard,
  onSave,
  onDelete,
  onClose,
  onOpenLockSetup,
  onCopyToClipboard,
  onNotify,
}) => {
  const [draft, setDraft] = useState<NoteItem>(note);
  const [closing, setClosing] = useState(false);
  const editorRef = useRef<HTMLDivElement>(null);

  const [shapeMode, setShapeMode] = useState(false);
  const [selectedShapeId, setSelectedShapeId] = useState<string | null>(null);
  const [showDesignPanel, setShowDesignPanel] = useState(false);
  const [showShapePicker, setShowShapePicker] = useState(false);
  const [showPageDeleteModal, setShowPageDeleteModal] = useState(false);
  const [pagesToDelete, setPagesToDelete] = useState<string[]>([]);
  const [showToolsModal, setShowToolsModal] = useState<'spell' | 'translate' | 'export' | null>(null);
  const [captureModal, setCaptureModal] = useState<'camera' | 'voice' | 'speech' | null>(null);
  const [showQuickBar, setShowQuickBar] = useState(false);
  const [newTaskText, setNewTaskText] = useState('');

  // Spell & Translate state
  const [translateDir, setTranslateDir] = useState<'ar-en' | 'en-ar'>('ar-en');
  const [translatedText, setTranslatedText] = useState('');
  const [translateSource, setTranslateSource] = useState<string>('');
  const [translating, setTranslating] = useState(false);
  const [ocrRunningId, setOcrRunningId] = useState<string | null>(null);

  const currentPageIndex = Math.min(draft.activePageIndex, Math.max(0, draft.pages.length - 1));
  const currentPage = draft.pages[currentPageIndex] || draft.pages[0];

  // Sync HTML into contentEditable when switching pages or note
  useEffect(() => {
    if (editorRef.current && currentPage) {
      if (editorRef.current.innerHTML !== currentPage.htmlContent) {
        editorRef.current.innerHTML = currentPage.htmlContent || '';
      }
    }
  }, [draft.id, currentPageIndex]);

  const updateCurrentPage = (patch: Partial<typeof currentPage>) => {
    setDraft((prev) => {
      const nextPages = prev.pages.map((p, idx) =>
        idx === currentPageIndex ? { ...p, ...patch } : p
      );
      return { ...prev, pages: nextPages, updatedAt: Date.now() };
    });
  };

  const syncEditorHtml = () => {
    if (!editorRef.current) return;
    const html = editorRef.current.innerHTML;
    updateCurrentPage({ htmlContent: html });
  };

  const handleCloseWithAnimation = () => {
    syncEditorHtml();
    onSave({
      ...draft,
      pages: draft.pages.map((p, idx) =>
        idx === currentPageIndex && editorRef.current
          ? { ...p, htmlContent: editorRef.current.innerHTML }
          : p
      ),
      updatedAt: Date.now(),
    });
    setClosing(true);
    setTimeout(onClose, 250);
  };

  const handleManualSave = () => {
    const html = editorRef.current?.innerHTML ?? currentPage.htmlContent;
    const updated: NoteItem = {
      ...draft,
      pages: draft.pages.map((p, idx) =>
        idx === currentPageIndex ? { ...p, htmlContent: html } : p
      ),
      updatedAt: Date.now(),
    };
    setDraft(updated);
    onSave(updated);
    onNotify('تم حفظ الملاحظة بالتاريخ والوقت ✅');
  };

  const execFormat = (cmd: string, value?: string) => {
    editorRef.current?.focus();
    document.execCommand(cmd, false, value);
    syncEditorHtml();
  };

  const insertHtmlAtCursor = (html: string) => {
    editorRef.current?.focus();
    document.execCommand('insertHTML', false, html);
    syncEditorHtml();
  };

  const applyRectUnderline = () => {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return;
    const selectedText = sel.toString();
    if (selectedText) {
      insertHtmlAtCursor(`<span class="rect-underline">${selectedText}</span>`);
    } else {
      insertHtmlAtCursor(`<span class="rect-underline">نص مسطر</span>&nbsp;`);
    }
  };

  const insertDateTime = () => {
    const stamp = formatDateTime(Date.now(), 'ar');
    insertHtmlAtCursor(`<span style="color:#fbbf24;font-weight:600"> [${stamp}] </span>`);
  };

  const addShape = (kind: ShapeKind) => {
    const isRect = kind === 'rectangle';
    const newShape: CanvasShape = {
      id: uid('shp'),
      kind,
      x: 40 + (currentPage.shapes.length % 4) * 20,
      y: 40 + (currentPage.shapes.length % 4) * 20,
      width: isRect ? 150 : 96,
      height: isRect ? 80 : 96,
      rotation: 0,
      filled: true,
      fillColor: '#f59e0b',
      strokeColor: '#fef3c7',
      strokeWidth: 2,
      opacity: 0.9,
    };
    updateCurrentPage({ shapes: [...currentPage.shapes, newShape] });
    setShapeMode(true);
    setSelectedShapeId(newShape.id);
    setShowShapePicker(false);
  };

  const selectedShape = currentPage.shapes.find((s) => s.id === selectedShapeId) || null;

  const updateSelectedShape = (patch: Partial<CanvasShape>) => {
    if (!selectedShape) return;
    updateCurrentPage({
      shapes: currentPage.shapes.map((s) => (s.id === selectedShape.id ? { ...s, ...patch } : s)),
    });
  };

  const addPage = () => {
    syncEditorHtml();
    const newPageNum = draft.pages.length + 1;
    const newPage = {
      id: uid('pg'),
      title: `صفحة ${newPageNum}`,
      htmlContent: '',
      shapes: [],
      paperStyle: currentPage.paperStyle,
    };
    setDraft((prev) => ({
      ...prev,
      pages: [...prev.pages, newPage],
      activePageIndex: prev.pages.length,
      updatedAt: Date.now(),
    }));
  };

  const confirmDeletePages = () => {
    if (pagesToDelete.length === 0) return;
    const remaining = draft.pages.filter((p) => !pagesToDelete.includes(p.id));
    if (remaining.length === 0) {
      onNotify('يجب أن تبقى صفحة واحدة على الأقل داخل الملاحظة');
      return;
    }
    setDraft((prev) => ({
      ...prev,
      pages: remaining,
      activePageIndex: 0,
      updatedAt: Date.now(),
    }));
    setPagesToDelete([]);
    setShowPageDeleteModal(false);
    onNotify('تم حذف الصفحات المحددة');
  };

  const handleUploadImages = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    files.forEach((file) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          const img: ImageAttachment = {
            id: uid('img'),
            name: file.name,
            dataUrl: reader.result,
            createdAt: Date.now(),
          };
          setDraft((prev) => ({ ...prev, images: [...prev.images, img], updatedAt: Date.now() }));
        }
      };
      reader.readAsDataURL(file);
    });
  };

  const getPlainText = (): string => {
    const parser = new DOMParser();
    const doc = parser.parseFromString(
      draft.pages.map((p) => p.htmlContent).join('\n'),
      'text/html'
    );
    return (doc.body.innerText || doc.body.textContent || '').trim();
  };

  const handleRunTranslate = async () => {
    setTranslating(true);
    const [from, to] = translateDir === 'ar-en' ? (['ar', 'en'] as const) : (['en', 'ar'] as const);
    const res = await translateText(getPlainText() || draft.title, from, to);
    setTranslatedText(res.translated);
    setTranslateSource(res.source === 'online' ? 'ترجمة سحابية فورية' : 'قاموس داخلي (بدون إنترنت)');
    setTranslating(false);
  };

  const handleExportFormat = async (fmt: SupportedFormat) => {
    const plain = getPlainText();
    if (fmt === 'pdf') {
      const pdfBytes = await createPdfFromNote(draft);
      downloadBlob(
        new Blob([pdfBytes.buffer as ArrayBuffer], { type: 'application/pdf' }),
        `${draft.title || 'note'}.pdf`
      );
      onNotify('تم تصدير ملف PDF بنجاح 📄');
      return;
    }
    const { blob, filename } = await convertContentToFormat({
      title: draft.title,
      text: plain,
      html: currentPage.htmlContent,
      imageDataUrl: draft.images[0]?.dataUrl,
      targetFormat: fmt,
    });
    downloadBlob(blob, filename);
    onNotify(`تم تحويل وحفظ الملف بصيغة ${fmt.toUpperCase()}`);
  };

  const handleShareNote = async () => {
    const plain = getPlainText();
    if (navigator.share) {
      try {
        const pdfBytes = await createPdfFromNote(draft);
        const file = new File([pdfBytes.buffer as ArrayBuffer], `${draft.title || 'note'}.pdf`, {
          type: 'application/pdf',
        });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          await navigator.share({ title: draft.title, text: plain.slice(0, 120), files: [file] });
        } else {
          await navigator.share({ title: draft.title, text: plain });
        }
        return;
      } catch {
        // User cancelled or file share unsupported
      }
    }
    onCopyToClipboard(`${draft.title}\n\n${plain}`);
    onNotify('تم نسخ الملاحظة للمشاركة 📋');
  };

  const handleOcrImage = async (img: ImageAttachment) => {
    setOcrRunningId(img.id);
    try {
      const text = await runOcrOnImageDataUrl(img.dataUrl, 'ara+eng');
      if (text) {
        insertHtmlAtCursor(`<p>${text.replace(/\n/g, '<br/>')}</p>`);
        onNotify('تم التعرف على النص من الصورة وإدراجه ✅');
      } else {
        onNotify('لم يتم العثور على نص واضح في الصورة');
      }
    } catch {
      onNotify('تعذر تشغيل التعرف الضوئي OCR');
    } finally {
      setOcrRunningId(null);
    }
  };

  const colorObj = CARD_COLORS.find((c) => c.id === draft.cardColor) || CARD_COLORS[0];
  const isLightCard = Boolean(colorObj.light);
  const resolvedDir =
    draft.direction === 'auto'
      ? detectTextDirection(draft.title + ' ' + (editorRef.current?.innerText || ''))
      : draft.direction;

  const paperClass =
    currentPage.paperStyle === 'solid-lines'
      ? 'paper-ruled-solid'
      : currentPage.paperStyle === 'dashed-lines'
      ? 'paper-ruled-dashed-svg'
      : currentPage.paperStyle === 'grid'
      ? 'paper-grid'
      : '';

  const spellIssues = showToolsModal === 'spell' ? checkSpelling(getPlainText()) : [];

  return (
    <div className="fixed inset-0 z-40 bg-slate-950/85 backdrop-blur-md flex flex-col overflow-hidden">
      <div
        className={`flex-1 flex flex-col max-w-5xl w-full mx-auto bg-gradient-to-b ${colorObj.bg} ${
          isLightCard ? 'text-slate-900' : 'text-slate-100'
        } sm:my-3 sm:rounded-3xl border ${colorObj.border} shadow-2xl overflow-hidden ${
          closing ? 'animate-folder-close' : 'animate-folder-open'
        }`}
      >
        {/* Top Action Bar */}
        <header className="no-print flex items-center justify-between gap-2 px-3 py-2.5 border-b border-white/10 bg-slate-950/40 backdrop-blur">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCloseWithAnimation}
              className="p-2 rounded-xl bg-slate-800/80 text-slate-200 hover:bg-slate-700"
              title="إغلاق وحفظ"
            >
              <ArrowRight className="w-5 h-5" />
            </button>
            <div className="hidden sm:block text-xs text-slate-400">
              <div>إنشاء: {formatDateTime(draft.createdAt)}</div>
              <div>تعديل: {formatDateTime(draft.updatedAt)}</div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap justify-end">
            <button
              type="button"
              onClick={handleManualSave}
              className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-500 text-slate-950 text-xs font-bold hover:bg-emerald-400"
            >
              <Save className="w-4 h-4" />
              حفظ
            </button>
            <button
              type="button"
              onClick={() => onOpenLockSetup(draft)}
              className={`p-2 rounded-xl text-xs font-semibold ${
                draft.locked ? 'bg-amber-500/25 text-amber-300 border border-amber-400/50' : 'bg-slate-800/80 text-slate-300'
              }`}
              title="قفل الملاحظة"
            >
              {draft.locked ? <Lock className="w-4 h-4" /> : <Unlock className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => setShowDesignPanel((v) => !v)}
              className={`p-2 rounded-xl ${showDesignPanel ? 'bg-amber-500 text-slate-950' : 'bg-slate-800/80 text-slate-200'}`}
              title="تغيير لون وشكل الملاحظة والعنوان"
            >
              <Palette className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleShareNote}
              className="p-2 rounded-xl bg-slate-800/80 text-slate-200 hover:bg-slate-700"
              title="مشاركة"
            >
              <Share2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="p-2 rounded-xl bg-slate-800/80 text-slate-200 hover:bg-slate-700"
              title="طباعة"
            >
              <Printer className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setShowToolsModal('export')}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-indigo-500 text-white text-xs font-bold hover:bg-indigo-400"
            >
              <Download className="w-3.5 h-3.5" />
              تحويل / PDF
            </button>
            <button
              type="button"
              onClick={() => {
                if (confirm('هل تريد حذف هذه الملاحظة نهائياً؟')) {
                  onDelete(draft.id);
                }
              }}
              className="p-2 rounded-xl bg-rose-500/20 text-rose-300 hover:bg-rose-500/30"
              title="حذف الملاحظة"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Design & Title Shape Panel */}
        {showDesignPanel && (
          <div className="no-print p-3 bg-slate-900/95 border-b border-slate-700/70 space-y-3 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-slate-400 font-bold">شكل العنوان:</span>
              {TITLE_SHAPE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setDraft((p) => ({ ...p, titleShape: opt.id }))}
                  className={`px-2.5 py-1 rounded-lg border ${
                    draft.titleShape === opt.id
                      ? 'bg-amber-500 text-slate-950 border-amber-400 font-bold'
                      : 'bg-slate-800 text-slate-300 border-slate-700'
                  }`}
                >
                  {opt.labelAr}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="text-slate-400 font-bold">لون الملاحظة:</span>
              {CARD_COLORS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setDraft((p) => ({ ...p, cardColor: c.id }))}
                  className={`flex items-center gap-1 px-2.5 py-1 rounded-full border ${
                    draft.cardColor === c.id ? 'border-amber-400 ring-2 ring-amber-400/50' : 'border-slate-700'
                  }`}
                  style={{ backgroundColor: c.hex, color: c.light ? '#0f172a' : '#f8fafc' }}
                >
                  {c.name}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="text-slate-400 font-bold">شكل البطاقة:</span>
              {(
                [
                  ['rounded', 'مستدير'],
                  ['notebook', 'دفتر سلك'],
                  ['sharp', 'كلاسيكي حاد'],
                  ['glass', 'زجاجي'],
                  ['folder', 'ملف مجلد'],
                ] as [CardShape, string][]
              ).map(([shapeId, label]) => (
                <button
                  key={shapeId}
                  type="button"
                  onClick={() => setDraft((p) => ({ ...p, cardShape: shapeId }))}
                  className={`px-2.5 py-1 rounded-lg ${
                    draft.cardShape === shapeId ? 'bg-emerald-500 text-slate-950 font-bold' : 'bg-slate-800 text-slate-300'
                  }`}
                >
                  {label}
                </button>
              ))}

              <span className="text-slate-400 font-bold mr-3">تسطير الورقة:</span>
              {(
                [
                  ['blank', 'فارغ'],
                  ['solid-lines', 'أسطر كاملة'],
                  ['dashed-lines', 'أسطر متقطعة'],
                  ['grid', 'شبكة مربعات'],
                ] as [PaperStyle, string][]
              ).map(([ps, label]) => (
                <button
                  key={ps}
                  type="button"
                  onClick={() => updateCurrentPage({ paperStyle: ps })}
                  className={`px-2.5 py-1 rounded-lg ${
                    currentPage.paperStyle === ps ? 'bg-cyan-500 text-slate-950 font-bold' : 'bg-slate-800 text-slate-300'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Formatting Toolbar */}
        <div className="no-print flex items-center gap-1.5 overflow-x-auto px-3 py-2 bg-slate-900/80 border-b border-white/10 text-xs">
          {/* Font Family */}
          <select
            value={draft.fontFamily}
            onChange={(e) => setDraft((p) => ({ ...p, fontFamily: e.target.value }))}
            className="bg-slate-800 text-slate-100 rounded-lg px-2 py-1.5 border border-slate-700 focus:outline-none"
            title="نوع الخط"
          >
            {ALL_FONTS.map((f) => (
              <option key={f.value} value={f.value}>
                {f.label}
              </option>
            ))}
          </select>

          {/* Font Size */}
          <select
            value={draft.fontSize}
            onChange={(e) => setDraft((p) => ({ ...p, fontSize: Number(e.target.value) }))}
            className="bg-slate-800 text-slate-100 rounded-lg px-2 py-1.5 border border-slate-700"
            title="حجم الخط"
          >
            {[12, 14, 16, 18, 20, 24, 28, 32, 40].map((sz) => (
              <option key={sz} value={sz}>
                {sz}px
              </option>
            ))}
          </select>

          {/* Text Color */}
          <div className="flex items-center gap-1 bg-slate-800/80 px-1.5 py-1 rounded-lg border border-slate-700">
            {TEXT_COLORS.map((col) => (
              <button
                key={col}
                type="button"
                onClick={() => execFormat('foreColor', col)}
                className="w-4 h-4 rounded-full border border-white/30"
                style={{ backgroundColor: col }}
                title="لون الخط"
              />
            ))}
          </div>

          <button type="button" onClick={() => execFormat('bold')} className="px-2 py-1.5 rounded-lg bg-slate-800 font-bold text-slate-200">
            B
          </button>
          <button type="button" onClick={() => execFormat('italic')} className="px-2 py-1.5 rounded-lg bg-slate-800 italic text-slate-200">
            I
          </button>
          <button type="button" onClick={() => execFormat('underline')} className="p-1.5 rounded-lg bg-slate-800 text-slate-200" title="تسطير عادي">
            <Underline className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={applyRectUnderline}
            className="px-2 py-1.5 rounded-lg bg-amber-500/20 border border-amber-400/50 text-amber-300 font-bold whitespace-nowrap"
            title="خط مستطيل تحت الكلام"
          >
            مستطيل تحت النص
          </button>

          {/* Alignment */}
          <button type="button" onClick={() => execFormat('justifyRight')} className="p-1.5 rounded-lg bg-slate-800 text-slate-200" title="يمين">
            <AlignRight className="w-4 h-4" />
          </button>
          <button type="button" onClick={() => execFormat('justifyCenter')} className="p-1.5 rounded-lg bg-slate-800 text-slate-200" title="توسيط">
            <AlignCenter className="w-4 h-4" />
          </button>
          <button type="button" onClick={() => execFormat('justifyLeft')} className="p-1.5 rounded-lg bg-slate-800 text-slate-200" title="يسار">
            <AlignLeft className="w-4 h-4" />
          </button>
          <button type="button" onClick={() => execFormat('justifyFull')} className="p-1.5 rounded-lg bg-slate-800 text-slate-200" title="ضبط">
            <AlignJustify className="w-4 h-4" />
          </button>

          {/* Direction RTL/LTR */}
          <button
            type="button"
            onClick={() =>
              setDraft((p) => ({
                ...p,
                direction: p.direction === 'rtl' ? 'ltr' : p.direction === 'ltr' ? 'auto' : 'rtl',
              }))
            }
            className="px-2 py-1.5 rounded-lg bg-slate-800 text-cyan-300 font-bold whitespace-nowrap"
            title="اتجاه الكتابة عربي/إنجليزي"
          >
            {draft.direction === 'rtl' ? 'عربي RTL' : draft.direction === 'ltr' ? 'EN LTR' : 'تلقائي'}
          </button>

          {/* Sequential Numbering & Bullets */}
          <button
            type="button"
            onClick={() => execFormat('insertOrderedList')}
            className="flex items-center gap-1 px-2 py-1.5 rounded-lg bg-slate-800 text-emerald-300 whitespace-nowrap"
            title="أرقام تسلسلية بالترتيب"
          >
            <ListOrdered className="w-4 h-4" />
            أرقام تسلسلية
          </button>
          <button type="button" onClick={() => execFormat('insertUnorderedList')} className="p-1.5 rounded-lg bg-slate-800 text-slate-200" title="نقاط">
            <List className="w-4 h-4" />
          </button>

          {/* Solid & Dashed Lines */}
          <button
            type="button"
            onClick={() => insertHtmlAtCursor('<hr class="line-solid"/><p><br/></p>')}
            className="flex items-center gap-1 px-2 py-1.5 rounded-lg bg-slate-800 text-slate-200 whitespace-nowrap"
            title="إضافة سطر خط كامل"
          >
            <Minus className="w-4 h-4" />
            خط كامل
          </button>
          <button
            type="button"
            onClick={() => insertHtmlAtCursor('<hr class="line-dashed"/><p><br/></p>')}
            className="flex items-center gap-1 px-2 py-1.5 rounded-lg bg-slate-800 text-slate-200 whitespace-nowrap"
            title="إضافة سطر خط متقطع"
          >
            <MoreHorizontal className="w-4 h-4" />
            خط متقطع
          </button>

          {/* Date & Time */}
          <button
            type="button"
            onClick={insertDateTime}
            className="flex items-center gap-1 px-2 py-1.5 rounded-lg bg-slate-800 text-amber-300 whitespace-nowrap"
            title="إضافة التاريخ والوقت"
          >
            <CalendarClock className="w-4 h-4" />
            التاريخ والوقت
          </button>
        </div>

        {/* Media, Shapes, Spell, Translate & Quick Keyboard Toolbar */}
        <div className="no-print flex items-center gap-1.5 overflow-x-auto px-3 py-2 bg-slate-950/60 border-b border-white/10 text-xs">
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowShapePicker((v) => !v)}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-amber-500 text-slate-950 font-bold whitespace-nowrap"
            >
              <Shapes className="w-4 h-4" />
              إضافة شكل / سهم
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShapeMode((v) => !v)}
            className={`flex items-center gap-1 px-2.5 py-1.5 rounded-xl whitespace-nowrap ${
              shapeMode ? 'bg-emerald-500 text-slate-950 font-bold' : 'bg-slate-800 text-slate-200'
            }`}
          >
            {shapeMode ? 'وضع تحريك الأشكال ✓' : 'تعديل الأشكال'}
          </button>

          <label className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-800 text-slate-200 cursor-pointer whitespace-nowrap">
            <ImageIcon className="w-4 h-4 text-sky-400" />
            صورة
            <input type="file" accept="image/*" multiple className="hidden" onChange={handleUploadImages} />
          </label>

          <button
            type="button"
            onClick={() => setCaptureModal('camera')}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-800 text-slate-200 whitespace-nowrap"
          >
            <Camera className="w-4 h-4 text-emerald-400" />
            كاميرا
          </button>

          <button
            type="button"
            onClick={() => setCaptureModal('voice')}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-800 text-slate-200 whitespace-nowrap"
          >
            <Volume2 className="w-4 h-4 text-rose-400" />
            تسجيل صوت
          </button>

          <button
            type="button"
            onClick={() => setCaptureModal('speech')}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-800 text-slate-200 whitespace-nowrap"
          >
            <Mic className="w-4 h-4 text-indigo-400" />
            صوت لكتابة
          </button>

          <button
            type="button"
            onClick={() => setShowToolsModal('spell')}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-800 text-slate-200 whitespace-nowrap"
          >
            <SpellCheck className="w-4 h-4 text-amber-400" />
            تدقيق إملائي
          </button>

          <button
            type="button"
            onClick={() => setShowToolsModal('translate')}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-800 text-slate-200 whitespace-nowrap"
          >
            <Languages className="w-4 h-4 text-cyan-400" />
            ترجمة
          </button>

          <button
            type="button"
            onClick={() => setShowQuickBar((v) => !v)}
            className={`flex items-center gap-1 px-2.5 py-1.5 rounded-xl whitespace-nowrap ${
              showQuickBar ? 'bg-violet-500 text-white font-bold' : 'bg-slate-800 text-slate-200'
            }`}
          >
            <Sparkles className="w-4 h-4" />
            شريط الكيبورد السريع
          </button>
        </div>

        {/* Shape Picker Drawer */}
        {showShapePicker && (
          <div className="no-print px-3 py-2 bg-slate-900 border-b border-slate-700 flex flex-wrap gap-1.5 text-xs">
            {SHAPE_PALETTE.map((item) => (
              <button
                key={item.kind}
                type="button"
                onClick={() => addShape(item.kind)}
                className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-amber-500 hover:text-slate-950 text-slate-200 font-medium transition"
              >
                + {item.labelAr}
              </button>
            ))}
          </div>
        )}

        {/* Selected Shape Controls */}
        {shapeMode && selectedShape && (
          <div className="no-print px-3 py-2 bg-amber-950/40 border-b border-amber-500/30 flex flex-wrap items-center gap-2 text-xs">
            <span className="font-bold text-amber-300">إعدادات الشكل المحدد:</span>
            <button
              type="button"
              onClick={() => updateSelectedShape({ filled: !selectedShape.filled })}
              className={`px-2.5 py-1 rounded-lg font-bold ${
                selectedShape.filled ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-200'
              }`}
            >
              {selectedShape.filled ? 'مُعبّأ (Fill)' : 'مُفرّغ (Outline)'}
            </button>
            <label className="flex items-center gap-1">
              <span>لون التعبئة:</span>
              <input
                type="color"
                value={selectedShape.fillColor}
                onChange={(e) => updateSelectedShape({ fillColor: e.target.value })}
                className="w-6 h-6 rounded cursor-pointer bg-transparent"
              />
            </label>
            <label className="flex items-center gap-1">
              <span>لون الإطار:</span>
              <input
                type="color"
                value={selectedShape.strokeColor}
                onChange={(e) => updateSelectedShape({ strokeColor: e.target.value })}
                className="w-6 h-6 rounded cursor-pointer bg-transparent"
              />
            </label>
            <label className="flex items-center gap-1">
              <span>تدوير ({selectedShape.rotation}°):</span>
              <input
                type="range"
                min={0}
                max={360}
                value={selectedShape.rotation}
                onChange={(e) => updateSelectedShape({ rotation: Number(e.target.value) })}
                className="w-24 accent-amber-400"
              />
            </label>
            <button
              type="button"
              onClick={() => setShapeMode(false)}
              className="mr-auto px-3 py-1 rounded-lg bg-emerald-500 text-slate-950 font-bold"
            >
              العودة للكتابة
            </button>
          </div>
        )}

        {/* Quick Keyboard & Clipboard Bar */}
        {showQuickBar && (
          <div className="no-print px-3 py-2 bg-violet-950/30 border-b border-violet-500/30 space-y-1.5">
            <div className="flex items-center gap-1.5 overflow-x-auto text-xs">
              {QUICK_KEYBOARD_CHIPS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => insertHtmlAtCursor(`${chip} `)}
                  className="px-2.5 py-1 rounded-lg bg-slate-800 text-slate-100 hover:bg-violet-500 whitespace-nowrap"
                >
                  {chip}
                </button>
              ))}
            </div>
            {clipboard.length > 0 && (
              <div className="flex items-center gap-1.5 overflow-x-auto text-[11px]">
                <span className="text-violet-300 font-bold whitespace-nowrap">الحافظة:</span>
                {clipboard.slice(0, 6).map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => insertHtmlAtCursor(c.text)}
                    className="px-2 py-1 rounded-lg bg-slate-900 border border-slate-700 text-slate-300 max-w-[160px] truncate hover:border-amber-400"
                  >
                    {c.text}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Pages Bar */}
        <div className="no-print flex items-center justify-between gap-2 px-3 py-2 bg-slate-900/50 border-b border-white/10 text-xs">
          <div className="flex items-center gap-1.5 overflow-x-auto">
            {draft.pages.map((pg, idx) => (
              <button
                key={pg.id}
                type="button"
                onClick={() => {
                  syncEditorHtml();
                  setDraft((p) => ({ ...p, activePageIndex: idx }));
                }}
                className={`px-3 py-1 rounded-lg whitespace-nowrap font-semibold transition ${
                  idx === currentPageIndex
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
                }`}
              >
                {pg.title || `صفحة ${idx + 1}`}
              </button>
            ))}
            <button
              type="button"
              onClick={addPage}
              className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 whitespace-nowrap"
            >
              <FilePlus2 className="w-3.5 h-3.5" />
              + صفحة
            </button>
          </div>
          {draft.pages.length > 1 && (
            <button
              type="button"
              onClick={() => {
                setPagesToDelete([]);
                setShowPageDeleteModal(true);
              }}
              className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-500/20 text-rose-300 whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" />
              حذف صفحات
            </button>
          )}
        </div>

        {/* Main Scrollable Document Area */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {/* Title Field with Decorative Shape */}
          <TitleBanner
            title={draft.title}
            shape={draft.titleShape}
            fontFamily={draft.fontFamily}
            onChange={(val) => setDraft((p) => ({ ...p, title: val, updatedAt: Date.now() }))}
          />

          {/* Rich Editor + Shape Layer */}
          <div
            className={`relative min-h-[340px] rounded-2xl border ${
              isLightCard ? 'border-amber-300 bg-white/75' : 'border-white/10 bg-slate-950/45'
            } ${paperClass} p-4 sm:p-5 animate-page-flip`}
          >
            <div
              ref={editorRef}
              contentEditable={!shapeMode}
              suppressContentEditableWarning
              spellCheck
              dir={resolvedDir}
              onInput={syncEditorHtml}
              onCopy={() => {
                const sel = window.getSelection()?.toString();
                if (sel) onCopyToClipboard(sel);
              }}
              style={{
                fontFamily: draft.fontFamily,
                fontSize: `${draft.fontSize}px`,
                lineHeight: '32px',
              }}
              className={`note-richtext min-h-[300px] focus:outline-none ${
                shapeMode ? 'opacity-70 select-none' : ''
              }`}
            />

            <ShapeOverlayLayer
              shapes={currentPage.shapes}
              selectedId={selectedShapeId}
              onSelect={setSelectedShapeId}
              onChange={(newShapes) => updateCurrentPage({ shapes: newShapes })}
              interactive={shapeMode}
            />
          </div>

          {/* Checklist / Tasks Section */}
          <div className="rounded-2xl bg-slate-900/60 border border-white/10 p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-bold flex items-center gap-2 text-emerald-300">
                <CheckSquare className="w-4 h-4" />
                قائمة المهام داخل الملاحظة
              </h4>
            </div>
            <div className="space-y-1.5">
              {draft.tasks.map((t) => (
                <div key={t.id} className="flex items-center justify-between gap-2 bg-slate-950/50 px-3 py-2 rounded-xl">
                  <label className="flex items-center gap-2.5 flex-1 cursor-pointer text-sm">
                    <input
                      type="checkbox"
                      checked={t.done}
                      onChange={() =>
                        setDraft((p) => ({
                          ...p,
                          tasks: p.tasks.map((item) => (item.id === t.id ? { ...item, done: !item.done } : item)),
                        }))
                      }
                      className="w-4 h-4 accent-emerald-500 rounded"
                    />
                    <span className={t.done ? 'line-through text-slate-500' : ''}>{t.text}</span>
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setDraft((p) => ({ ...p, tasks: p.tasks.filter((item) => item.id !== t.id) }))
                    }
                    className="text-slate-500 hover:text-rose-400"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={newTaskText}
                onChange={(e) => setNewTaskText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && newTaskText.trim()) {
                    setDraft((p) => ({
                      ...p,
                      tasks: [...p.tasks, { id: uid('tsk'), text: newTaskText.trim(), done: false }],
                    }));
                    setNewTaskText('');
                  }
                }}
                placeholder="أضف مهمة جديدة..."
                className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-3 py-1.5 text-sm text-slate-100 focus:outline-none focus:border-emerald-400"
              />
              <button
                type="button"
                onClick={() => {
                  if (!newTaskText.trim()) return;
                  setDraft((p) => ({
                    ...p,
                    tasks: [...p.tasks, { id: uid('tsk'), text: newTaskText.trim(), done: false }],
                  }));
                  setNewTaskText('');
                }}
                className="px-3 py-1.5 rounded-xl bg-emerald-500 text-slate-950 font-bold text-xs"
              >
                إضافة
              </button>
            </div>
          </div>

          {/* Images & OCR */}
          {draft.images.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-sm font-bold text-sky-300">الصور والمستندات المرفقة ({draft.images.length})</h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {draft.images.map((img) => (
                  <div key={img.id} className="rounded-2xl bg-slate-900/80 border border-slate-700 p-2.5 space-y-2">
                    <img src={img.dataUrl} alt={img.name} className="w-full max-h-56 object-contain rounded-xl bg-black/40" />
                    <div className="flex items-center justify-between text-xs gap-2">
                      <span className="truncate text-slate-300">{img.name}</span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={ocrRunningId === img.id}
                          onClick={() => handleOcrImage(img)}
                          className="flex items-center gap-1 px-2 py-1 rounded-lg bg-cyan-500/20 text-cyan-300 hover:bg-cyan-500/30"
                        >
                          <ScanText className="w-3.5 h-3.5" />
                          {ocrRunningId === img.id ? 'جاري القراءة...' : 'استخراج النص OCR'}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setDraft((p) => ({ ...p, images: p.images.filter((i) => i.id !== img.id) }))
                          }
                          className="p-1 text-rose-400"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Audio Attachments */}
          {draft.audios.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-sm font-bold text-rose-300">الملاحظات الصوتية ({draft.audios.length})</h4>
              <div className="space-y-2">
                {draft.audios.map((aud: AudioAttachment) => (
                  <div key={aud.id} className="flex items-center gap-3 rounded-2xl bg-slate-900/80 border border-slate-700 p-3">
                    <div className="flex-1 space-y-1">
                      <div className="text-xs text-slate-300 font-semibold">{aud.name}</div>
                      <audio controls src={aud.dataUrl} className="w-full h-9" />
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setDraft((p) => ({ ...p, audios: p.audios.filter((a) => a.id !== aud.id) }))
                      }
                      className="p-2 text-rose-400 hover:bg-rose-500/20 rounded-xl"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Multi-Page Delete Modal */}
      {showPageDeleteModal && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-slate-900 border border-slate-700 rounded-3xl p-5 space-y-4">
            <h3 className="font-bold text-lg text-rose-300">حذف صفحة واحدة أو أكثر</h3>
            <p className="text-xs text-slate-400">اختر الصفحات التي تريد حذفها من هذه الملاحظة:</p>
            <div className="space-y-2 max-h-60 overflow-y-auto">
              {draft.pages.map((pg, idx) => (
                <label key={pg.id} className="flex items-center gap-3 p-2.5 rounded-xl bg-slate-800/80 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pagesToDelete.includes(pg.id)}
                    onChange={(e) =>
                      setPagesToDelete((prev) =>
                        e.target.checked ? [...prev, pg.id] : prev.filter((id) => id !== pg.id)
                      )
                    }
                    className="w-4 h-4 accent-rose-500"
                  />
                  <span className="text-sm">{pg.title || `صفحة ${idx + 1}`}</span>
                </label>
              ))}
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowPageDeleteModal(false)}
                className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 text-sm"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={confirmDeletePages}
                className="px-4 py-2 rounded-xl bg-rose-500 text-white font-bold text-sm"
              >
                حذف المحدد ({pagesToDelete.length})
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Spellcheck / Translate / Export Modal */}
      {showToolsModal && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-slate-900 border border-slate-700 rounded-3xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-amber-400 flex items-center gap-2">
                {showToolsModal === 'spell' && <><SpellCheck className="w-5 h-5" /> التدقيق الإملائي</>}
                {showToolsModal === 'translate' && <><Languages className="w-5 h-5" /> الترجمة الفورية</>}
                {showToolsModal === 'export' && <><Download className="w-5 h-5" /> تحويل وحفظ الملاحظة</>}
              </h3>
              <button onClick={() => setShowToolsModal(null)} className="p-1 text-slate-400">
                <X className="w-5 h-5" />
              </button>
            </div>

            {showToolsModal === 'spell' && (
              <div className="space-y-3">
                {spellIssues.length === 0 ? (
                  <p className="text-sm text-emerald-400 bg-emerald-500/10 p-4 rounded-2xl">
                    ممتاز! لم يتم اكتشاف أخطاء إملائية شائعة في النص الحالي ✨
                  </p>
                ) : (
                  <>
                    <div className="space-y-2 max-h-60 overflow-y-auto">
                      {spellIssues.map((iss, idx) => (
                        <div key={idx} className="p-3 rounded-xl bg-slate-800 flex items-center justify-between gap-2 text-sm">
                          <div>
                            <span className="text-rose-400 line-through ml-2">{iss.original}</span>
                            <span className="text-emerald-400 font-bold">← {iss.suggestion}</span>
                            <div className="text-xs text-slate-400 mt-0.5">{iss.reason}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (editorRef.current) {
                          editorRef.current.innerHTML = applyAllSpellFixes(editorRef.current.innerHTML);
                          syncEditorHtml();
                        }
                        setShowToolsModal(null);
                        onNotify('تم تصحيح الأخطاء الإملائية ✅');
                      }}
                      className="w-full py-2.5 rounded-xl bg-emerald-500 text-slate-950 font-bold"
                    >
                      تصحيح الكل تلقائياً
                    </button>
                  </>
                )}
              </div>
            )}

            {showToolsModal === 'translate' && (
              <div className="space-y-3">
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setTranslateDir('ar-en')}
                    className={`flex-1 py-2 rounded-xl text-xs font-bold ${
                      translateDir === 'ar-en' ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    من العربية إلى الإنجليزية
                  </button>
                  <button
                    type="button"
                    onClick={() => setTranslateDir('en-ar')}
                    className={`flex-1 py-2 rounded-xl text-xs font-bold ${
                      translateDir === 'en-ar' ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    من الإنجليزية إلى العربية
                  </button>
                </div>
                <button
                  type="button"
                  disabled={translating}
                  onClick={handleRunTranslate}
                  className="w-full py-2.5 rounded-xl bg-cyan-500 text-slate-950 font-bold"
                >
                  {translating ? 'جاري الترجمة...' : 'ترجمة نص الملاحظة'}
                </button>
                {translatedText && (
                  <div className="space-y-2">
                    <div className="text-[11px] text-slate-400">{translateSource}</div>
                    <textarea
                      readOnly
                      value={translatedText}
                      rows={5}
                      dir={translateDir === 'en-ar' ? 'rtl' : 'ltr'}
                      className="w-full rounded-2xl bg-slate-950 border border-slate-700 p-3 text-sm text-slate-100"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        insertHtmlAtCursor(`<hr class="line-dashed"/><p>${translatedText}</p>`);
                        setShowToolsModal(null);
                      }}
                      className="w-full py-2 rounded-xl bg-emerald-500 text-slate-950 font-bold text-sm"
                    >
                      إدراج الترجمة داخل الملاحظة
                    </button>
                  </div>
                )}
              </div>
            )}

            {showToolsModal === 'export' && (
              <div className="space-y-3">
                <p className="text-xs text-slate-400">اختر الصيغة المطلوبة لتحويل الملاحظة وحفظها:</p>
                <div className="grid grid-cols-3 gap-2 text-xs">
                  {(
                    [
                      ['pdf', 'PDF مستند'],
                      ['docx', 'Word DOCX'],
                      ['png', 'صورة PNG'],
                      ['jpeg', 'صورة JPEG'],
                      ['txt', 'نص TXT'],
                      ['html', 'صفحة HTML'],
                      ['md', 'Markdown'],
                      ['svg', 'SVG رسم'],
                      ['zip', 'أرشيف ZIP مضغوط'],
                    ] as [SupportedFormat, string][]
                  ).map(([fmt, label]) => (
                    <button
                      key={fmt}
                      type="button"
                      onClick={() => handleExportFormat(fmt)}
                      className="py-3 px-2 rounded-2xl bg-slate-800 hover:bg-amber-500 hover:text-slate-950 font-bold transition"
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Camera / Voice / Speech Modal */}
      {captureModal && (
        <CameraAndVoiceModal
          mode={captureModal}
          onClose={() => setCaptureModal(null)}
          onAddImage={(img) =>
            setDraft((p) => ({ ...p, images: [...p.images, img], updatedAt: Date.now() }))
          }
          onAddAudio={(aud) =>
            setDraft((p) => ({ ...p, audios: [...p.audios, aud], updatedAt: Date.now() }))
          }
          onInsertTranscript={(txt) => insertHtmlAtCursor(`<p>${txt}</p>`)}
        />
      )}
    </div>
  );
};
