import React, { useRef, useState } from 'react';
import { Download, Fingerprint, Globe, HardDrive, Key, Mail, Palette, RefreshCw, Shield, Smartphone, Trash2, Upload, X } from 'lucide-react';
import { AppBackupData, AppSettings, ClipboardEntry, NoteItem, SectionFolder } from '../types';
import { DEFAULT_SETTINGS, downloadBlob, formatDateTime, hashPin, isBiometricAvailable, registerBiometricCredential } from '../utils/helpers';
import { LockModal } from './LockModal';
import JSZip from 'jszip';

interface SettingsModalProps {
  settings: AppSettings;
  sections: SectionFolder[];
  notes: NoteItem[];
  clipboard: ClipboardEntry[];
  onUpdateSettings: (s: AppSettings) => void;
  onImportBackup: (data: AppBackupData) => void;
  onClose: () => void;
  onNotify: (msg: string) => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  sections,
  notes,
  clipboard,
  onUpdateSettings,
  onImportBackup,
  onClose,
  onNotify,
}) => {
  const [activeTab, setActiveTab] = useState<'account' | 'security' | 'appearance' | 'clipboard' | 'install'>('account');
  const [showPinSetup, setShowPinSetup] = useState(false);
  const [bioAvailable, setBioAvailable] = useState<boolean | null>(null);
  const importRef = useRef<HTMLInputElement>(null);

  const update = (patch: Partial<AppSettings>) => onUpdateSettings({ ...settings, ...patch });

  const handleExportBackup = async () => {
    const data: AppBackupData = {
      version: 1,
      exportedAt: Date.now(),
      userEmail: settings.userEmail,
      sections,
      notes,
      clipboard,
      settings,
    };
    const json = JSON.stringify(data, null, 2);
    const zip = new JSZip();
    zip.file('modawin_backup.json', json);
    const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
    downloadBlob(blob, `modawin_backup_${new Date().toISOString().slice(0, 10)}.zip`);
    update({ lastBackupAt: Date.now() });
    onNotify('تم تصدير النسخة الاحتياطية بنجاح ✅');
  };

  const handleImportBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const ext = file.name.split('.').pop()?.toLowerCase();

    const readJson = (text: string) => {
      try {
        const data = JSON.parse(text) as AppBackupData;
        if (!data.version || !data.sections || !data.notes) {
          onNotify('ملف النسخة الاحتياطية غير صالح');
          return;
        }
        onImportBackup(data);
        onNotify('تمت استعادة النسخة الاحتياطية بنجاح ✅');
        onClose();
      } catch {
        onNotify('تعذر قراءة ملف النسخة الاحتياطية');
      }
    };

    if (ext === 'zip') {
      const reader = new FileReader();
      reader.onload = async () => {
        try {
          const zip = await JSZip.loadAsync(reader.result as ArrayBuffer);
          const jsonFile = zip.file('modawin_backup.json');
          if (!jsonFile) { onNotify('ملف النسخة الاحتياطية غير موجود داخل الـ ZIP'); return; }
          const text = await jsonFile.async('text');
          readJson(text);
        } catch {
          onNotify('تعذر فتح ملف الـ ZIP');
        }
      };
      reader.readAsArrayBuffer(file);
    } else {
      const reader = new FileReader();
      reader.onload = () => readJson(reader.result as string);
      reader.readAsText(file);
    }
  };

  const handleRegisterBiometric = async () => {
    const credId = await registerBiometricCredential(settings.userEmail);
    if (credId) {
      update({ biometricCredentialId: credId });
      onNotify('تم تسجيل البصمة بنجاح ✅');
    } else {
      onNotify('تعذر تسجيل البصمة. تأكد من دعم جهازك.');
    }
  };

  const checkBioAvailable = async () => {
    const avail = await isBiometricAvailable();
    setBioAvailable(avail);
  };

  const TABS = [
    { id: 'account' as const, label: 'الحساب', icon: Mail },
    { id: 'security' as const, label: 'الأمان', icon: Shield },
    { id: 'appearance' as const, label: 'المظهر', icon: Palette },
    { id: 'clipboard' as const, label: 'الحافظة', icon: HardDrive },
    { id: 'install' as const, label: 'التثبيت', icon: Smartphone },
  ];

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-3">
      <div className="w-full max-w-lg bg-slate-900 border border-slate-700 rounded-3xl shadow-2xl overflow-hidden animate-folder-open flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-700 bg-slate-950/40 shrink-0">
          <span className="font-bold text-amber-400">⚙️ الإعدادات</span>
          <button onClick={onClose} className="p-1.5 text-slate-400 hover:text-slate-200">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab bar */}
        <div className="flex overflow-x-auto gap-1 px-3 py-2 bg-slate-950/30 border-b border-slate-800 shrink-0">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition ${
                activeTab === id ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-300'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
            </button>
          ))}
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Account */}
          {activeTab === 'account' && (
            <div className="space-y-5">
              <div>
                <label className="block text-xs text-slate-400 font-semibold mb-1.5">البريد الإلكتروني:</label>
                <input
                  type="email"
                  value={settings.userEmail}
                  onChange={(e) => update({ userEmail: e.target.value })}
                  placeholder="your@email.com"
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2.5 text-sm text-slate-100 focus:outline-none focus:border-amber-400"
                  dir="ltr"
                />
              </div>

              <div className="rounded-2xl bg-slate-800/60 border border-slate-700 p-4 space-y-3">
                <h4 className="font-bold text-sm text-slate-200 flex items-center gap-2">
                  <Download className="w-4 h-4 text-amber-400" />
                  النسخة الاحتياطية
                </h4>
                {settings.lastBackupAt && (
                  <p className="text-xs text-slate-500">
                    آخر نسخة احتياطية: {formatDateTime(settings.lastBackupAt)}
                  </p>
                )}
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handleExportBackup}
                    className="flex-1 py-2.5 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-xs font-bold flex items-center justify-center gap-1.5"
                  >
                    <Download className="w-4 h-4" />
                    تصدير النسخة الاحتياطية
                  </button>
                  <label className="flex-1 py-2.5 rounded-xl bg-indigo-500/20 border border-indigo-500/40 text-indigo-300 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer">
                    <Upload className="w-4 h-4" />
                    استيراد نسخة احتياطية
                    <input ref={importRef} type="file" accept=".json,.zip" className="hidden" onChange={handleImportBackup} />
                  </label>
                </div>
                <p className="text-[11px] text-slate-500">
                  الملف يتضمن جميع ملاحظاتك وأقسامك وإعداداتك مضغوطاً كـ ZIP
                </p>
              </div>
            </div>
          )}

          {/* Security */}
          {activeTab === 'security' && (
            <div className="space-y-4">
              <div className="rounded-2xl bg-slate-800/60 border border-slate-700 p-4 space-y-3">
                <h4 className="font-bold text-sm text-slate-200 flex items-center gap-2">
                  <Key className="w-4 h-4 text-amber-400" />
                  رمز الدخول الرئيسي (PIN)
                </h4>
                <p className="text-xs text-slate-400">
                  {settings.masterPinHash ? 'تم تعيين رمز دخول رئيسي ✅' : 'لم يتم تعيين رمز دخول بعد'}
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setShowPinSetup(true)}
                    className="flex-1 py-2.5 rounded-xl bg-amber-500/20 border border-amber-400/40 text-amber-300 text-xs font-bold"
                  >
                    {settings.masterPinHash ? '🔄 تغيير رمز الدخول' : '+ تعيين رمز دخول'}
                  </button>
                  {settings.masterPinHash && (
                    <button
                      type="button"
                      onClick={() => { if (confirm('هل تريد إزالة رمز الدخول؟')) update({ masterPinHash: '', biometricCredentialId: undefined }); }}
                      className="py-2.5 px-3 rounded-xl bg-rose-500/20 text-rose-400 text-xs"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              <div className="rounded-2xl bg-slate-800/60 border border-slate-700 p-4 space-y-3">
                <h4 className="font-bold text-sm text-slate-200 flex items-center gap-2">
                  <Fingerprint className="w-4 h-4 text-indigo-400" />
                  بصمة الجهاز (Biometric)
                </h4>
                {bioAvailable === null && (
                  <button type="button" onClick={checkBioAvailable} className="text-xs text-indigo-300 underline">
                    تحقق من دعم جهازك للبصمة
                  </button>
                )}
                {bioAvailable === false && (
                  <p className="text-xs text-slate-500">جهازك أو متصفحك لا يدعم البصمة حالياً</p>
                )}
                {bioAvailable === true && (
                  <>
                    <p className="text-xs text-slate-400">
                      {settings.biometricCredentialId ? 'تم تسجيل البصمة ✅' : 'جهازك يدعم البصمة — يمكنك تسجيلها الآن'}
                    </p>
                    <button
                      type="button"
                      onClick={handleRegisterBiometric}
                      className="w-full py-2.5 rounded-xl bg-indigo-500/20 border border-indigo-400/40 text-indigo-300 text-xs font-bold"
                    >
                      {settings.biometricCredentialId ? '🔄 إعادة تسجيل البصمة' : '+ تسجيل البصمة'}
                    </button>
                    {settings.biometricCredentialId && (
                      <button
                        type="button"
                        onClick={() => update({ biometricCredentialId: undefined })}
                        className="w-full py-2 rounded-xl bg-rose-500/15 text-rose-400 text-xs"
                      >
                        إلغاء تسجيل البصمة
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>
          )}

          {/* Appearance */}
          {activeTab === 'appearance' && (
            <div className="space-y-4">
              <div>
                <label className="block text-xs text-slate-400 font-semibold mb-2">لغة الواجهة:</label>
                <div className="flex gap-2">
                  {(['ar', 'en'] as const).map((lang) => (
                    <button
                      key={lang}
                      type="button"
                      onClick={() => update({ uiLang: lang })}
                      className={`flex-1 py-2.5 rounded-xl text-sm font-bold ${
                        settings.uiLang === lang ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      {lang === 'ar' ? 'العربية 🇸🇦' : 'English 🇬🇧'}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Clipboard */}
          {activeTab === 'clipboard' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between p-3 rounded-xl bg-slate-800/60 border border-slate-700">
                <div>
                  <p className="text-sm font-semibold text-slate-200">مراقبة الحافظة</p>
                  <p className="text-xs text-slate-400">حفظ ما تنسخه تلقائياً</p>
                </div>
                <button
                  type="button"
                  onClick={() => update({ clipboardMonitorEnabled: !settings.clipboardMonitorEnabled })}
                  className={`w-12 h-6 rounded-full transition ${
                    settings.clipboardMonitorEnabled ? 'bg-emerald-500' : 'bg-slate-600'
                  }`}
                >
                  <span className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${
                    settings.clipboardMonitorEnabled ? 'translate-x-6' : 'translate-x-0.5'
                  }`} />
                </button>
              </div>

              <div>
                <p className="text-xs text-slate-400 font-semibold mb-2">الوضع الافتراضي للحافظة:</p>
                <div className="flex gap-2">
                  {(['temporary', 'permanent'] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => update({ clipboardDefaultMode: mode })}
                      className={`flex-1 py-2.5 rounded-xl text-xs font-bold ${
                        settings.clipboardDefaultMode === mode ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      {mode === 'temporary' ? '⏳ مؤقت (24 ساعة)' : '📌 دائم'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between p-3 rounded-xl bg-slate-800/60 border border-slate-700">
                <div>
                  <p className="text-sm font-semibold text-slate-200">لوحة عائمة (Floating Pad)</p>
                  <p className="text-xs text-slate-400">زر عائم للوصول السريع للحافظة</p>
                </div>
                <button
                  type="button"
                  onClick={() => update({ floatingPadEnabled: !settings.floatingPadEnabled })}
                  className={`w-12 h-6 rounded-full transition ${
                    settings.floatingPadEnabled ? 'bg-emerald-500' : 'bg-slate-600'
                  }`}
                >
                  <span className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${
                    settings.floatingPadEnabled ? 'translate-x-6' : 'translate-x-0.5'
                  }`} />
                </button>
              </div>
            </div>
          )}

          {/* Install / PWA */}
          {activeTab === 'install' && (
            <div className="space-y-4">
              <div className="rounded-2xl bg-gradient-to-br from-amber-900/30 to-indigo-900/30 border border-amber-500/30 p-5 space-y-3">
                <h4 className="font-bold text-amber-300 flex items-center gap-2">
                  <Smartphone className="w-5 h-5" />
                  تثبيت التطبيق على الأندرويد
                </h4>
                <ol className="text-sm text-slate-300 space-y-2 list-decimal list-inside">
                  <li>افتح الرابط في متصفح <strong>Chrome</strong> على أندرويد</li>
                  <li>اضغط ⋮ (القائمة) ثم اختر "إضافة إلى الشاشة الرئيسية"</li>
                  <li>اضغط "إضافة" وسيظهر التطبيق كأيقونة على الهاتف</li>
                </ol>
                <div className="bg-slate-900/60 rounded-xl p-3 text-xs text-slate-400 mt-2">
                  بعد التثبيت ستحصل على: تجربة تطبيق كاملة، وصول للكاميرا والميكروفون، وعمل بدون إنترنت (Offline)
                </div>
              </div>

              <div className="rounded-2xl bg-slate-800/50 border border-slate-700 p-4 space-y-3">
                <h4 className="font-bold text-slate-200 flex items-center gap-2">
                  <Globe className="w-4 h-4 text-cyan-400" />
                  إضافة للمتصفح كإضافة
                </h4>
                <p className="text-xs text-slate-400">
                  يمكنك فتح التطبيق كصفحة مثبتة (Pinned Tab) في Chrome أو Firefox للوصول السريع منه دائماً.
                </p>
              </div>

              <div className="rounded-2xl bg-slate-800/50 border border-slate-700 p-4 space-y-2">
                <h4 className="font-bold text-slate-200 text-sm">ملاحظات بشأن الكيبورد:</h4>
                <p className="text-xs text-slate-400 leading-relaxed">
                  مُدوِّن برو يعمل مباشرة في أي تطبيق نص عبر "مشاركة" من التطبيق الآخر → اختر مُدوِّن برو. كذلك يمكنك نسخ نص من أي مكان وسيُحفظ تلقائياً في الحافظة الذكية.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* PIN Setup Modal */}
      {showPinSetup && (
        <LockModal
          mode="setup"
          itemName="الإعدادات الرئيسية"
          userEmail={settings.userEmail}
          onSuccess={(pinHash, credId) => {
            update({
              masterPinHash: pinHash || settings.masterPinHash,
              biometricCredentialId: credId || settings.biometricCredentialId,
            });
            setShowPinSetup(false);
            onNotify('تم تعيين رمز الدخول بنجاح 🔐');
          }}
          onCancel={() => setShowPinSetup(false)}
        />
      )}
    </div>
  );
};
