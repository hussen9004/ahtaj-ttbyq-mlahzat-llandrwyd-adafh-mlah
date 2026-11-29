import React, { useEffect, useRef, useState } from 'react';
import { Check, Delete, Fingerprint, Lock, X } from 'lucide-react';
import { hashPin, isBiometricAvailable, registerBiometricCredential, verifyBiometricCredential } from '../utils/helpers';

interface LockModalProps {
  mode: 'verify' | 'setup';
  existingPinHash?: string;
  existingCredentialId?: string;
  itemName?: string;
  userEmail?: string;
  onSuccess: (pinHash?: string, credentialId?: string) => void;
  onCancel: () => void;
}

export const LockModal: React.FC<LockModalProps> = ({
  mode,
  existingPinHash,
  existingCredentialId,
  itemName = 'الملاحظة',
  userEmail = '',
  onSuccess,
  onCancel,
}) => {
  const [digits, setDigits] = useState<string[]>([]);
  const [confirmDigits, setConfirmDigits] = useState<string[]>([]);
  const [phase, setPhase] = useState<'enter' | 'confirm'>('enter');
  const [error, setError] = useState('');
  const [biometricAvailable, setBiometricAvailable] = useState(false);
  const [checkingBio, setCheckingBio] = useState(false);
  const shakeRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    isBiometricAvailable().then(setBiometricAvailable);
  }, []);

  const PIN_LENGTH = 4;

  const triggerShake = () => {
    const el = shakeRef.current;
    if (!el) return;
    el.classList.add('animate-bounce');
    setTimeout(() => el.classList.remove('animate-bounce'), 400);
  };

  const handleDigit = (d: string) => {
    setError('');
    if (phase === 'enter') {
      if (digits.length >= PIN_LENGTH) return;
      const next = [...digits, d];
      setDigits(next);
      if (next.length === PIN_LENGTH) {
        setTimeout(() => handlePinComplete(next.join('')), 120);
      }
    } else {
      if (confirmDigits.length >= PIN_LENGTH) return;
      const next = [...confirmDigits, d];
      setConfirmDigits(next);
      if (next.length === PIN_LENGTH) {
        setTimeout(() => handleConfirmComplete(next.join('')), 120);
      }
    }
  };

  const handleDelete = () => {
    setError('');
    if (phase === 'enter') setDigits((p) => p.slice(0, -1));
    else setConfirmDigits((p) => p.slice(0, -1));
  };

  const handlePinComplete = (pin: string) => {
    if (mode === 'verify') {
      if (!existingPinHash) {
        onSuccess();
        return;
      }
      if (hashPin(pin) === existingPinHash) {
        onSuccess();
      } else {
        setDigits([]);
        setError('رمز الدخول غير صحيح. حاول مجدداً.');
        triggerShake();
      }
    } else {
      // setup: go to confirm phase
      setPhase('confirm');
    }
  };

  const handleConfirmComplete = (confirmPin: string) => {
    if (confirmPin === digits.join('')) {
      const pinHash = hashPin(confirmPin);
      onSuccess(pinHash, undefined);
    } else {
      setConfirmDigits([]);
      setDigits([]);
      setPhase('enter');
      setError('الرمزان غير متطابقان. حاول مجدداً.');
      triggerShake();
    }
  };

  const handleBiometric = async () => {
    setCheckingBio(true);
    setError('');
    try {
      if (mode === 'verify' && existingCredentialId) {
        const ok = await verifyBiometricCredential(existingCredentialId);
        if (ok) {
          onSuccess();
        } else {
          setError('فشل التحقق بالبصمة. استخدم رمز الدخول.');
        }
      } else if (mode === 'setup') {
        const credId = await registerBiometricCredential(userEmail);
        if (credId) {
          onSuccess(digits.length === PIN_LENGTH ? hashPin(digits.join('')) : existingPinHash, credId);
        } else {
          setError('تعذر تسجيل البصمة. تأكد من دعم جهازك لهذه الخاصية.');
        }
      }
    } finally {
      setCheckingBio(false);
    }
  };

  const currentDigits = phase === 'confirm' ? confirmDigits : digits;

  return (
    <div className="fixed inset-0 z-[70] bg-slate-950/90 backdrop-blur-lg flex items-center justify-center p-4">
      <div className="w-full max-w-xs bg-gradient-to-b from-slate-800 to-slate-900 border border-slate-700 rounded-3xl shadow-2xl overflow-hidden animate-folder-open">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-700/50">
          <div className="flex items-center gap-2 text-amber-400">
            <Lock className="w-5 h-5" />
            <span className="font-bold text-sm">
              {mode === 'verify' ? `قفل ${itemName}` : phase === 'enter' ? 'تعيين رمز دخول جديد' : 'تأكيد الرمز'}
            </span>
          </div>
          <button onClick={onCancel} className="p-1.5 rounded-full hover:bg-slate-700 text-slate-400">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          {/* Subtitle */}
          <p className="text-center text-xs text-slate-400">
            {mode === 'verify'
              ? `أدخل رمز الدخول لفتح ${itemName}`
              : phase === 'enter'
              ? 'أدخل رمزاً مكوناً من 4 أرقام'
              : 'أعد إدخال الرمز للتأكيد'}
          </p>

          {/* PIN Dots */}
          <div ref={shakeRef} className="flex justify-center gap-4">
            {Array.from({ length: PIN_LENGTH }).map((_, i) => (
              <div
                key={i}
                className={`w-4 h-4 rounded-full border-2 transition-all duration-150 ${
                  i < currentDigits.length
                    ? 'bg-amber-400 border-amber-400 scale-110'
                    : 'bg-transparent border-slate-500'
                }`}
              />
            ))}
          </div>

          {/* Error */}
          {error && (
            <p className="text-center text-xs text-rose-400 bg-rose-500/10 rounded-xl px-3 py-2">
              {error}
            </p>
          )}

          {/* Numpad */}
          <div className="grid grid-cols-3 gap-3">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => handleDigit(d)}
                className="h-14 rounded-2xl bg-slate-700/80 hover:bg-slate-600 active:bg-amber-500 active:text-slate-950 text-xl font-bold text-slate-100 transition-all duration-100 shadow"
              >
                {d}
              </button>
            ))}
            {/* Biometric */}
            {biometricAvailable ? (
              <button
                type="button"
                onClick={handleBiometric}
                disabled={checkingBio}
                className="h-14 rounded-2xl bg-indigo-700/50 hover:bg-indigo-600 text-indigo-200 flex items-center justify-center transition"
                title="بصمة الجهاز"
              >
                {checkingBio ? (
                  <div className="w-5 h-5 border-2 border-indigo-300 border-t-transparent rounded-full animate-spin" />
                ) : (
                  <Fingerprint className="w-6 h-6" />
                )}
              </button>
            ) : (
              <div className="h-14" />
            )}
            <button
              type="button"
              onClick={() => handleDigit('0')}
              className="h-14 rounded-2xl bg-slate-700/80 hover:bg-slate-600 active:bg-amber-500 active:text-slate-950 text-xl font-bold text-slate-100 transition-all duration-100 shadow"
            >
              0
            </button>
            <button
              type="button"
              onClick={handleDelete}
              className="h-14 rounded-2xl bg-slate-700/50 hover:bg-slate-600 text-slate-300 flex items-center justify-center transition"
            >
              <Delete className="w-5 h-5" />
            </button>
          </div>

          {/* Register biometric in setup mode */}
          {mode === 'setup' && biometricAvailable && digits.length === PIN_LENGTH && phase === 'confirm' && (
            <button
              type="button"
              onClick={handleBiometric}
              className="w-full py-3 rounded-2xl bg-indigo-600/30 border border-indigo-500/50 text-indigo-200 text-sm font-semibold flex items-center justify-center gap-2 hover:bg-indigo-600/40"
            >
              <Fingerprint className="w-5 h-5" />
              تفعيل البصمة أيضاً (اختياري)
            </button>
          )}

          {/* Cancel */}
          {mode === 'verify' && (
            <button
              type="button"
              onClick={onCancel}
              className="w-full py-2 text-xs text-slate-500 hover:text-slate-300"
            >
              إلغاء / العودة
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
