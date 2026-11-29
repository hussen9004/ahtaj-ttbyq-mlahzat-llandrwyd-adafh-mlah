import React, { useState } from 'react';
import {
  ArrowRight,
  Copy,
  Edit3,
  FileText,
  Filter,
  GridIcon,
  Import,
  List,
  Lock,
  LockOpen,
  MoreVertical,
  Plus,
  Search,
  SortAsc,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import { ClipboardEntry, NoteItem, SectionFolder } from '../types';
import { CARD_COLORS, formatDateTime, uid } from '../utils/helpers';
import { LockModal } from './LockModal';
import { ImportModal } from './ImportModal';

interface SectionViewProps {
  section: SectionFolder;
  notes: NoteItem[];
  clipboard: ClipboardEntry[];
  onBack: () => void;
  onOpenNote: (noteId: string) => void;
  onAddNote: (note: NoteItem) => void;
  onUpdateNote: (note: NoteItem) => void;
  onDeleteNote: (noteId: string) => void;
  onUpdateSection: (section: SectionFolder) => void;
  onNotify: (msg: string) => void;
}

type SortMode = 'newest' | 'oldest' | 'alpha';
type ViewMode = 'grid' | 'list';

function NoteCard({
  note,
  viewMode,
  onOpen,
  onDelete,
  onRename,
  onDuplicate,
  onToggleLock,
}: {
  note: NoteItem;
  viewMode: ViewMode;
  onOpen: () => void;
  onDelete: () => void;
  onRename: () => void;
  onDuplicate: () => void;
  onToggleLock: () => void;
}) {
  const [showMenu, setShowMenu] = useState(false);
  const colorObj = CARD_COLORS.find((c) => c.id === note.cardColor) || CARD_COLORS[0];
  const previewText = (() => {
    const parser = new DOMParser();
    const doc = parser.parseFromString(note.pages[0]?.htmlContent || '', 'text/html');
    return (doc.body.innerText || '').slice(0, 100).trim();
  })();

  const cardBase = `relative cursor-pointer transition-all duration-200 hover:scale-[1.02] hover:shadow-xl active:scale-[0.98] ${
    viewMode === 'grid'
      ? 'rounded-2xl overflow-hidden shadow-lg'
      : 'rounded-2xl flex items-start gap-3 shadow-md'
  }`;

  const bgStyle = `bg-gradient-to-br ${colorObj.bg} border ${colorObj.border}`;

  return (
    <div className={`${cardBase} ${bgStyle} p-3`} onClick={onOpen}>
      {/* Lock badge */}
      {note.locked && (
        <div className="absolute top-2 right-2 p-1 rounded-full bg-amber-500/20 border border-amber-400/50">
          <Lock className="w-3 h-3 text-amber-400" />
        </div>
      )}

      {/* Kind badge */}
      <div className="absolute top-2 left-2">
        <span className="text-[10px] bg-slate-900/60 px-1.5 py-0.5 rounded-full text-slate-300">
          {note.kind === 'pdf' ? 'PDF' : note.kind === 'task' ? '✅' : note.kind === 'file' ? '📎' : '📝'}
          {note.pdfPageCount ? ` ${note.pdfPageCount}p` : ''}
        </span>
      </div>

      <div className="pt-5">
        <h3
          className={`font-bold leading-tight ${colorObj.light ? 'text-slate-800' : 'text-slate-100'} ${
            viewMode === 'grid' ? 'text-sm line-clamp-2' : 'text-sm line-clamp-1'
          }`}
          style={{ fontFamily: note.fontFamily }}
        >
          {note.title}
        </h3>

        {previewText && (
          <p
            className={`mt-1 ${colorObj.light ? 'text-slate-600' : 'text-slate-400'} ${
              viewMode === 'grid' ? 'text-xs line-clamp-2' : 'text-xs line-clamp-1'
            }`}
          >
            {previewText}
          </p>
        )}

        <div className="flex items-center justify-between mt-2">
          <span className={`text-[10px] ${colorObj.light ? 'text-slate-500' : 'text-slate-500'}`}>
            {formatDateTime(note.updatedAt)}
          </span>

          {/* More menu */}
          <div className="relative">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setShowMenu((v) => !v);
              }}
              className={`p-1 rounded-lg ${colorObj.light ? 'hover:bg-black/10' : 'hover:bg-white/10'}`}
            >
              <MoreVertical className="w-3.5 h-3.5 text-slate-400" />
            </button>

            {showMenu && (
              <div
                className="absolute left-0 bottom-6 z-10 w-40 bg-slate-900 border border-slate-700 rounded-2xl shadow-xl py-1 overflow-hidden"
                onClick={(e) => e.stopPropagation()}
              >
                {[
                  { icon: Edit3, label: 'تغيير الاسم', action: () => { onRename(); setShowMenu(false); } },
                  { icon: Copy, label: 'نسخ الملاحظة', action: () => { onDuplicate(); setShowMenu(false); } },
                  { icon: note.locked ? Unlock : Lock, label: note.locked ? 'إزالة القفل' : 'قفل', action: () => { onToggleLock(); setShowMenu(false); } },
                  { icon: Trash2, label: 'حذف', action: () => { onDelete(); setShowMenu(false); }, danger: true },
                ].map(({ icon: Icon, label, action, danger }) => (
                  <button
                    key={label}
                    type="button"
                    onClick={action}
                    className={`w-full flex items-center gap-2 px-3 py-2 text-xs hover:bg-slate-800 ${
                      danger ? 'text-rose-400' : 'text-slate-200'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Task progress bar */}
        {note.kind === 'task' && note.tasks.length > 0 && (
          <div className="mt-2">
            <div className="flex items-center justify-between text-[10px] text-slate-400 mb-0.5">
              <span>{note.tasks.filter((t) => t.done).length}/{note.tasks.length} مكتمل</span>
            </div>
            <div className="h-1.5 rounded-full bg-slate-700/50 overflow-hidden">
              <div
                className="h-full bg-emerald-400 rounded-full transition-all"
                style={{ width: `${(note.tasks.filter((t) => t.done).length / note.tasks.length) * 100}%` }}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export const SectionView: React.FC<SectionViewProps> = ({
  section,
  notes,
  clipboard,
  onBack,
  onOpenNote,
  onAddNote,
  onUpdateNote,
  onDeleteNote,
  onUpdateSection,
  onNotify,
}) => {
  const [search, setSearch] = useState('');
  const [sortMode, setSortMode] = useState<SortMode>('newest');
  const [viewMode, setViewMode] = useState<ViewMode>('grid');
  const [showImport, setShowImport] = useState(false);
  const [lockModal, setLockModal] = useState<
    | { mode: 'verify-section' }
    | { mode: 'lock-section' }
    | { mode: 'lock-note'; noteId: string }
    | null
  >(null);
  const [sectionUnlocked, setSectionUnlocked] = useState(!section.locked);

  const sectionNotes = notes.filter((n) => n.sectionId === section.id);

  const filtered = sectionNotes
    .filter((n) => n.title.toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => {
      if (sortMode === 'newest') return b.updatedAt - a.updatedAt;
      if (sortMode === 'oldest') return a.updatedAt - b.updatedAt;
      return a.title.localeCompare(b.title, 'ar');
    });

  const handleAddNew = () => {
    const now = Date.now();
    const newNote: NoteItem = {
      id: uid('note'),
      sectionId: section.id,
      kind: section.type === 'pdf' ? 'pdf' : section.type === 'tasks' ? 'task' : 'note',
      title: `ملاحظة جديدة ${new Intl.DateTimeFormat('ar-EG', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date())}`,
      titleShape: 'ribbon',
      cardColor: section.color || 'slate',
      cardShape: section.cardShape,
      direction: 'auto',
      fontFamily: "'Cairo', sans-serif",
      fontSize: 16,
      activePageIndex: 0,
      pages: [{ id: uid('pg'), title: 'صفحة 1', htmlContent: '', shapes: [], paperStyle: 'solid-lines' }],
      images: [],
      audios: [],
      tasks: [],
      locked: false,
      createdAt: now,
      updatedAt: now,
    };
    onAddNote(newNote);
    onOpenNote(newNote.id);
  };

  const handleRename = (note: NoteItem) => {
    const newTitle = prompt('الاسم الجديد للملاحظة:', note.title);
    if (newTitle?.trim()) {
      onUpdateNote({ ...note, title: newTitle.trim(), updatedAt: Date.now() });
    }
  };

  const handleDuplicate = (note: NoteItem) => {
    const copy: NoteItem = {
      ...note,
      id: uid('note'),
      title: `${note.title} (نسخة)`,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    onAddNote(copy);
    onNotify('تم نسخ الملاحظة');
  };

  const handleDelete = (noteId: string) => {
    if (confirm('هل تريد حذف هذه الملاحظة نهائياً؟')) {
      onDeleteNote(noteId);
    }
  };

  const handleOpenNote = (note: NoteItem) => {
    if (note.locked && note.pinHash) {
      setLockModal({ mode: 'lock-note', noteId: note.id });
    } else {
      onOpenNote(note.id);
    }
  };

  const handleSectionLockToggle = () => {
    if (section.locked && !sectionUnlocked) {
      setLockModal({ mode: 'verify-section' });
    } else if (!section.locked) {
      setLockModal({ mode: 'lock-section' });
    } else {
      onUpdateSection({ ...section, locked: false, pinHash: undefined });
      setSectionUnlocked(true);
      onNotify('تم إزالة قفل القسم');
    }
  };

  if (section.locked && !sectionUnlocked) {
    return (
      <LockModal
        mode="verify"
        existingPinHash={section.pinHash}
        existingCredentialId={section.useBiometric ? section.pinHash : undefined}
        itemName={section.nameAr}
        onSuccess={() => setSectionUnlocked(true)}
        onCancel={onBack}
      />
    );
  }

  return (
    <div className="flex flex-col h-full bg-slate-950 overflow-hidden animate-folder-open">
      {/* Header */}
      <header className="flex items-center gap-2 px-3 py-3 bg-slate-900 border-b border-slate-800 shrink-0">
        <button onClick={onBack} className="p-2 rounded-xl bg-slate-800 text-slate-200">
          <ArrowRight className="w-5 h-5" />
        </button>

        <span className="text-xl">{section.icon}</span>
        <div>
          <h2 className="font-bold text-slate-100 text-sm leading-tight">{section.nameAr}</h2>
          <p className="text-[11px] text-slate-500">{sectionNotes.length} ملاحظة</p>
        </div>

        <div className="flex-1" />

        {/* Search */}
        <div className="relative hidden sm:flex items-center">
          <Search className="w-4 h-4 absolute right-2.5 text-slate-500" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="بحث..."
            className="bg-slate-800 border border-slate-700 rounded-xl pr-8 pl-3 py-1.5 text-xs text-slate-200 w-36 focus:outline-none focus:border-amber-400"
          />
          {search && (
            <button onClick={() => setSearch('')} className="absolute left-2">
              <X className="w-3.5 h-3.5 text-slate-500" />
            </button>
          )}
        </div>

        {/* Sort */}
        <select
          value={sortMode}
          onChange={(e) => setSortMode(e.target.value as SortMode)}
          className="hidden sm:block bg-slate-800 border border-slate-700 rounded-xl px-2 py-1.5 text-xs text-slate-300"
        >
          <option value="newest">الأحدث</option>
          <option value="oldest">الأقدم</option>
          <option value="alpha">أبجدياً</option>
        </select>

        {/* View toggle */}
        <button
          type="button"
          onClick={() => setViewMode((m) => m === 'grid' ? 'list' : 'grid')}
          className="p-2 rounded-xl bg-slate-800 text-slate-300"
        >
          {viewMode === 'grid' ? <List className="w-4 h-4" /> : <GridIcon className="w-4 h-4" />}
        </button>

        {/* Import */}
        <button
          type="button"
          onClick={() => setShowImport(true)}
          className="p-2 rounded-xl bg-indigo-600/30 text-indigo-300"
          title="استيراد ملف"
        >
          <Import className="w-4 h-4" />
        </button>

        {/* Section Lock */}
        <button
          type="button"
          onClick={handleSectionLockToggle}
          className={`p-2 rounded-xl ${section.locked ? 'bg-amber-500/20 text-amber-300' : 'bg-slate-800 text-slate-400'}`}
          title={section.locked ? 'إزالة قفل القسم' : 'قفل القسم'}
        >
          {section.locked ? <Lock className="w-4 h-4" /> : <LockOpen className="w-4 h-4" />}
        </button>
      </header>

      {/* Mobile search */}
      <div className="sm:hidden px-3 pt-2 pb-1 bg-slate-900 shrink-0">
        <div className="relative flex items-center">
          <Search className="w-4 h-4 absolute right-2.5 text-slate-500" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="بحث في الملاحظات..."
            className="w-full bg-slate-800 border border-slate-700 rounded-xl pr-8 pl-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-amber-400"
          />
        </div>
      </div>

      {/* Notes Grid / List */}
      <div className="flex-1 overflow-y-auto p-3">
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-slate-500 gap-4">
            <FileText className="w-16 h-16 opacity-20" />
            <div className="text-center">
              <p className="font-semibold">لا توجد ملاحظات بعد</p>
              <p className="text-xs mt-1 text-slate-600">اضغط + لإضافة ملاحظة جديدة</p>
            </div>
            <button
              type="button"
              onClick={handleAddNew}
              className="flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-amber-500 text-slate-950 font-bold"
            >
              <Plus className="w-4 h-4" />
              إضافة ملاحظة جديدة
            </button>
          </div>
        ) : (
          <div
            className={
              viewMode === 'grid'
                ? 'grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3'
                : 'flex flex-col gap-2'
            }
          >
            {filtered.map((note) => (
              <NoteCard
                key={note.id}
                note={note}
                viewMode={viewMode}
                onOpen={() => handleOpenNote(note)}
                onDelete={() => handleDelete(note.id)}
                onRename={() => handleRename(note)}
                onDuplicate={() => handleDuplicate(note)}
                onToggleLock={() => {
                  if (note.locked) {
                    setLockModal({ mode: 'lock-note', noteId: note.id });
                  } else {
                    setLockModal({ mode: 'lock-note', noteId: note.id });
                  }
                }}
              />
            ))}
          </div>
        )}
      </div>

      {/* FAB — Add Note */}
      <button
        type="button"
        onClick={handleAddNew}
        className="fixed bottom-6 left-5 w-14 h-14 rounded-full bg-amber-500 text-slate-950 shadow-2xl shadow-amber-500/40 flex items-center justify-center hover:bg-amber-400 active:scale-90 transition-all z-30"
      >
        <Plus className="w-7 h-7" />
      </button>

      {/* Lock Modal for notes */}
      {lockModal?.mode === 'lock-note' && (() => {
        const targetNote = notes.find((n) => n.id === lockModal.noteId);
        if (!targetNote) return null;
        return (
          <LockModal
            mode={targetNote.locked ? 'verify' : 'setup'}
            existingPinHash={targetNote.pinHash}
            itemName={targetNote.title}
            onSuccess={(pinHash) => {
              if (targetNote.locked && !pinHash) {
                // verified — open
                onOpenNote(targetNote.id);
              } else if (pinHash) {
                // set lock
                onUpdateNote({ ...targetNote, locked: true, pinHash, updatedAt: Date.now() });
                onNotify('تم قفل الملاحظة بنجاح 🔐');
              } else {
                onOpenNote(targetNote.id);
              }
              setLockModal(null);
            }}
            onCancel={() => setLockModal(null)}
          />
        );
      })()}

      {/* Lock Modal for section */}
      {lockModal?.mode === 'lock-section' && (
        <LockModal
          mode="setup"
          itemName={section.nameAr}
          onSuccess={(pinHash) => {
            if (pinHash) {
              onUpdateSection({ ...section, locked: true, pinHash });
              onNotify('تم قفل القسم بنجاح 🔐');
            }
            setLockModal(null);
          }}
          onCancel={() => setLockModal(null)}
        />
      )}

      {/* Import Modal */}
      {showImport && (
        <ImportModal
          defaultSectionId={section.id}
          onClose={() => setShowImport(false)}
          onAddNote={onAddNote}
          onNotify={onNotify}
        />
      )}
    </div>
  );
};
