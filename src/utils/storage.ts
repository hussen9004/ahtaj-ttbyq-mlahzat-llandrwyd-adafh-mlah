import { AppSettings, ClipboardEntry, NoteItem, SectionFolder } from '../types';
import { createInitialNotes, DEFAULT_SECTIONS, DEFAULT_SETTINGS } from './helpers';

const DB_NAME = 'ModawinProDB';
const DB_VERSION = 1;
const STORE_NAME = 'app_state';

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbGet<T>(key: string): Promise<T | null> {
  try {
    const db = await openDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(key);
      req.onsuccess = () => resolve((req.result as T) ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    try {
      const raw = localStorage.getItem(`modawin_${key}`);
      return raw ? (JSON.parse(raw) as T) : null;
    } catch {
      return null;
    }
  }
}

async function idbSet<T>(key: string, value: T): Promise<void> {
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.put(value, key);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {
    try {
      localStorage.setItem(`modawin_${key}`, JSON.stringify(value));
    } catch {
      // Ignore storage quota errors
    }
  }
}

export interface LoadedAppState {
  sections: SectionFolder[];
  notes: NoteItem[];
  clipboard: ClipboardEntry[];
  settings: AppSettings;
}

export async function loadAppState(): Promise<LoadedAppState> {
  const [sections, notes, clipboard, settings] = await Promise.all([
    idbGet<SectionFolder[]>('sections'),
    idbGet<NoteItem[]>('notes'),
    idbGet<ClipboardEntry[]>('clipboard'),
    idbGet<AppSettings>('settings'),
  ]);

  const now = Date.now();
  const validClipboard = (clipboard ?? []).filter(
    (entry) => entry.mode === 'permanent' || !entry.expiresAt || entry.expiresAt > now
  );

  return {
    sections: sections && sections.length > 0 ? sections : DEFAULT_SECTIONS,
    notes: notes && notes.length > 0 ? notes : createInitialNotes(),
    clipboard: validClipboard,
    settings: settings ? { ...DEFAULT_SETTINGS, ...settings } : DEFAULT_SETTINGS,
  };
}

export async function saveSections(sections: SectionFolder[]): Promise<void> {
  await idbSet('sections', sections);
}

export async function saveNotes(notes: NoteItem[]): Promise<void> {
  await idbSet('notes', notes);
}

export async function saveClipboard(clipboard: ClipboardEntry[]): Promise<void> {
  await idbSet('clipboard', clipboard);
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  await idbSet('settings', settings);
}
