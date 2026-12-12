"use client";

import { useState, useEffect } from "react";
import { Check, RotateCcw, Settings } from "lucide-react";
import Modal from "@/components/ui/Modal";
import TimePickerField from "@/components/ui/TimePickerField";
import { FALLBACK_PRAYER_SCHEDULE } from "@/lib/prayers/prayer-schedule";

export default function PrayerScheduleModal({
  isOpen,
  currentSchedule,
  isCustomSchedule = false,
  onSaveSchedule,
  onClose,
}) {
  const [schedule, setSchedule] = useState(
    currentSchedule || FALLBACK_PRAYER_SCHEDULE,
  );

  useEffect(() => {
    if (isOpen) {
      setSchedule(currentSchedule || FALLBACK_PRAYER_SCHEDULE);
    }
  }, [isOpen, currentSchedule]);

  const handleChangeTime = (key, newTime) => {
    setSchedule((prev) => ({
      ...prev,
      [key]: {
        ...prev[key],
        scheduledTime: newTime,
      },
    }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    await onSaveSchedule(schedule);
    onClose();
  };

  const handleResetAuto = async () => {
    await onSaveSchedule(null);
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      maxWidth="md"
      title={
        <span className="flex items-center gap-2">
          <span className="p-2 rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
            <Settings className="w-4 h-4" />
          </span>
          <span>ضبط جدول مواقيت الأذان</span>
        </span>
      }
      description="تُحسب المواقيت تلقائياً حسب محافظتك وهيئتك الفلكية، ويمكنك تخصيص أي وقت يدوياً."
    >
      <form onSubmit={handleSave} className="space-y-3.5 text-right">
        <div className="space-y-2.5">
          {Object.entries(schedule).map(([key, data]) => (
            <div
              key={key}
              className="flex items-center justify-between p-3 rounded-2xl bg-zinc-900/60 border border-zinc-800"
            >
              <span className="text-xs font-bold text-zinc-200">{data.name}</span>
              <TimePickerField
                value={data.scheduledTime}
                onChange={(t) => handleChangeTime(key, t)}
                title={`تحديد وقت ${data.name}`}
                className="px-3 py-1.5 rounded-xl bg-zinc-950 border border-zinc-700 font-mono text-xs text-zinc-100 min-w-[115px]"
              />
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-zinc-800">
          {isCustomSchedule ? (
            <button
              type="button"
              onClick={handleResetAuto}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs font-semibold text-amber-300 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>إعادة للحساب التلقائي</span>
            </button>
          ) : (
            <span className="text-[11px] text-emerald-400/90 font-medium">
              الحساب التلقائي مفعّل
            </span>
          )}

          <div className="flex items-center gap-2 mr-auto">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs text-zinc-400 hover:text-zinc-200 cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              className="flex items-center gap-1.5 px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-md shadow-emerald-600/30 cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>تحديث الجدول</span>
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
