"use client";

import { CalendarRange, X, Minus, Plus, Info } from "lucide-react";
import DatePickerField from "@/components/ui/DatePickerField";
import {
  ARABIC_WEEKDAYS,
  formatDateChipAr,
  type TaskSeriesMeta,
} from "@/lib/tasks/multi-day";
import { formatDurationReadableAr } from "@/components/tasks/DurationStepper";

interface MultiDayScheduleSectionProps {
  isEditing: boolean;
  seriesMeta: TaskSeriesMeta | null;
  applyToSeries: boolean;
  onApplyToSeriesChange: (val: boolean) => void;
  scheduleScope: "single" | "multi";
  onScheduleScopeChange: (val: "single" | "multi") => void;
  multiMode: "weekdays" | "consecutive";
  onMultiModeChange: (val: "weekdays" | "consecutive") => void;
  startDate: string;
  onStartDateChange: (val: string) => void;
  selectedWeekdays: number[];
  onToggleWeekday: (day: number) => void;
  weeksCount: number;
  onWeeksCountChange: (val: number) => void;
  consecutiveDays: number;
  onConsecutiveDaysChange: (val: number) => void;
  resolvedDates: string[];
  onRemoveDate: (dateStr: string) => void;
  durationMinutes: number;
}

export default function MultiDayScheduleSection({
  isEditing,
  seriesMeta,
  applyToSeries,
  onApplyToSeriesChange,
  scheduleScope,
  onScheduleScopeChange,
  multiMode,
  onMultiModeChange,
  startDate,
  onStartDateChange,
  selectedWeekdays,
  onToggleWeekday,
  weeksCount,
  onWeeksCountChange,
  consecutiveDays,
  onConsecutiveDaysChange,
  resolvedDates,
  onRemoveDate,
  durationMinutes,
}: MultiDayScheduleSectionProps) {
  if (isEditing) {
    if (!seriesMeta) return null;
    return (
      <div className="p-3 rounded-2xl bg-violet-500/10 border border-violet-500/25 space-y-2.5 text-xs">
        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 font-bold text-violet-200">
            <CalendarRange className="w-4 h-4 text-violet-400 shrink-0" />
            <span>
              مهمة مستمرة (اليوم {seriesMeta.dayIndex} من {seriesMeta.totalDays})
            </span>
          </span>
        </div>
        <label className="flex items-center gap-2 text-[11px] text-zinc-200 cursor-pointer">
          <input
            type="checkbox"
            checked={applyToSeries}
            onChange={(e) => onApplyToSeriesChange(e.target.checked)}
            className="rounded accent-violet-500 cursor-pointer"
          />
          <span>تطبيق تعديل العنوان والوقت والمدة على باقي الأيام غير المكتملة</span>
        </label>
      </div>
    );
  }

  const totalMinutesAllDays =
    resolvedDates.length * Math.max(1, Number(durationMinutes || 60));

  return (
    <div className="p-3.5 rounded-2xl bg-zinc-900/50 border border-zinc-800/90 space-y-3 text-xs">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <span className="font-bold text-zinc-200 flex items-center gap-1.5">
          <CalendarRange className="w-4 h-4 text-violet-400 shrink-0" />
          <span>نظام الأيام والمدة</span>
        </span>

        <div
          role="group"
          aria-label="نطاق المهمة"
          className="inline-flex items-center p-1 rounded-xl bg-zinc-950 border border-zinc-800"
        >
          <button
            type="button"
            onClick={() => onScheduleScopeChange("single")}
            aria-pressed={scheduleScope === "single"}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
              scheduleScope === "single"
                ? "bg-zinc-800 text-white"
                : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            يوم واحد
          </button>
          <button
            type="button"
            onClick={() => onScheduleScopeChange("multi")}
            aria-pressed={scheduleScope === "multi"}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
              scheduleScope === "multi"
                ? "bg-violet-600/25 text-violet-200 border border-violet-500/40"
                : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            مهمة مستمرة (عدة أيام)
          </button>
        </div>
      </div>

      {scheduleScope === "multi" && (
        <div className="space-y-3 pt-1">
          {/* Sub-mode: Specific weekdays vs Consecutive days */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onMultiModeChange("weekdays")}
              className={`py-2 px-2.5 rounded-xl border text-[11px] font-bold transition-colors cursor-pointer ${
                multiMode === "weekdays"
                  ? "bg-violet-600/20 border-violet-500/40 text-violet-200"
                  : "bg-zinc-950 border-zinc-800 text-zinc-400 hover:text-zinc-200"
              }`}
            >
              أيام محددة (مثلاً السبت والأحد)
            </button>
            <button
              type="button"
              onClick={() => onMultiModeChange("consecutive")}
              className={`py-2 px-2.5 rounded-xl border text-[11px] font-bold transition-colors cursor-pointer ${
                multiMode === "consecutive"
                  ? "bg-violet-600/20 border-violet-500/40 text-violet-200"
                  : "bg-zinc-950 border-zinc-800 text-zinc-400 hover:text-zinc-200"
              }`}
            >
              عدد أيام متتالية
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <label className="text-[11px] text-zinc-400 block">تبدأ من يوم</label>
              <DatePickerField
                value={startDate}
                onChange={(d) => onStartDateChange(d)}
                title="تاريخ بداية المهمة المستمرة"
                className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-zinc-100"
              />
            </div>

            {multiMode === "weekdays" ? (
              <div className="space-y-1">
                <label className="text-[11px] text-zinc-400 block">
                  عدد الأسابيع
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                  {[1, 2, 3, 4].map((w) => (
                    <button
                      key={w}
                      type="button"
                      onClick={() => onWeeksCountChange(w)}
                      className={`py-2 rounded-xl border text-[11px] font-bold transition-colors cursor-pointer ${
                        weeksCount === w
                          ? "bg-violet-600/25 border-violet-500/50 text-violet-200"
                          : "bg-zinc-950 border-zinc-800 text-zinc-400 hover:text-zinc-200"
                      }`}
                    >
                      {w === 1 ? "أسبوع" : `${w} أسابيع`}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-1">
                <label className="text-[11px] text-zinc-400 block">
                  عدد الأيام المتتالية
                </label>
                <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-zinc-950 border border-zinc-800">
                  <button
                    type="button"
                    onClick={() =>
                      onConsecutiveDaysChange(Math.max(2, consecutiveDays - 1))
                    }
                    className="p-1 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-zinc-300 cursor-pointer"
                    aria-label="تقليل الأيام"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="font-mono font-bold text-violet-300">
                    {consecutiveDays} أيام
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onConsecutiveDaysChange(Math.min(30, consecutiveDays + 1))
                    }
                    className="p-1 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-zinc-300 cursor-pointer"
                    aria-label="زيادة الأيام"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>

          {multiMode === "weekdays" ? (
            <div className="space-y-1.5">
              <span className="text-[11px] text-zinc-400 block">
                اختر أيام الأسبوع:
              </span>
              <div className="grid grid-cols-7 gap-1">
                {ARABIC_WEEKDAYS.map((wd) => {
                  const selected = selectedWeekdays.includes(wd.day);
                  return (
                    <button
                      key={wd.day}
                      type="button"
                      onClick={() => onToggleWeekday(wd.day)}
                      aria-pressed={selected}
                      className={`py-2 px-1 rounded-xl border text-[10px] sm:text-[11px] font-bold transition-colors cursor-pointer text-center ${
                        selected
                          ? "bg-violet-600/25 border-violet-500/50 text-violet-200"
                          : "bg-zinc-950 border-zinc-800 text-zinc-400 hover:text-zinc-200"
                      }`}
                    >
                      {wd.shortLabel}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[11px] text-zinc-500">اختيار سريع:</span>
              {[2, 3, 4, 5, 7].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => onConsecutiveDaysChange(d)}
                  className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer transition-colors ${
                    consecutiveDays === d
                      ? "bg-violet-600/25 border-violet-500/40 text-violet-200"
                      : "bg-zinc-950 border-zinc-800 text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  {d} أيام
                </button>
              ))}
            </div>
          )}

          {/* Resolved Dates Preview */}
          <div className="p-2.5 rounded-xl bg-zinc-950/90 border border-zinc-800/80 space-y-2">
            {resolvedDates.length === 0 ? (
              <p className="text-[11px] text-amber-300 flex items-center gap-1.5">
                <Info className="w-3.5 h-3.5 shrink-0" />
                <span>اختر يوماً واحداً على الأقل لجدولة المهمة.</span>
              </p>
            ) : (
              <>
                <div className="flex items-center justify-between gap-2 flex-wrap text-[11px]">
                  <span className="font-bold text-emerald-300">
                    {resolvedDates.length} أيام •{" "}
                    {formatDurationReadableAr(durationMinutes)} يومياً
                  </span>
                  <span className="text-zinc-400 font-mono">
                    الإجمالي: {formatDurationReadableAr(totalMinutesAllDays)}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                  {resolvedDates.map((d) => (
                    <span
                      key={d}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-zinc-900 border border-zinc-800 text-[10px] text-zinc-200"
                    >
                      <span>{formatDateChipAr(d)}</span>
                      {resolvedDates.length > 1 && (
                        <button
                          type="button"
                          onClick={() => onRemoveDate(d)}
                          className="text-zinc-500 hover:text-rose-400 cursor-pointer"
                          aria-label={`إزالة يوم ${d}`}
                          title="إزالة هذا اليوم"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </span>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
