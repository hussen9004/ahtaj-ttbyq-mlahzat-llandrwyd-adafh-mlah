export type SectionType =
  | 'notes'
  | 'pdf'
  | 'tasks'
  | 'projects'
  | 'study'
  | 'work'
  | 'custom';

export type CardShape = 'rounded' | 'notebook' | 'sharp' | 'glass' | 'folder';

export type TitleShape =
  | 'plain'
  | 'ribbon'
  | 'pill'
  | 'double-line'
  | 'gradient-card'
  | 'brackets'
  | 'dashed-tag';

export type PaperStyle = 'blank' | 'solid-lines' | 'dashed-lines' | 'grid';

export type ShapeKind =
  | 'square'
  | 'rectangle'
  | 'circle'
  | 'triangle'
  | 'arrow-right'
  | 'arrow-left'
  | 'arrow-up'
  | 'arrow-down'
  | 'star';

export interface CanvasShape {
  id: string;
  kind: ShapeKind;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  filled: boolean;
  fillColor: string;
  strokeColor: string;
  strokeWidth: number;
  opacity: number;
  label?: string;
}

export interface ImageAttachment {
  id: string;
  name: string;
  dataUrl: string;
  width?: number;
  createdAt: number;
}

export interface AudioAttachment {
  id: string;
  name: string;
  dataUrl: string;
  durationSec: number;
  createdAt: number;
}

export interface TaskItem {
  id: string;
  text: string;
  done: boolean;
}

export interface NotePage {
  id: string;
  title: string;
  htmlContent: string;
  shapes: CanvasShape[];
  paperStyle: PaperStyle;
}

export interface NoteItem {
  id: string;
  sectionId: string;
  kind: 'note' | 'pdf' | 'task' | 'file';
  title: string;
  titleShape: TitleShape;
  cardColor: string;
  cardShape: CardShape;
  direction: 'rtl' | 'ltr' | 'auto';
  fontFamily: string;
  fontSize: number;
  pages: NotePage[];
  activePageIndex: number;
  images: ImageAttachment[];
  audios: AudioAttachment[];
  tasks: TaskItem[];
  pdfBase64?: string;
  pdfPageCount?: number;
  originalFileName?: string;
  originalFormat?: string;
  locked: boolean;
  pinHash?: string;
  useBiometric?: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface SectionFolder {
  id: string;
  type: SectionType;
  nameAr: string;
  nameEn: string;
  icon: string;
  color: string;
  cardShape: CardShape;
  order: number;
  locked: boolean;
  pinHash?: string;
  useBiometric?: boolean;
}

export interface ClipboardEntry {
  id: string;
  text: string;
  mode: 'temporary' | 'permanent';
  createdAt: number;
  expiresAt?: number;
}

export interface AppSettings {
  uiLang: 'ar' | 'en';
  userEmail: string;
  masterPinHash: string;
  biometricCredentialId?: string;
  clipboardMonitorEnabled: boolean;
  clipboardDefaultMode: 'temporary' | 'permanent';
  floatingPadEnabled: boolean;
  lastBackupAt?: number;
}

export interface AppBackupData {
  version: number;
  exportedAt: number;
  userEmail: string;
  sections: SectionFolder[];
  notes: NoteItem[];
  clipboard: ClipboardEntry[];
  settings: Partial<AppSettings>;
}
