export interface SpellIssue {
  original: string;
  suggestion: string;
  reason: string;
}

const COMMON_ARABIC_FIXES: Array<[RegExp, string, string]> = [
  [/\bانشاء\s+الله\b/g, 'إن شاء الله', 'تُكتب «إن شاء الله» منفصلة'],
  [/\bان\s+شاء\s+الله\b/g, 'إن شاء الله', 'تُكتب بهمزة قطع «إن»'],
  [/\bاللة\b/g, 'الله', 'تنتهي لفظ الجلالة بالهاء «الله»'],
  [/\bهذة\b/g, 'هذه', 'تنتهي اسم الإشارة بالهاء «هذه»'],
  [/\bلكى\b/g, 'لكي', 'تنتهي بالياء «لكي»'],
  [/\bعلى\s+شان\b/g, 'علشان', 'دمج صحيح للكلمة'],
  [/\bمسؤل\b/g, 'مسؤول', 'همزة متوسطة على واو «مسؤول»'],
  [/\bشئ\b/g, 'شيء', 'الهمزة على السطر «شيء»'],
  [/\bايام\b/g, 'أيام', 'تُكتب بهمزة قطع «أيام»'],
  [/\bاكثر\b/g, 'أكثر', 'تُكتب بهمزة قطع «أكثر»'],
  [/\bاضافة\b/g, 'إضافة', 'تُكتب بهمزة قطع مكسورة «إضافة»'],
  [/\bملاحظه\b/g, 'ملاحظة', 'التاء المربوطة في «ملاحظة»'],
  [/\bالمكتبه\b/g, 'المكتبة', 'التاء المربوطة في «المكتبة»'],
];

const COMMON_ENGLISH_FIXES: Array<[RegExp, string, string]> = [
  [/\bteh\b/gi, 'the', 'Common English typo'],
  [/\brecieve\b/gi, 'receive', 'i before e except after c'],
  [/\bseperate\b/gi, 'separate', 'Spelling: separate'],
  [/\boccured\b/gi, 'occurred', 'Double r in occurred'],
  [/\buntill\b/gi, 'until', 'Single l in until'],
  [/\bdefinately\b/gi, 'definitely', 'Spelling: definitely'],
  [/\bwich\b/gi, 'which', 'Spelling: which'],
  [/\bim\b/g, "I'm", 'Capitalize & apostrophe'],
];

export function checkSpelling(text: string): SpellIssue[] {
  const issues: SpellIssue[] = [];
  for (const [regex, suggestion, reason] of [...COMMON_ARABIC_FIXES, ...COMMON_ENGLISH_FIXES]) {
    const match = text.match(regex);
    if (match) {
      issues.push({
        original: match[0],
        suggestion,
        reason,
      });
    }
  }
  return issues;
}

export function applyAllSpellFixes(text: string): string {
  let out = text;
  for (const [regex, suggestion] of [...COMMON_ARABIC_FIXES, ...COMMON_ENGLISH_FIXES]) {
    out = out.replace(regex, suggestion);
  }
  return out;
}

const OFFLINE_DICT: Record<string, string> = {
  'ملاحظة': 'Note',
  'ملاحظات': 'Notes',
  'ملف': 'File',
  'مستند': 'Document',
  'المهام': 'Tasks',
  'المشاريع': 'Projects',
  'الدراسة': 'Study',
  'العمل': 'Work',
  'حفظ': 'Save',
  'تعديل': 'Edit',
  'حذف': 'Delete',
  'طباعة': 'Print',
  'مشاركة': 'Share',
  'التاريخ': 'Date',
  'الوقت': 'Time',
  'شكراً': 'Thank you',
  'مرحباً': 'Hello',
  note: 'ملاحظة',
  notes: 'ملاحظات',
  file: 'ملف',
  document: 'مستند',
  tasks: 'المهام',
  projects: 'المشاريع',
  study: 'الدراسة',
  work: 'العمل',
  save: 'حفظ',
  edit: 'تعديل',
  delete: 'حذف',
  print: 'طباعة',
  share: 'مشاركة',
  hello: 'مرحباً',
  welcome: 'أهلاً وسهلاً',
};

export async function translateText(
  text: string,
  from: 'ar' | 'en',
  to: 'ar' | 'en'
): Promise<{ translated: string; source: 'online' | 'offline' }> {
  const trimmed = text.trim();
  if (!trimmed) return { translated: '', source: 'offline' };

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(trimmed.slice(0, 480))}&langpair=${from}|${to}`;
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timeout);
    if (res.ok) {
      const data = await res.json();
      const translated = data?.responseData?.translatedText;
      if (translated && typeof translated === 'string') {
        return { translated, source: 'online' };
      }
    }
  } catch {
    // Fallback to offline dictionary below
  }

  const words = trimmed.split(/\s+/);
  const mapped = words.map((w) => OFFLINE_DICT[w.toLowerCase()] || OFFLINE_DICT[w] || w);
  return {
    translated: mapped.join(' '),
    source: 'offline',
  };
}
