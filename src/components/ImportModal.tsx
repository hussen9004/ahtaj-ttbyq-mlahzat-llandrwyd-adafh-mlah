import React, { useRef, useState } from 'react';
import { Check, Download, Eye, FileText, Image as ImageIcon, Loader2, ScanText, Upload, X } from 'lucide-react';
import { NoteItem } from '../types';
import { uid } from '../utils/helpers';
import { importAndRecognizeFile, ImportedFileResult, runOcrOnImageDataUrl, SupportedFormat, convertContentToFormat } from '../utils/fileConverter';
import { downloadBlob } from '../utils/helpers';

interface ImportModalProps {
  defaultSectionId: string;
  onClose: () => void;
  onAddNote: (note: NoteItem) => void;
  onNotify: (msg: string) => void;
}

const FORMATS_TO_CONVERT: { fmt: SupportedFormat; label: string }[] = [
  { fmt: 'pdf', label: 'PDF' },
  { fmt: 'docx', label: 'Word DOCX' },
  { fmt: 'png', label: 'PNG' },
  { fmt: 'jpeg', label: 'JPEG' },
  { fmt: 'txt', label: 'نص TXT' },
  { fmt: 'html', label: 'HTML' },
  { fmt: 'md', label: 'Markdown' },
  { fmt: 'svg', label: 'SVG' },
  { fmt: 'eps', label: 'EPS' },
  { fmt: 'zip', label: 'ZIP مضغوط' },
];

export const ImportModal: React.FC<ImportModalProps> = ({
  defaultSectionId,
  onClose,
  onAddNote,
  onNotify,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [ocrProgress, setOcrProgress] = useState<number | null>(null);
  const [converting, setConverting] = useState<SupportedFormat | null>(null);
  const [result, setResult] = useState<ImportedFileResult | null>(null);
  const [editedText, setEditedText] = useState('');
  const [editedTitle, setEditedTitle] = useState('');

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAnalyzing(true);
    setResult(null);
    try {
      const r = await importAndRecognizeFile(file);
      setResult(r);
      setEditedText(r.extractedText);
      setEditedTitle(file.name.replace(/\.[^.]+$/, ''));
    } catch (err) {
      onNotify('تعذر تحليل الملف: ' + (err instanceof Error ? err.message : String(err)));
    } finally {
      setAnalyzing(false);
    }
  };

  const handleOcr = async () => {
    if (!result?.previewDataUrl) return;
    setOcrProgress(0);
    try {
      const text = await runOcrOnImageDataUrl(result.previewDataUrl, 'ara+eng', (pct) =>
        setOcrProgress(pct)
      );
      setEditedText(text || '(لم يتم التعرف على نص واضح)');
      onNotify('تم استخراج النص بنجاح عبر OCR ✅');
    } catch {
      onNotify('تعذر تشغيل OCR على هذا الملف');
    } finally {
      setOcrProgress(null);
    }
  };

  const handleConvert = async (fmt: SupportedFormat) => {
    if (!result) return;
    setConverting(fmt);
    try {
      const { blob, filename } = await convertContentToFormat({
        title: editedTitle,
        text: editedText,
        html: result.htmlContent,
        imageDataUrl: result.previewDataUrl,
        pdfBase64: result.pdfBase64,
        targetFormat: fmt,
      });
      downloadBlob(blob, filename);
      onNotify(`تم تحويل الملف وحفظه بصيغة ${fmt.toUpperCase()} ✅`);
    } catch (err) {
      onNotify('خطأ أثناء التحويل: ' + (err instanceof Error ? err.message : ''));
    } finally {
      setConverting(null);
    }
  };

  const handleAddAsNote = () => {
    if (!result) return;
    const now = Date.now();
    const note: NoteItem = {
      id: uid('note'),
      sectionId: defaultSectionId,
      kind: result.detectedFormat === 'pdf' ? 'pdf' : 'note',
      title: editedTitle || result.fileName,
      titleShape: 'ribbon',
      cardColor: 'indigo',
      cardShape: 'rounded',
      direction: 'auto',
      fontFamily: "'Cairo', sans-serif",
      fontSize: 16,
      activePageIndex: 0,
      pages: [
        {
          id: uid('pg'),
          title: 'صفحة 1',
          paperStyle: 'solid-lines',
          htmlContent: result.htmlContent
            ? result.htmlContent
            : `<p>${editedText.replace(/\n/g, '<br/>')}</p>`,
          shapes: [],
        },
      ],
      images: result.previewDataUrl
        ? [
            {
              id: uid('img'),
              name: `${result.fileName}_preview`,
              dataUrl: result.previewDataUrl,
              createdAt: now,
            },
          ]
        : [],
      audios: [],
      tasks: [],
      pdfBase64: result.pdfBase64,
      pdfPageCount: result.pdfPageCount,
      originalFileName: result.fileName,
      originalFormat: result.detectedFormat,
      locked: false,
      createdAt: now,
      updatedAt: now,
    };
    onAddNote(note);
    onNotify(`تمت إضافة "${note.title}" كملاحظة جديدة ✅`);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-3">
      <div className="w-full max-w-xl bg-slate-900 border border-slate-700 rounded-3xl shadow-2xl overflow-hidden animate-folder-open flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-700 bg-slate-950/40 shrink-0">
          <div className="flex items-center gap-2 text-amber-400 font-bold">
            <Upload className="w-5 h-5" />
            <span>استيراد وتحويل ملف</span>
          </div>
          <button onClick={onClose} className="p-1.5 text-slate-400 hover:text-slate-200">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Upload Zone */}
          <label className="flex flex-col items-center justify-center gap-3 py-8 rounded-2xl border-2 border-dashed border-slate-600 bg-slate-800/40 hover:border-amber-400/60 hover:bg-slate-800/60 transition cursor-pointer">
            <Upload className="w-10 h-10 text-amber-400/60" />
            <div className="text-center">
              <p className="font-semibold text-slate-200">اختر ملفاً من جهازك</p>
              <p className="text-xs text-slate-400 mt-1">
                PDF · DOCX · PNG · JPEG · EPS · SVG · TXT · HTML · MD
              </p>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              className="hidden"
              accept=".pdf,.docx,.doc,.png,.jpg,.jpeg,.eps,.ps,.svg,.txt,.html,.htm,.md"
              onChange={handleFileSelect}
            />
          </label>

          {/* Analyzing state */}
          {analyzing && (
            <div className="flex items-center justify-center gap-3 py-6 text-amber-300">
              <Loader2 className="w-6 h-6 animate-spin" />
              <span className="text-sm font-medium">جاري تحليل الملف وقراءته...</span>
            </div>
          )}

          {/* Results */}
          {result && !analyzing && (
            <>
              {/* File info badge */}
              <div className="flex items-center gap-3 p-3 rounded-2xl bg-slate-800/60 border border-slate-700">
                <FileText className="w-8 h-8 text-amber-400 shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-slate-100 text-sm truncate">{result.fileName}</p>
                  <p className="text-xs text-slate-400 mt-0.5">{result.metadataSummary}</p>
                </div>
                <span className="text-xs bg-emerald-500/20 text-emerald-300 px-2 py-1 rounded-full font-bold uppercase">
                  {result.detectedFormat}
                </span>
              </div>

              {/* Preview */}
              {result.previewDataUrl && (
                <div className="rounded-2xl overflow-hidden border border-slate-700 bg-black/30">
                  <img
                    src={result.previewDataUrl}
                    alt="معاينة"
                    className="w-full max-h-56 object-contain"
                  />
                </div>
              )}

              {/* Title editor */}
              <div>
                <label className="block text-xs text-slate-400 mb-1 font-semibold">اسم الملف / الملاحظة:</label>
                <input
                  type="text"
                  value={editedTitle}
                  onChange={(e) => setEditedTitle(e.target.value)}
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-amber-400"
                />
              </div>

              {/* Extracted text */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs text-slate-400 font-semibold">النص المستخرج:</label>
                  {(result.detectedFormat === 'png' ||
                    result.detectedFormat === 'jpeg' ||
                    result.detectedFormat === 'eps') && (
                    <button
                      type="button"
                      onClick={handleOcr}
                      disabled={ocrProgress !== null}
                      className="flex items-center gap-1 text-xs px-2.5 py-1 rounded-lg bg-cyan-500/20 text-cyan-300 hover:bg-cyan-500/30"
                    >
                      {ocrProgress !== null ? (
                        <span>OCR {ocrProgress}%</span>
                      ) : (
                        <>
                          <ScanText className="w-3.5 h-3.5" />
                          استخراج النص OCR
                        </>
                      )}
                    </button>
                  )}
                </div>
                <textarea
                  value={editedText}
                  onChange={(e) => setEditedText(e.target.value)}
                  rows={5}
                  dir="auto"
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl p-3 text-sm text-slate-200 focus:outline-none focus:border-amber-400 resize-none"
                  placeholder="النص المستخرج من الملف..."
                />
              </div>

              {/* Conversion options */}
              <div>
                <p className="text-xs text-slate-400 font-semibold mb-2">تحويل إلى صيغة أخرى:</p>
                <div className="grid grid-cols-5 gap-1.5 text-xs">
                  {FORMATS_TO_CONVERT.map(({ fmt, label }) => (
                    <button
                      key={fmt}
                      type="button"
                      disabled={converting !== null}
                      onClick={() => handleConvert(fmt)}
                      className="py-2 px-1 rounded-xl bg-slate-800 hover:bg-amber-500 hover:text-slate-950 text-slate-200 font-semibold transition text-center leading-tight"
                    >
                      {converting === fmt ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin mx-auto" />
                      ) : (
                        label
                      )}
                    </button>
                  ))}
                </div>
              </div>

              {/* Add as note */}
              <button
                type="button"
                onClick={handleAddAsNote}
                className="w-full py-3.5 rounded-2xl bg-emerald-500 text-slate-950 font-bold flex items-center justify-center gap-2 hover:bg-emerald-400"
              >
                <Check className="w-5 h-5" />
                إضافة كملاحظة جديدة في التطبيق
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
