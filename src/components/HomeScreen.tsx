import React, { useState } from 'react';
import { Copy, Plus, Search, Settings, X } from 'lucide-react';
import { ClipboardEntry, NoteItem, SectionFolder } from '../types';
import { CARD_COLORS, formatDateTime } from '../utils/helpers';

interface HomeScreenProps {
  sections: SectionFolder[];
  notes: NoteItem[];
  onOpenSection: (sectionId: string) => void;
  onOpenSettings: () => void;
  onOpenClipboard: () => void;
  onOpenImport: () => void;
  onOpenNote: (noteId: string) => void;
  onAddGlobalNote: () => void;
}

function SectionCard({
  section,
  noteCount,
  onClick,
}: {
  section: SectionFolder;
  noteCount: number;
  onClick: () => void;
}) {
  const colorObj = CARD_COLORS.find((c) => c.id === section.color) || CARD_COLORS[0];

  return (
    <button
      type="button"
      onClick={onClick}
      className={`
        relative w-full text-right rounded-3xl p-4 transition-all duration-200
        hover:scale-[1.03] hover:shadow-2xl active:scale-[0.97]
        bg-gradient-to-br ${colorObj.bg} border ${colorObj.border}
        shadow-lg group overflow-hidden
      `}
    >
      {/* Decorative circle */}
      <div
        className="absolute -top-6 -left-6 w-24 h-24 rounded-full opacity-10 blur-xl"
        style={{ backgroundColor: colorObj.accent }}
      />

      {/* Lock badge */}
      {section.locked && (
        <span className="absolute top-2 left-2 text-xs bg-amber-500/20 text-amber-300 px-1.5 py-0.5 rounded-full">
          🔒
        </span>
      )}

      <div className="relative z-10">
        <div className="text-3xl mb-2">{section.icon}</div>
        <div
          className={`font-bold text-sm leading-tight ${colorObj.light ? 'text-slate-800' : 'text-slate-100'}`}
        >
          {section.nameAr}
        </div>
        <div
          className={`text-xs mt-1 ${colorObj.light ? 'text-slate-500' : 'text-slate-400'}`}
        >
          {noteCount} {noteCount === 1 ? 'ملاحظة' : 'ملاحظات'}
        </div>
      </div>

      {/* Hover glow */}
      <div
        className="absolute inset-0 opacity-0 group-hover:opacity-10 transition-opacity rounded-3xl"
        style={{ background: `radial-gradient(circle at 30% 50%, ${colorObj.accent}, transparent)` }}
      />
    </button>
  );
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  sections,
  notes,
  onOpenSection,
  onOpenSettings,
  onOpenClipboard,
  onOpenImport,
  onOpenNote,
  onAddGlobalNote,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [showSearchResults, setShowSearchResults] = useState(false);

  const sortedSections = [...sections].sort((a, b) => a.order - b.order);

  const searchResults = searchQuery.trim()
    ? notes.filter((n) => {
        const q = searchQuery.toLowerCase();
        const parser = new DOMParser();
        const plainText = n.pages
          .map((p) => {
            const doc = parser.parseFromString(p.htmlContent, 'text/html');
            return doc.body.innerText || '';
          })
          .join(' ');
        return (
          n.title.toLowerCase().includes(q) ||
          plainText.toLowerCase().includes(q)
        );
      })
    : [];

  const handleSearchFocus = () => setShowSearchResults(true);
  const handleClearSearch = () => {
    setSearchQuery('');
    setShowSearchResults(false);
  };

  return (
    <div className="flex flex-col h-full bg-slate-950 overflow-hidden">
      {/* Header */}
      <header className="px-4 pt-safe-or-4 pb-3 bg-gradient-to-b from-slate-900 to-slate-950 border-b border-slate-800/60 shrink-0">
        {/* Title row */}
        <div className="flex items-center justify-between mb-3">
          <div>
            <h1 className="text-xl font-extrabold text-transparent bg-clip-text bg-gradient-to-l from-amber-400 to-amber-200">
              مُدوِّن برو
            </h1>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {notes.length} ملاحظة • {new Intl.DateTimeFormat('ar-EG', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date())}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenClipboard}
              className="p-2.5 rounded-2xl bg-slate-800 text-slate-300 hover:bg-slate-700 relative"
              title="الحافظة الذكية"
            >
              <Copy className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              className="p-2.5 rounded-2xl bg-slate-800 text-slate-300 hover:bg-slate-700"
              title="الإعدادات"
            >
              <Settings className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Search bar */}
        <div className="relative flex items-center">
          <Search className="w-4 h-4 absolute right-3 text-slate-500 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => { setSearchQuery(e.target.value); setShowSearchResults(true); }}
            onFocus={handleSearchFocus}
            placeholder="ابحث في جميع ملاحظاتك..."
            className="w-full bg-slate-800/80 border border-slate-700/70 rounded-2xl pr-9 pl-10 py-2.5 text-sm text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-amber-400/60"
          />
          {searchQuery && (
            <button onClick={handleClearSearch} className="absolute left-3 text-slate-400">
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </header>

      {/* Search Results Overlay */}
      {showSearchResults && searchQuery.trim() && (
        <div className="absolute inset-x-0 top-[108px] z-30 mx-3 bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl max-h-[60vh] overflow-y-auto">
          <div className="px-4 py-2.5 border-b border-slate-800 flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-400">{searchResults.length} نتيجة</span>
            <button onClick={handleClearSearch} className="text-xs text-slate-500 hover:text-slate-300">
              إغلاق
            </button>
          </div>
          {searchResults.length === 0 ? (
            <div className="p-6 text-center text-sm text-slate-500">لا توجد نتائج مطابقة</div>
          ) : (
            searchResults.map((note) => (
              <button
                key={note.id}
                type="button"
                onClick={() => { handleClearSearch(); onOpenNote(note.id); }}
                className="w-full text-right px-4 py-3 hover:bg-slate-800 border-b border-slate-800/50 last:border-0"
              >
                <div className="flex items-start gap-2">
                  <span className="text-lg shrink-0 mt-0.5">
                    {sections.find((s) => s.id === note.sectionId)?.icon || '📝'}
                  </span>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-slate-200 truncate">{note.title}</p>
                    <p className="text-xs text-slate-500 mt-0.5">{formatDateTime(note.updatedAt)}</p>
                  </div>
                </div>
              </button>
            ))
          )}
        </div>
      )}

      {/* Sections Grid */}
      <div className="flex-1 overflow-y-auto px-3 pt-4 pb-24" onClick={() => setShowSearchResults(false)}>
        {/* Quick Stats Banner */}
        <div className="grid grid-cols-3 gap-2 mb-5">
          {[
            { label: 'الملاحظات', value: notes.filter((n) => n.kind === 'note').length, color: 'text-amber-400' },
            { label: 'المهام المكتملة', value: notes.flatMap((n) => n.tasks).filter((t) => t.done).length, color: 'text-emerald-400' },
            { label: 'ملفات PDF', value: notes.filter((n) => n.kind === 'pdf').length, color: 'text-rose-400' },
          ].map(({ label, value, color }) => (
            <div key={label} className="rounded-2xl bg-slate-900/80 border border-slate-800 p-3 text-center">
              <div className={`text-2xl font-black ${color}`}>{value}</div>
              <div className="text-[11px] text-slate-500 mt-0.5">{label}</div>
            </div>
          ))}
        </div>

        {/* Section Cards */}
        <h2 className="text-xs font-bold text-slate-500 uppercase tracking-widest mb-3 px-1">الأقسام</h2>
        <div className="grid grid-cols-2 gap-3">
          {sortedSections.map((section) => (
            <SectionCard
              key={section.id}
              section={section}
              noteCount={notes.filter((n) => n.sectionId === section.id).length}
              onClick={() => onOpenSection(section.id)}
            />
          ))}
        </div>

        {/* Recent Notes */}
        {notes.length > 0 && (
          <>
            <h2 className="text-xs font-bold text-slate-500 uppercase tracking-widest mt-6 mb-3 px-1">
              آخر التعديلات
            </h2>
            <div className="space-y-2">
              {[...notes]
                .sort((a, b) => b.updatedAt - a.updatedAt)
                .slice(0, 5)
                .map((note) => {
                  const sec = sections.find((s) => s.id === note.sectionId);
                  return (
                    <button
                      key={note.id}
                      type="button"
                      onClick={() => onOpenNote(note.id)}
                      className="w-full text-right flex items-center gap-3 p-3 rounded-2xl bg-slate-900/70 border border-slate-800 hover:border-amber-400/40 hover:bg-slate-900 transition"
                    >
                      <span className="text-xl">{sec?.icon || '📝'}</span>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold text-slate-200 truncate">{note.title}</p>
                        <p className="text-[11px] text-slate-500">{formatDateTime(note.updatedAt)}</p>
                      </div>
                      {note.locked && <span className="text-amber-400 text-xs">🔒</span>}
                    </button>
                  );
                })}
            </div>
          </>
        )}
      </div>

      {/* FAB — Add Note */}
      <button
        type="button"
        onClick={onAddGlobalNote}
        className="fixed bottom-6 left-5 w-14 h-14 rounded-full bg-amber-500 text-slate-950 shadow-2xl shadow-amber-500/50 flex items-center justify-center hover:bg-amber-400 active:scale-90 transition-all z-30"
      >
        <Plus className="w-7 h-7" />
      </button>
    </div>
  );
};
