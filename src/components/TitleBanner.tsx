import React from 'react';
import { TitleShape } from '../types';

interface TitleBannerProps {
  title: string;
  shape: TitleShape;
  onChange: (value: string) => void;
  placeholder?: string;
  fontFamily?: string;
}

export const TITLE_SHAPE_OPTIONS: { id: TitleShape; labelAr: string; labelEn: string }[] = [
  { id: 'plain', labelAr: 'بسيط', labelEn: 'Plain' },
  { id: 'ribbon', labelAr: 'شريط ذهبي', labelEn: 'Ribbon' },
  { id: 'pill', labelAr: 'كبسولة', labelEn: 'Pill' },
  { id: 'double-line', labelAr: 'خط مزدوج', labelEn: 'Double Line' },
  { id: 'gradient-card', labelAr: 'بطاقة متدرجة', labelEn: 'Gradient' },
  { id: 'brackets', labelAr: 'أقواس مزخرفة', labelEn: 'Brackets' },
  { id: 'dashed-tag', labelAr: 'إطار متقطع', labelEn: 'Dashed' },
];

export const TitleBanner: React.FC<TitleBannerProps> = ({
  title,
  shape,
  onChange,
  placeholder = 'عنوان الملاحظة...',
  fontFamily,
}) => {
  const wrapperClass: Record<TitleShape, string> = {
    plain: 'border-b border-slate-700/70 pb-2',
    ribbon:
      'relative bg-gradient-to-l from-amber-500/20 via-amber-400/10 to-transparent border-r-4 border-l-4 border-amber-400 px-4 py-2.5 rounded-lg shadow-inner',
    pill: 'bg-slate-800/90 border border-emerald-400/50 rounded-full px-5 py-2 shadow-md',
    'double-line': 'border-y-4 border-double border-amber-400/70 py-2 px-3 bg-slate-900/40',
    'gradient-card':
      'bg-gradient-to-r from-indigo-600/35 via-violet-600/25 to-amber-500/25 border border-indigo-400/40 rounded-2xl px-4 py-3 shadow-lg',
    brackets:
      'relative px-6 py-2 bg-slate-800/50 rounded-xl before:content-["﴿"] before:absolute before:right-2 before:top-1.5 before:text-amber-400 before:text-xl after:content-["﴾"] after:absolute after:left-2 after:top-1.5 after:text-amber-400 after:text-xl',
    'dashed-tag': 'border-2 border-dashed border-cyan-400/70 rounded-xl px-4 py-2 bg-cyan-950/20',
  };

  return (
    <div className={wrapperClass[shape] || wrapperClass.plain}>
      <input
        type="text"
        value={title}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        style={{ fontFamily }}
        className="w-full bg-transparent text-lg sm:text-xl font-bold text-slate-100 placeholder:text-slate-500 focus:outline-none text-center"
      />
    </div>
  );
};
