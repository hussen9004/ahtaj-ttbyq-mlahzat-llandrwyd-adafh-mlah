import React, { useState } from 'react';
import { ChevronLeft, Clock, Copy, Pin, Trash2, X } from 'lucide-react';
import { ClipboardEntry } from '../types';
import { formatDateTime, uid } from '../utils/helpers';

interface ClipboardDrawerProps {
  entries: ClipboardEntry[];
  defaultMode: 'temporary' | 'permanent';
  onUpdate: (entries: ClipboardEntry[]) => void;
  onInsert?: (text: string) => void;
  onClose: () => void;
}

export const ClipboardDrawer: React.FC<ClipboardDrawerProps> = ({
  entries,
  defaultMode,
  onUpdate,
  onInsert,
  onClose,
}) => {
  const [filter, setFilter] = useState<'all' | 'temporary' | 'permanent'>('all');

  const visible = entries.filter((e) => filter === 'all' || e.mode === filter);

  const toggleMode = (id: string) => {
    onUpdate(
      entries.map((e) =>
        e.id === id
          ? {
              ...e,
              mode: e.mode === 'temporary' ? 'permanent' : 'temporary',
              expiresAt: e.mode === 'temporary' ? undefined : Date.now() + 24 * 60 * 60 * 1000,
            }
          : e
      )
    );
  };

  const deleteEntry = (id: string) => {
    onUpdate(entries.filter((e) => e.id !== id));
  };

  const clearTemporary = () => {
    onUpdate(entries.filter((e) => e.mode === 'permanent'));
  };

  const clearAll = () => {
    if (confirm('هل تريد مسح جميع المحتويات في الحافظة؟')) {
      onUpdate([]);
    }
  };

  const addManual = () => {
    const text = prompt('أدخل النص الذي تريد حفظه في الحافظة:');
    if (!text?.trim()) return;
    const now = Date.now();
    const entry: ClipboardEntry = {
      id: uid('clip'),
      text: text.trim(),
      mode: defaultMode,
      createdAt: now,
      expiresAt: defaultMode === 'temporary' ? now + 24 * 60 * 60 * 1000 : undefined,
    };
    onUpdate([entry, ...entries]);
  };

  return (
    <div className="fixed inset-0 z-50 flex">
      {/* Backdrop */}
      <div className="flex-1 bg-slate-950/60 backdrop-blur-sm" onClick={onClose} />

      {/* Drawer panel */}
      <div className="w-full max-w-sm bg-slate-900 border-r border-slate-700 flex flex-col shadow-2xl animate-folder-open">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3.5 border-b border-slate-700/60 bg-slate-950/50">
          <div className="flex items-center gap-2 text-amber-400 font-bold">
            <Copy className="w-4 h-4" />
            <span className="text-sm">الحافظة الذكية</span>
            <span className="text-xs bg-amber-500/20 text-amber-300 px-2 py-0.5 rounded-full">
              {entries.length}
            </span>
          </div>
          <button onClick={onClose} className="p-1 text-slate-400 hover:text-slate-200">
            <ChevronLeft className="w-5 h-5" />
          </button>
        </div>

        {/* Filter tabs */}
        <div className="flex gap-1 p-2 bg-slate-950/40 border-b border-slate-800">
          {(['all', 'temporary', 'permanent'] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={`flex-1 py-1.5 text-xs rounded-xl font-semibold transition ${
                filter === f ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-400'
              }`}
            >
              {f === 'all' ? 'الكل' : f === 'temporary' ? '⏳ مؤقت' : '📌 دائم'}
            </button>
          ))}
        </div>

        {/* Action buttons */}
        <div className="flex gap-2 px-3 py-2 border-b border-slate-800">
          <button
            type="button"
            onClick={addManual}
            className="flex-1 py-1.5 text-xs rounded-xl bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 font-semibold"
          >
            + إضافة يدوية
          </button>
          <button
            type="button"
            onClick={clearTemporary}
            className="py-1.5 px-2.5 text-xs rounded-xl bg-slate-800 text-slate-400 hover:text-amber-300"
            title="مسح المؤقتة"
          >
            مسح المؤقت
          </button>
          <button
            type="button"
            onClick={clearAll}
            className="py-1.5 px-2 text-xs rounded-xl bg-rose-500/15 text-rose-400 hover:bg-rose-500/25"
            title="مسح الكل"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Entries list */}
        <div className="flex-1 overflow-y-auto divide-y divide-slate-800">
          {visible.length === 0 && (
            <div className="flex flex-col items-center justify-center py-16 text-slate-500 text-sm">
              <Copy className="w-10 h-10 mb-3 opacity-30" />
              <p>لا توجد عناصر في الحافظة</p>
              <p className="text-xs mt-1 text-slate-600">سيتم حفظ ما تنسخه هنا تلقائياً</p>
            </div>
          )}
          {visible.map((entry) => (
            <div key={entry.id} className="p-3 hover:bg-slate-800/50 group">
              <div className="flex items-start gap-2">
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-slate-200 leading-relaxed break-words line-clamp-3">
                    {entry.text}
                  </p>
                  <div className="flex items-center gap-2 mt-1.5">
                    <Clock className="w-3 h-3 text-slate-500" />
                    <span className="text-[11px] text-slate-500">
                      {formatDateTime(entry.createdAt)}
                    </span>
                    <span
                      className={`text-[11px] px-1.5 py-0.5 rounded-full ${
                        entry.mode === 'permanent'
                          ? 'bg-amber-500/20 text-amber-400'
                          : 'bg-slate-700 text-slate-400'
                      }`}
                    >
                      {entry.mode === 'permanent' ? '📌 دائم' : '⏳ مؤقت'}
                    </span>
                  </div>
                </div>

                <div className="flex flex-col gap-1 opacity-0 group-hover:opacity-100 transition">
                  {onInsert && (
                    <button
                      type="button"
                      onClick={() => onInsert(entry.text)}
                      className="p-1.5 rounded-lg bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30"
                      title="لصق في المحرر"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => toggleMode(entry.id)}
                    className="p-1.5 rounded-lg bg-amber-500/20 text-amber-300 hover:bg-amber-500/30"
                    title={entry.mode === 'permanent' ? 'تحويل لمؤقت' : 'تثبيت بشكل دائم'}
                  >
                    <Pin className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteEntry(entry.id)}
                    className="p-1.5 rounded-lg bg-rose-500/20 text-rose-400 hover:bg-rose-500/30"
                    title="حذف"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Footer hint */}
        <div className="p-3 bg-slate-950/40 border-t border-slate-800 text-center text-[11px] text-slate-600">
          كل نص تنسخه يُحفظ هنا تلقائياً • الوضع الافتراضي: {defaultMode === 'permanent' ? 'دائم 📌' : 'مؤقت ⏳'}
        </div>
      </div>
    </div>
  );
};
