import React, { useCallback, useEffect, useRef, useState } from 'react';
import { HomeScreen } from './components/HomeScreen';
import { SectionView } from './components/SectionView';
import { NoteEditor } from './components/NoteEditor';
import { PdfStudio } from './components/PdfStudio';
import { SettingsModal } from './components/SettingsModal';
import { ClipboardDrawer } from './components/ClipboardDrawer';
import { ImportModal } from './components/ImportModal';
import { LockModal } from './components/LockModal';
import {
  AppBackupData,
  AppSettings,
  ClipboardEntry,
  NoteItem,
  SectionFolder,
} from './types';
import {
  DEFAULT_SECTIONS,
  DEFAULT_SETTINGS,
  createInitialNotes,
  formatDateTime,
  hashPin,
  uid,
} from './utils/helpers';
import {
  loadAppState,
  saveClipboard,
  saveNotes,
  saveSections,
  saveSettings,
} from './utils/storage';
import { createBlankPdfBase64 } from './utils/pdfTools';

type AppView =
  | { screen: 'home' }
  | { screen: 'section'; sectionId: string }
  | { screen: 'note'; noteId: string }
  | { screen: 'pdf-studio'; noteId: string };

interface Toast {
  id: string;
  msg: string;
}

export default function App() {
  const [loaded, setLoaded] = useState(false);
  const [sections, setSections] = useState<SectionFolder[]>(DEFAULT_SECTIONS);
  const [notes, setNotes] = useState<NoteItem[]>(createInitialNotes());
  const [clipboard, setClipboard] = useState<ClipboardEntry[]>([]);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);

  const [view, setView] = useState<AppView>({ screen: 'home' });
  const [viewHistory, setViewHistory] = useState<AppView[]>([]);

  const [showSettings, setShowSettings] = useState(false);
  const [showClipboard, setShowClipboard] = useState(false);
  const [showGlobalImport, setShowGlobalImport] = useState(false);
  const [showMasterLock, setShowMasterLock] = useState(false);

  const [toasts, setToasts] = useState<Toast[]>([]);
  const toastTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  // ─── Load from IndexedDB ───────────────────────────────────────────────
  useEffect(() => {
    loadAppState().then((state) => {
      setSections(state.sections);
      setNotes(state.notes);
      setClipboard(state.clipboard);
      setSettings(state.settings);
      setLoaded(true);
    });
  }, []);

  // ─── Auto-save ─────────────────────────────────────────────────────────
  useEffect(() => { if (loaded) saveSections(sections); }, [sections, loaded]);
  useEffect(() => { if (loaded) saveNotes(notes); }, [notes, loaded]);
  useEffect(() => { if (loaded) saveClipboard(clipboard); }, [clipboard, loaded]);
  useEffect(() => { if (loaded) saveSettings(settings); }, [settings, loaded]);

  // ─── Toast helper ──────────────────────────────────────────────────────
  const notify = useCallback((msg: string) => {
    const id = uid('toast');
    setToasts((prev) => [...prev.slice(-3), { id, msg }]);
    toastTimers.current[id] = setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3200);
  }, []);

  // ─── Navigation helpers ────────────────────────────────────────────────
  const navigateTo = (next: AppView) => {
    setViewHistory((prev) => [...prev, view]);
    setView(next);
  };

  const goBack = () => {
    if (viewHistory.length > 0) {
      const prev = viewHistory[viewHistory.length - 1];
      setViewHistory((h) => h.slice(0, -1));
      setView(prev);
    } else {
      setView({ screen: 'home' });
    }
  };

  // ─── Note CRUD ─────────────────────────────────────────────────────────
  const addNote = useCallback((note: NoteItem) => {
    setNotes((prev) => [note, ...prev]);
  }, []);

  const updateNote = useCallback((updated: NoteItem) => {
    setNotes((prev) => prev.map((n) => (n.id === updated.id ? updated : n)));
  }, []);

  const deleteNote = useCallback((noteId: string) => {
    setNotes((prev) => prev.filter((n) => n.id !== noteId));
    setViewHistory((h) => h.slice(0, -1));
    setView((prev) => {
      // Go to the previous view in history, or home
      return { screen: 'home' };
    });
  }, []);

  // ─── Section CRUD ──────────────────────────────────────────────────────
  const updateSection = useCallback((updated: SectionFolder) => {
    setSections((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
  }, []);

  // ─── Clipboard ─────────────────────────────────────────────────────────
  const addToClipboard = useCallback((text: string) => {
    if (!settings.clipboardMonitorEnabled || !text.trim()) return;
    const now = Date.now();
    const entry: ClipboardEntry = {
      id: uid('clip'),
      text: text.trim(),
      mode: settings.clipboardDefaultMode,
      createdAt: now,
      expiresAt:
        settings.clipboardDefaultMode === 'temporary'
          ? now + 24 * 60 * 60 * 1000
          : undefined,
    };
    setClipboard((prev) => [entry, ...prev.slice(0, 49)]);
  }, [settings.clipboardMonitorEnabled, settings.clipboardDefaultMode]);

  // ─── Global Import / Add note ──────────────────────────────────────────
  const handleAddGlobalNote = async () => {
    const now = Date.now();
    // Default to first section
    const targetSection = sections[0];
    const newNote: NoteItem = {
      id: uid('note'),
      sectionId: targetSection.id,
      kind: 'note',
      title: `ملاحظة جديدة ${new Intl.DateTimeFormat('ar-EG', {
        month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
      }).format(new Date())}`,
      titleShape: 'ribbon',
      cardColor: 'amber',
      cardShape: 'notebook',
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
    addNote(newNote);
    navigateTo({ screen: 'note', noteId: newNote.id });
  };

  // ─── Open note (with PDF routing) ─────────────────────────────────────
  const handleOpenNote = useCallback((noteId: string) => {
    const note = notes.find((n) => n.id === noteId);
    if (!note) return;
    if (note.kind === 'pdf' && note.pdfBase64) {
      navigateTo({ screen: 'pdf-studio', noteId });
    } else {
      navigateTo({ screen: 'note', noteId });
    }
  }, [notes, view]);

  // ─── Backup import ─────────────────────────────────────────────────────
  const handleImportBackup = (data: AppBackupData) => {
    setSections(data.sections || DEFAULT_SECTIONS);
    setNotes(data.notes || []);
    setClipboard(data.clipboard || []);
    setSettings({ ...DEFAULT_SETTINGS, ...(data.settings || {}) });
    notify('تمت استعادة النسخة الاحتياطية بنجاح ✅');
  };

  // ─── Open note for lock setup ──────────────────────────────────────────
  const handleOpenLockSetup = (note: NoteItem) => {
    // Handled inside NoteEditor via LockModal
    setShowMasterLock(false);
  };

  // ─── Current note ──────────────────────────────────────────────────────
  const currentNote =
    (view.screen === 'note' || view.screen === 'pdf-studio')
      ? notes.find((n) => n.id === view.noteId) ?? null
      : null;

  const currentSection =
    view.screen === 'section'
      ? sections.find((s) => s.id === view.sectionId) ?? null
      : null;

  if (!loaded) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-slate-950">
        <div className="text-center space-y-4">
          <div className="w-16 h-16 border-4 border-amber-400 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-amber-400 font-bold text-lg">مُدوِّن برو</p>
          <p className="text-slate-500 text-sm">جاري التحميل...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 flex flex-col bg-slate-950 overflow-hidden select-none">
      {/* ── Main Screen Content ── */}
      <div className="flex-1 overflow-hidden">
        {view.screen === 'home' && (
          <HomeScreen
            sections={sections}
            notes={notes}
            onOpenSection={(sectionId) => navigateTo({ screen: 'section', sectionId })}
            onOpenSettings={() => setShowSettings(true)}
            onOpenClipboard={() => setShowClipboard(true)}
            onOpenImport={() => setShowGlobalImport(true)}
            onOpenNote={handleOpenNote}
            onAddGlobalNote={handleAddGlobalNote}
          />
        )}

        {view.screen === 'section' && currentSection && (
          <SectionView
            section={currentSection}
            notes={notes}
            clipboard={clipboard}
            onBack={goBack}
            onOpenNote={handleOpenNote}
            onAddNote={addNote}
            onUpdateNote={updateNote}
            onDeleteNote={deleteNote}
            onUpdateSection={updateSection}
            onNotify={notify}
          />
        )}

        {view.screen === 'note' && currentNote && (
          <NoteEditor
            note={currentNote}
            clipboard={clipboard}
            onSave={updateNote}
            onDelete={deleteNote}
            onClose={goBack}
            onOpenLockSetup={handleOpenLockSetup}
            onCopyToClipboard={addToClipboard}
            onNotify={notify}
          />
        )}

        {view.screen === 'pdf-studio' && currentNote && (
          <PdfStudio
            note={currentNote}
            onSave={updateNote}
            onClose={goBack}
            onNotify={notify}
          />
        )}
      </div>

      {/* ── Overlay Modals ── */}
      {showSettings && (
        <SettingsModal
          settings={settings}
          sections={sections}
          notes={notes}
          clipboard={clipboard}
          onUpdateSettings={(s) => setSettings(s)}
          onImportBackup={handleImportBackup}
          onClose={() => setShowSettings(false)}
          onNotify={notify}
        />
      )}

      {showClipboard && (
        <ClipboardDrawer
          entries={clipboard}
          defaultMode={settings.clipboardDefaultMode}
          onUpdate={setClipboard}
          onClose={() => setShowClipboard(false)}
        />
      )}

      {showGlobalImport && (
        <ImportModal
          defaultSectionId={sections[0]?.id || 'sec_notes'}
          onClose={() => setShowGlobalImport(false)}
          onAddNote={addNote}
          onNotify={notify}
        />
      )}

      {/* Floating Action Button for Clipboard (if enabled) */}
      {settings.floatingPadEnabled && view.screen === 'home' && (
        <button
          type="button"
          onClick={() => setShowClipboard(true)}
          className="fixed bottom-24 left-5 w-11 h-11 rounded-full bg-violet-600 text-white shadow-xl flex items-center justify-center hover:bg-violet-500 transition z-30"
          title="الحافظة السريعة"
        >
          <span className="text-lg">📋</span>
        </button>
      )}

      {/* ── Toast Notifications ── */}
      <div className="fixed bottom-4 inset-x-4 z-[90] flex flex-col-reverse gap-2 pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            className="w-full max-w-sm mx-auto bg-slate-800/95 border border-slate-600 text-slate-100 text-sm font-medium px-4 py-3 rounded-2xl shadow-2xl backdrop-blur text-center animate-folder-open pointer-events-auto"
          >
            {t.msg}
          </div>
        ))}
      </div>
    </div>
  );
}
