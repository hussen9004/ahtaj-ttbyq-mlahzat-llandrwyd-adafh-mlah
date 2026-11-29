import { AppSettings, NoteItem, SectionFolder } from '../types';

export const ARABIC_FONTS = [
  { label: 'القاهرة (Cairo)', value: "'Cairo', sans-serif" },
  { label: 'تجوال (Tajawal)', value: "'Tajawal', sans-serif" },
  { label: 'أميري (Amiri)', value: "'Amiri', serif" },
  { label: 'نوتو كوفي (Noto Kufi)', value: "'Noto Kufi Arabic', sans-serif" },
  { label: 'ريم كوفي (Reem Kufi)', value: "'Reem Kufi', sans-serif" },
  { label: 'ريدكس برو (Readex Pro)', value: "'Readex Pro', sans-serif" },
];

export const ENGLISH_FONTS = [
  { label: 'Inter', value: "'Inter', sans-serif" },
  { label: 'Roboto', value: "'Roboto', sans-serif" },
  { label: 'Playfair Display', value: "'Playfair Display', serif" },
  { label: 'JetBrains Mono', value: "'JetBrains Mono', monospace" },
];

export const ALL_FONTS = [...ARABIC_FONTS, ...ENGLISH_FONTS];

export const CARD_COLORS = [
  { id: 'slate', name: 'ليلي', bg: 'from-slate-800/95 to-slate-900/95', accent: '#f59e0b', border: 'border-slate-700/70', hex: '#1e293b' },
  { id: 'emerald', name: 'زمردي', bg: 'from-emerald-900/80 to-slate-900/95', accent: '#10b981', border: 'border-emerald-500/40', hex: '#064e3b' },
  { id: 'indigo', name: 'نيلي', bg: 'from-indigo-900/80 to-slate-900/95', accent: '#818cf8', border: 'border-indigo-500/40', hex: '#312e81' },
  { id: 'amber', name: 'ذهبي', bg: 'from-amber-900/70 to-slate-900/95', accent: '#fbbf24', border: 'border-amber-500/40', hex: '#78350f' },
  { id: 'rose', name: 'وردي', bg: 'from-rose-900/75 to-slate-900/95', accent: '#fb7185', border: 'border-rose-500/40', hex: '#881337' },
  { id: 'cyan', name: 'سماوي', bg: 'from-cyan-900/75 to-slate-900/95', accent: '#22d3ee', border: 'border-cyan-500/40', hex: '#164e63' },
  { id: 'violet', name: 'بنفسجي', bg: 'from-violet-900/75 to-slate-900/95', accent: '#c084fc', border: 'border-violet-500/40', hex: '#4c1d95' },
  { id: 'ivory', name: 'ورقي فاتح', bg: 'from-amber-50 to-stone-100', accent: '#b45309', border: 'border-amber-300', hex: '#fef3c7', light: true },
];

export const uid = (prefix = 'id'): string =>
  `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;

export function hashPin(pin: string): string {
  // Deterministic lightweight hash for client-side PIN verification
  let hash = 2166136261;
  for (let i = 0; i < pin.length; i++) {
    hash ^= pin.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `pin_${(hash >>> 0).toString(16)}`;
}

export function formatDateTime(ts: number, lang: 'ar' | 'en' = 'ar'): string {
  try {
    return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG' : 'en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ts));
  } catch {
    return new Date(ts).toLocaleString();
  }
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function detectTextDirection(text: string): 'rtl' | 'ltr' {
  const rtlMatch = text.match(/[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/);
  const ltrMatch = text.match(/[A-Za-z]/);
  if (rtlMatch && !ltrMatch) return 'rtl';
  if (!rtlMatch && ltrMatch) return 'ltr';
  if (rtlMatch && ltrMatch) {
    return (rtlMatch.index ?? 0) <= (ltrMatch.index ?? 0) ? 'rtl' : 'ltr';
  }
  return 'rtl';
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export function base64ToUint8(base64: string): Uint8Array {
  const clean = base64.includes(',') ? base64.split(',')[1] : base64;
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export async function isBiometricAvailable(): Promise<boolean> {
  try {
    if (!window.PublicKeyCredential || !PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable) {
      return false;
    }
    return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
}

export async function registerBiometricCredential(userEmail: string): Promise<string | null> {
  try {
    if (!window.PublicKeyCredential) return null;
    const challenge = crypto.getRandomValues(new Uint8Array(32));
    const userId = crypto.getRandomValues(new Uint8Array(16));
    const cred = (await navigator.credentials.create({
      publicKey: {
        challenge,
        rp: { name: 'Modawin Pro Notes' },
        user: {
          id: userId,
          name: userEmail || 'android-user@modawin.local',
          displayName: userEmail || 'Modawin User',
        },
        pubKeyCredParams: [{ alg: -7, type: 'public-key' }, { alg: -257, type: 'public-key' }],
        authenticatorSelection: {
          authenticatorAttachment: 'platform',
          userVerification: 'required',
        },
        timeout: 60000,
      },
    })) as PublicKeyCredential | null;

    if (!cred) return null;
    return uint8ToBase64(new Uint8Array(cred.rawId));
  } catch {
    return null;
  }
}

export async function verifyBiometricCredential(credentialIdBase64: string): Promise<boolean> {
  try {
    if (!window.PublicKeyCredential) return false;
    const challenge = crypto.getRandomValues(new Uint8Array(32));
    const rawId = base64ToUint8(credentialIdBase64);
    const assertion = await navigator.credentials.get({
      publicKey: {
        challenge,
        allowCredentials: [{ id: rawId.buffer as ArrayBuffer, type: 'public-key' }],
        userVerification: 'required',
        timeout: 60000,
      },
    });
    return Boolean(assertion);
  } catch {
    return false;
  }
}

export const DEFAULT_SECTIONS: SectionFolder[] = [
  {
    id: 'sec_notes',
    type: 'notes',
    nameAr: 'الملاحظات',
    nameEn: 'Notes',
    icon: '📝',
    color: 'amber',
    cardShape: 'notebook',
    order: 0,
    locked: false,
  },
  {
    id: 'sec_pdf',
    type: 'pdf',
    nameAr: 'ملفات PDF',
    nameEn: 'PDF Files',
    icon: '📄',
    color: 'rose',
    cardShape: 'folder',
    order: 1,
    locked: false,
  },
  {
    id: 'sec_tasks',
    type: 'tasks',
    nameAr: 'المهام',
    nameEn: 'Tasks',
    icon: '✅',
    color: 'emerald',
    cardShape: 'rounded',
    order: 2,
    locked: false,
  },
  {
    id: 'sec_projects',
    type: 'projects',
    nameAr: 'المشاريع',
    nameEn: 'Projects',
    icon: '🚀',
    color: 'indigo',
    cardShape: 'glass',
    order: 3,
    locked: false,
  },
  {
    id: 'sec_study',
    type: 'study',
    nameAr: 'ملفات الدراسة',
    nameEn: 'Study Files',
    icon: '📚',
    color: 'cyan',
    cardShape: 'notebook',
    order: 4,
    locked: false,
  },
  {
    id: 'sec_work',
    type: 'work',
    nameAr: 'ملفات العمل',
    nameEn: 'Work Files',
    icon: '💼',
    color: 'violet',
    cardShape: 'sharp',
    order: 5,
    locked: false,
  },
];

export const DEFAULT_SETTINGS: AppSettings = {
  uiLang: 'ar',
  userEmail: '',
  masterPinHash: '',
  clipboardMonitorEnabled: true,
  clipboardDefaultMode: 'temporary',
  floatingPadEnabled: false,
};

export function createInitialNotes(): NoteItem[] {
  const now = Date.now();
  return [
    {
      id: 'note_welcome',
      sectionId: 'sec_notes',
      kind: 'note',
      title: 'مرحباً بك في مُدوِّن برو ✨ | Welcome',
      titleShape: 'ribbon',
      cardColor: 'amber',
      cardShape: 'notebook',
      direction: 'auto',
      fontFamily: "'Cairo', sans-serif",
      fontSize: 16,
      activePageIndex: 0,
      pages: [
        {
          id: 'page_1',
          title: 'صفحة 1',
          paperStyle: 'solid-lines',
          htmlContent: `<p><strong>ملاحظة ذكية بالعربي والإنجليزي (Bilingual Note)</strong></p>
<ol>
  <li>يمكنك تنسيق النصوص وتغيير <span style="color:#fbbf24">الألوان</span> والخطوط العربية والإنجليزية.</li>
  <li>استخدم <span class="rect-underline">خط مستطيل تحت الكلام</span> للتركيز على النقاط المهمة.</li>
  <li>أضف أشكال هندسية وأسهم، صور، تسجيل صوتي، وكاميرا مباشرة.</li>
</ol>
<hr class="line-dashed" />
<p>You can write smoothly in English &amp; Arabic, convert to PDF or DOCX, compress files, and lock sensitive notes with PIN or device fingerprint.</p>`,
          shapes: [
            {
              id: 'shape_demo_1',
              kind: 'arrow-left',
              x: 24,
              y: 195,
              width: 96,
              height: 44,
              rotation: 0,
              filled: true,
              fillColor: '#f59e0b',
              strokeColor: '#fde68a',
              strokeWidth: 2,
              opacity: 0.9,
            },
          ],
        },
      ],
      images: [],
      audios: [],
      tasks: [
        { id: 't1', text: 'تجربة إضافة أشكال وتدويرها بحرية', done: true },
        { id: 't2', text: 'تحويل الملاحظة إلى ملف PDF أو Word', done: false },
      ],
      locked: false,
      createdAt: now - 3600_000,
      updatedAt: now - 1200_000,
    },
    {
      id: 'note_tasks_sample',
      sectionId: 'sec_tasks',
      kind: 'task',
      title: 'قائمة مهام اليوم | Daily Checklist',
      titleShape: 'pill',
      cardColor: 'emerald',
      cardShape: 'rounded',
      direction: 'rtl',
      fontFamily: "'Tajawal', sans-serif",
      fontSize: 16,
      activePageIndex: 0,
      pages: [
        {
          id: 'page_t1',
          title: 'المهام',
          paperStyle: 'dashed-lines',
          htmlContent: '<p>رتب مهامك اليومية بالترتيب التسلسلي مع حفظ التاريخ والوقت تلقائياً.</p>',
          shapes: [],
        },
      ],
      images: [],
      audios: [],
      tasks: [
        { id: 'tk1', text: 'مراجعة محاضرات اليوم وتلخيصها', done: true },
        { id: 'tk2', text: 'ضغط الصور وإرسال ملف PDF', done: false },
        { id: 'tk3', text: 'تفعيل النسخة الاحتياطية على الإيميل', done: false },
      ],
      locked: false,
      createdAt: now - 7200_000,
      updatedAt: now - 1800_000,
    },
  ];
}
