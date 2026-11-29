import React, { useEffect, useRef, useState } from 'react';
import { Camera, Check, Mic, MicOff, RefreshCw, Square, Upload, Volume2, X } from 'lucide-react';
import { AudioAttachment, ImageAttachment } from '../types';
import { uid } from '../utils/helpers';

interface CameraAndVoiceModalProps {
  mode: 'camera' | 'voice' | 'speech';
  onClose: () => void;
  onAddImage: (img: ImageAttachment) => void;
  onAddAudio: (audio: AudioAttachment) => void;
  onInsertTranscript: (text: string) => void;
}

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export const CameraAndVoiceModal: React.FC<CameraAndVoiceModalProps> = ({
  mode,
  onClose,
  onAddImage,
  onAddAudio,
  onInsertTranscript,
}) => {
  // Camera states
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraError, setCameraError] = useState('');
  const [capturedUrl, setCapturedUrl] = useState<string | null>(null);

  // Audio recording states
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [recordedAudioUrl, setRecordedAudioUrl] = useState<string | null>(null);
  const [recordedDataUrl, setRecordedDataUrl] = useState<string | null>(null);
  const [audioError, setAudioError] = useState('');

  // Speech-to-text states
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const [speechLang, setSpeechLang] = useState<'ar-SA' | 'en-US'>('ar-SA');
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [speechError, setSpeechError] = useState('');

  useEffect(() => {
    if (mode !== 'camera') return;
    let cancelled = false;

    const startCam = async () => {
      try {
        setCameraError('');
        streamRef.current?.getTracks().forEach((t) => t.stop());
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      } catch {
        setCameraError('تعذر فتح الكاميرا مباشرة من المتصفح. يمكنك استخدام زر التقاط/رفع صورة أدناه.');
      }
    };

    startCam();
    return () => {
      cancelled = true;
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, [mode, facingMode]);

  useEffect(() => {
    if (!isRecording) return;
    const timer = setInterval(() => setRecordSeconds((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [isRecording]);

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const capturePhoto = () => {
    const video = videoRef.current;
    if (!video) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      setCapturedUrl(canvas.toDataURL('image/jpeg', 0.9));
    }
  };

  const handleFileCapture = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCapturedUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const startVoiceRecording = async () => {
    try {
      setAudioError('');
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];
      const mr = new MediaRecorder(stream);
      mediaRecorderRef.current = mr;
      mr.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      mr.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: mr.mimeType || 'audio/webm' });
        const objUrl = URL.createObjectURL(blob);
        setRecordedAudioUrl(objUrl);
        const reader = new FileReader();
        reader.onload = () => {
          if (typeof reader.result === 'string') setRecordedDataUrl(reader.result);
        };
        reader.readAsDataURL(blob);
        stream.getTracks().forEach((t) => t.stop());
      };
      setRecordSeconds(0);
      mr.start();
      setIsRecording(true);
    } catch {
      setAudioError('تعذر الوصول للميكروفون. يرجى منح صلاحية الميكروفون في المتصفح.');
    }
  };

  const stopVoiceRecording = () => {
    mediaRecorderRef.current?.stop();
    setIsRecording(false);
  };

  const toggleSpeechRecognition = () => {
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      setSpeechError('متصفحك الحالي لا يدعم تحويل الصوت المباشر إلى نص (Web Speech API). جرب Chrome على الأندرويد.');
      return;
    }

    setSpeechError('');
    const rec = new SpeechRec();
    rec.lang = speechLang;
    rec.continuous = true;
    rec.interimResults = true;
    rec.onresult = (event) => {
      let combined = '';
      for (let i = 0; i < event.results.length; i++) {
        combined += event.results[i][0].transcript + ' ';
      }
      setTranscript(combined.trim());
    };
    rec.onerror = (ev) => {
      setSpeechError(`خطأ في التعرف الصوتي: ${ev.error}`);
      setIsListening(false);
    };
    rec.onend = () => setIsListening(false);
    recognitionRef.current = rec;
    rec.start();
    setIsListening(true);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4">
      <div className="w-full max-w-lg bg-slate-900 border border-slate-700/80 rounded-3xl shadow-2xl overflow-hidden animate-folder-open">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800">
          <div className="flex items-center gap-2 text-amber-400 font-bold">
            {mode === 'camera' && <Camera className="w-5 h-5" />}
            {mode === 'voice' && <Volume2 className="w-5 h-5" />}
            {mode === 'speech' && <Mic className="w-5 h-5" />}
            <span>
              {mode === 'camera' && 'التقاط صورة بالكاميرا'}
              {mode === 'voice' && 'تسجيل ملاحظة صوتية'}
              {mode === 'speech' && 'تحويل الصوت إلى كتابة'}
            </span>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-full hover:bg-slate-800 text-slate-400">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {mode === 'camera' && (
            <>
              {capturedUrl ? (
                <img src={capturedUrl} alt="Captured" className="w-full max-h-72 object-contain rounded-2xl bg-black" />
              ) : (
                <div className="relative rounded-2xl overflow-hidden bg-black aspect-video flex items-center justify-center">
                  <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-cover" />
                  {cameraError && (
                    <p className="absolute inset-x-4 text-center text-sm text-amber-300 bg-slate-950/85 p-3 rounded-xl">
                      {cameraError}
                    </p>
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-center gap-2">
                {!capturedUrl ? (
                  <>
                    <button
                      type="button"
                      onClick={capturePhoto}
                      className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500 text-slate-950 font-bold hover:bg-amber-400"
                    >
                      <Camera className="w-4 h-4" />
                      التقاط صورة
                    </button>
                    <button
                      type="button"
                      onClick={() => setFacingMode((m) => (m === 'environment' ? 'user' : 'environment'))}
                      className="flex items-center gap-1.5 px-3 py-2.5 rounded-xl bg-slate-800 text-slate-200 hover:bg-slate-700"
                    >
                      <RefreshCw className="w-4 h-4" />
                      تبديل الكاميرا
                    </button>
                    <label className="flex items-center gap-1.5 px-3 py-2.5 rounded-xl bg-indigo-600/30 border border-indigo-500/40 text-indigo-200 cursor-pointer hover:bg-indigo-600/40">
                      <Upload className="w-4 h-4" />
                      كاميرا الجهاز / صورة
                      <input type="file" accept="image/*" capture="environment" className="hidden" onChange={handleFileCapture} />
                    </label>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        onAddImage({
                          id: uid('img'),
                          name: `camera_${new Date().toLocaleTimeString()}.jpg`,
                          dataUrl: capturedUrl,
                          createdAt: Date.now(),
                        });
                        onClose();
                      }}
                      className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-500 text-slate-950 font-bold hover:bg-emerald-400"
                    >
                      <Check className="w-4 h-4" />
                      إضافة للملاحظة
                    </button>
                    <button
                      type="button"
                      onClick={() => setCapturedUrl(null)}
                      className="px-4 py-2.5 rounded-xl bg-slate-800 text-slate-200 hover:bg-slate-700"
                    >
                      إعادة التقاط
                    </button>
                  </>
                )}
              </div>
            </>
          )}

          {mode === 'voice' && (
            <div className="space-y-4 text-center">
              <div className="py-6 rounded-2xl bg-slate-950/70 border border-slate-800">
                <div className="text-3xl font-mono font-bold text-amber-400">
                  {String(Math.floor(recordSeconds / 60)).padStart(2, '0')}:
                  {String(recordSeconds % 60).padStart(2, '0')}
                </div>
                <p className="text-xs text-slate-400 mt-2">
                  {isRecording ? 'جاري التسجيل الصوتي...' : 'اضغط لبدء تسجيل ملاحظة صوتية'}
                </p>
              </div>

              {audioError && <p className="text-sm text-rose-400">{audioError}</p>}

              {recordedAudioUrl && (
                <audio controls src={recordedAudioUrl} className="w-full" />
              )}

              <div className="flex justify-center gap-3">
                {!isRecording ? (
                  <button
                    type="button"
                    onClick={startVoiceRecording}
                    className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-rose-500 text-white font-bold hover:bg-rose-400"
                  >
                    <Mic className="w-4 h-4" />
                    بدء التسجيل
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={stopVoiceRecording}
                    className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-500 text-slate-950 font-bold hover:bg-amber-400"
                  >
                    <Square className="w-4 h-4" />
                    إيقاف التسجيل
                  </button>
                )}

                {recordedDataUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      onAddAudio({
                        id: uid('aud'),
                        name: `تسجيل صوتي (${recordSeconds}ث)`,
                        dataUrl: recordedDataUrl,
                        durationSec: recordSeconds,
                        createdAt: Date.now(),
                      });
                      onClose();
                    }}
                    className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-500 text-slate-950 font-bold hover:bg-emerald-400"
                  >
                    <Check className="w-4 h-4" />
                    حفظ بالملاحظة
                  </button>
                )}
              </div>
            </div>
          )}

          {mode === 'speech' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm text-slate-300">لغة الإملاء الصوتي:</span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setSpeechLang('ar-SA')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold ${
                      speechLang === 'ar-SA' ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    العربية
                  </button>
                  <button
                    type="button"
                    onClick={() => setSpeechLang('en-US')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold ${
                      speechLang === 'en-US' ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    English
                  </button>
                </div>
              </div>

              <textarea
                value={transcript}
                onChange={(e) => setTranscript(e.target.value)}
                rows={5}
                dir={speechLang === 'ar-SA' ? 'rtl' : 'ltr'}
                placeholder="سيظهر النص المحول من صوتك هنا مباشرة ويمكنك تعديله قبل الإدراج..."
                className="w-full rounded-2xl bg-slate-950 border border-slate-700 p-3 text-slate-100 text-sm focus:outline-none focus:border-amber-400"
              />

              {speechError && <p className="text-xs text-rose-400">{speechError}</p>}

              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={toggleSpeechRecognition}
                  className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold ${
                    isListening ? 'bg-rose-500 text-white animate-pulse' : 'bg-indigo-500 text-white hover:bg-indigo-400'
                  }`}
                >
                  {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                  {isListening ? 'إيقاف الاستماع' : 'ابدأ التحدث الآن'}
                </button>

                <button
                  type="button"
                  disabled={!transcript.trim()}
                  onClick={() => {
                    onInsertTranscript(transcript.trim());
                    onClose();
                  }}
                  className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-500 text-slate-950 font-bold disabled:opacity-40 hover:bg-emerald-400"
                >
                  <Check className="w-4 h-4" />
                  إدراج في الملاحظة
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
