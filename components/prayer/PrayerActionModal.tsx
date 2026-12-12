"use client";

import { useState, useEffect, useId, useRef } from "react";
import {
  CheckCircle2,
  XCircle,
  AlertCircle,
  Undo2,
  Clock,
} from "lucide-react";
import Modal from "@/components/ui/Modal";
import { PRAYER_NAMES_ARABIC } from "@/lib/validations/prayer";
import { isPrayerMissed } from "@/lib/prayers/prayer-schedule";

const PRAYER_LOCATIONS = [
  { id: "mosque", label: "في المسجد / جماعة" },
  { id: "home", label: "في البيت / منفرد" },
  { id: "work", label: "العمل / المصلى" },
  { id: "other", label: "مكان آخر" },
] as const;

const LOCATION_LABELS_AR: Record<string, string> = {
  mosque: "في المسجد / جماعة",
  home: "في البيت / منفرد",
  work: "العمل / المصلى",
  other: "مكان آخر",
};

interface PrayerActionModalProps {
  isOpen: boolean;
  prayer: any | null;
  initialMode?: "prayed" | "missed";
  readOnly?: boolean;
  onClose: () => void;
  onSavePrayed: (details: {
    location: "mosque" | "home" | "work" | "other";
    withSunnah: boolean;
    notes: string | null;
  }) => Promise<void> | void;
  onSaveMissed: (reason: string) => Promise<void> | void;
  onResetPending?: () => Promise<void> | void;
}

export default function PrayerActionModal({
  isOpen,
  prayer,
  initialMode = "prayed",
  readOnly = false,
  onClose,
  onSavePrayed,
  onSaveMissed,
  onResetPending,
}: PrayerActionModalProps) {
  const [mode, setMode] = useState<"prayed" | "missed">(initialMode);
  const [location, setLocation] = useState<"mosque" | "home" | "work" | "other">(
    "mosque",
  );
  const [withSunnah, setWithSunnah] = useState(false);
  const [notes, setNotes] = useState("");
  const [missedReason, setMissedReason] = useState("");
  const [error, setError] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const notesId = useId();
  const reasonId = useId();
  const reasonErrorId = useId();
  const reasonRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (!isOpen || !prayer) return;
    const missed = isPrayerMissed(prayer);
    const derivedMode =
      initialMode === "missed" || (missed && initialMode !== "prayed")
        ? "missed"
        : "prayed";
    setMode(derivedMode);
    setLocation(
      prayer.location && prayer.location !== "missed"
        ? prayer.location
        : "mosque",
    );
    setWithSunnah(Boolean(prayer.withSunnah));
    setNotes(!missed ? prayer.notes || "" : "");
    setMissedReason(missed ? prayer.notes || "" : "");
    setError("");
    setIsSaving(false);
  }, [isOpen, prayer, initialMode]);

  if (!isOpen || !prayer) return null;

  const prayerName =
    prayer.nameArabic ||
    PRAYER_NAMES_ARABIC[prayer.prayerKey as keyof typeof PRAYER_NAMES_ARABIC] ||
    prayer.prayerKey;
  const currentlyMissed = isPrayerMissed(prayer);
  const currentlyDecided = Boolean(prayer.isCompleted || currentlyMissed);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly) return;

    if (mode === "missed") {
      const trimmed = missedReason.trim();
      if (!trimmed) {
        setError("اكتب سبب عدم أداء الصلاة عشان تتابعه وتتفاداه بعدين.");
        reasonRef.current?.focus();
        return;
      }
      setIsSaving(true);
      setError("");
      try {
        await onSaveMissed(trimmed);
        onClose();
      } catch {
        setError("تعذر حفظ السجل، حاول مرة أخرى.");
      } finally {
        setIsSaving(false);
      }
      return;
    }

    setIsSaving(true);
    setError("");
    try {
      await onSavePrayed({
        location,
        withSunnah,
        notes: notes.trim() || null,
      });
      onClose();
    } catch {
      setError("تعذر حفظ السجل، حاول مرة أخرى.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      maxWidth="sm"
      title={`تفاصيل صلاة ${prayerName}`}
      description={
        prayer.scheduledTime
          ? `موعد الأذان: ${prayer.scheduledTime}`
          : undefined
      }
    >
      {readOnly ? (
        <div className="space-y-3 text-xs text-right">
          <div className="flex items-center justify-between p-3 rounded-xl bg-zinc-900/70 border border-zinc-800">
            <span className="text-zinc-400">الحالة</span>
            {currentlyMissed ? (
              <span className="px-2.5 py-0.5 rounded-full bg-rose-500/15 border border-rose-500/30 text-rose-300 font-bold">
                ما اتصلتش
              </span>
            ) : (
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 font-bold">
                صليتها
              </span>
            )}
          </div>

          {currentlyMissed ? (
            <div className="p-3 rounded-xl bg-rose-950/20 border border-rose-500/25 space-y-1">
              <span className="text-rose-300 font-bold block">السبب:</span>
              <p className="text-zinc-200 leading-relaxed">
                {prayer.notes || "لم يُذكر سبب"}
              </p>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between p-3 rounded-xl bg-zinc-900/70 border border-zinc-800">
                <span className="text-zinc-400">موقع الصلاة</span>
                <span className="text-zinc-200 font-semibold">
                  {prayer.location
                    ? LOCATION_LABELS_AR[prayer.location] || prayer.location
                    : "غير محدد"}
                </span>
              </div>
              <div className="flex items-center justify-between p-3 rounded-xl bg-zinc-900/70 border border-zinc-800">
                <span className="text-zinc-400">السنن الرواتب</span>
                <span className="text-zinc-200 font-semibold">
                  {prayer.withSunnah ? "نعم، مع السنة" : "لا"}
                </span>
              </div>
              {prayer.notes && (
                <div className="p-3 rounded-xl bg-zinc-900/70 border border-zinc-800 space-y-1">
                  <span className="text-zinc-400 block">ملاحظات</span>
                  <p className="text-zinc-200 leading-relaxed">{prayer.notes}</p>
                </div>
              )}
            </>
          )}

          <p className="text-[11px] text-zinc-500 text-center pt-1">
            يمكن تعديل بيانات العبادات لليوم الحالي فقط.
          </p>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4 text-right" noValidate>
          {prayer.completedAt && !currentlyMissed && (
            <div className="flex items-center justify-between p-2.5 rounded-xl bg-zinc-900/70 border border-zinc-800 text-xs">
              <span className="text-zinc-400 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-emerald-400" />
                <span>وقت التسجيل</span>
              </span>
              <span className="font-mono text-zinc-200">
                {new Date(prayer.completedAt).toLocaleTimeString("ar-EG", {
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </span>
            </div>
          )}

          {/* Mode Toggle: Prayed vs Missed */}
          <div
            role="group"
            aria-label="حالة الصلاة"
            className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-zinc-900/90 border border-zinc-800"
          >
            <button
              type="button"
              onClick={() => {
                setMode("prayed");
                setError("");
              }}
              aria-pressed={mode === "prayed"}
              className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                mode === "prayed"
                  ? "bg-emerald-600/25 border border-emerald-500/40 text-emerald-200"
                  : "text-zinc-400 hover:text-zinc-200 border border-transparent"
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
              <span>صليتها</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("missed");
                setError("");
              }}
              aria-pressed={mode === "missed"}
              className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                mode === "missed"
                  ? "bg-rose-600/25 border border-rose-500/40 text-rose-200"
                  : "text-zinc-400 hover:text-zinc-200 border border-transparent"
              }`}
            >
              <XCircle className="w-3.5 h-3.5 text-rose-400" />
              <span>ما صليتهاش</span>
            </button>
          </div>

          {mode === "prayed" ? (
            <div className="space-y-3 text-xs">
              <div>
                <span className="block text-zinc-400 mb-1.5 font-medium">
                  موقع الصلاة
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {PRAYER_LOCATIONS.map((loc) => (
                    <button
                      key={loc.id}
                      type="button"
                      onClick={() => setLocation(loc.id)}
                      className={`py-2 px-3 rounded-xl border font-bold transition-colors cursor-pointer ${
                        location === loc.id
                          ? "bg-emerald-600/20 border-emerald-500/40 text-emerald-300"
                          : "bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-zinc-200"
                      }`}
                    >
                      {loc.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between pt-1">
                <label
                  htmlFor="prayer-sunnah-switch"
                  className="text-zinc-300 font-medium cursor-pointer"
                >
                  مع السنن الرواتب
                </label>
                <button
                  id="prayer-sunnah-switch"
                  type="button"
                  role="switch"
                  aria-checked={withSunnah}
                  onClick={() => setWithSunnah((prev) => !prev)}
                  className={`w-10 h-6 rounded-full transition-colors relative cursor-pointer ${
                    withSunnah ? "bg-emerald-600" : "bg-zinc-800"
                  }`}
                >
                  <span
                    className={`absolute top-1 w-4 h-4 rounded-full bg-white transition-transform ${
                      withSunnah ? "right-5" : "right-1"
                    }`}
                  />
                </button>
              </div>

              <div>
                <label
                  htmlFor={notesId}
                  className="block text-zinc-400 mb-1 font-medium"
                >
                  ملاحظات أو خواطر (اختياري)
                </label>
                <textarea
                  id={notesId}
                  name="prayer_notes"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="تدوين أي شعور أو ملاحظة..."
                  rows={2}
                  maxLength={500}
                  className="w-full p-2.5 rounded-xl bg-zinc-900/90 border border-zinc-800 text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-emerald-500 text-sm"
                />
              </div>
            </div>
          ) : (
            <div className="space-y-3 text-xs">
              <div className="space-y-1.5">
                <label
                  htmlFor={reasonId}
                  className="block text-zinc-200 font-bold"
                >
                  ليه ما صليتش {prayerName}؟{" "}
                  <span className="text-rose-400" aria-hidden="true">
                    *
                  </span>
                </label>
                <textarea
                  id={reasonId}
                  ref={reasonRef}
                  name="missed_prayer_reason"
                  rows={3}
                  maxLength={500}
                  required
                  autoFocus
                  value={missedReason}
                  aria-invalid={error ? "true" : undefined}
                  aria-describedby={error ? reasonErrorId : undefined}
                  onChange={(e) => {
                    setMissedReason(e.target.value);
                    if (error) setError("");
                  }}
                  placeholder="اكتب السبب عشان تتجنبه في الصلوات الجاية..."
                  className="w-full p-2.5 rounded-xl bg-zinc-900/90 border border-zinc-800 text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-rose-500 text-sm"
                />
                {error && (
                  <p
                    id={reasonErrorId}
                    role="alert"
                    className="flex items-center gap-1.5 text-xs text-rose-400 font-medium"
                  >
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{error}</span>
                  </p>
                )}
              </div>
            </div>
          )}

          <div className="flex items-center gap-2 pt-2 border-t border-zinc-800/80">
            {currentlyDecided && onResetPending && (
              <button
                type="button"
                disabled={isSaving}
                onClick={async () => {
                  setIsSaving(true);
                  try {
                    await onResetPending();
                    onClose();
                  } finally {
                    setIsSaving(false);
                  }
                }}
                className="flex items-center gap-1 px-3 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 text-xs font-semibold transition-colors cursor-pointer"
              >
                <Undo2 className="w-3.5 h-3.5" />
                <span>تراجع</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="px-4 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-400 text-xs font-semibold transition-colors cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className={`flex-1 py-2 rounded-xl text-white text-xs font-bold transition-colors shadow-lg cursor-pointer ${
                mode === "missed"
                  ? "bg-rose-600 hover:bg-rose-500 shadow-rose-600/20"
                  : "bg-emerald-600 hover:bg-emerald-500 shadow-emerald-600/20"
              }`}
            >
              {isSaving
                ? "جاري الحفظ..."
                : mode === "missed"
                  ? "حفظ (ما صليتهاش)"
                  : "حفظ"}
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}
