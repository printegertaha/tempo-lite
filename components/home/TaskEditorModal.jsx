"use client";

import { useState, useEffect, useRef } from "react";
import Modal from "@/components/ui/Modal";
import DatePickerModal from "@/components/ui/DatePickerModal";
import TimePickerModal from "@/components/ui/TimePickerModal";
import YouTubePreviewCard, {
  isValidHttpUrl,
  normalizeYouTubeMetaList,
} from "@/components/tasks/YouTubePreviewCard";
import PomodoroConfigPicker from "@/components/tasks/PomodoroConfigPicker";
import DurationStepper from "@/components/tasks/DurationStepper";
import HorizontalFormCarousel from "@/components/ui/HorizontalFormCarousel";
import SubtasksEditor from "@/components/tasks/SubtasksEditor";
import MultiDayScheduleSection from "@/components/tasks/MultiDayScheduleSection";
import {
  buildMultiDayTaskPayloads,
  parseTaskSeriesMeta,
  resolveConsecutiveDates,
  resolveWeekdayDates,
} from "@/lib/tasks/multi-day";
import { getLocalDateString } from "@/lib/dates";
import {
  Calendar,
  Clock,
  ListTree,
  Trash2,
  Timer,
  Check,
  Repeat,
  Moon,
  Video,
  Loader2,
} from "lucide-react";

export default function TaskEditorModal({
  isOpen,
  onClose,
  task,
  onSave,
  lifeAreas = [],
  todayStr,
}) {
  const [title, setTitle] = useState(() => task?.title || "");
  const [description, setDescription] = useState(() => task?.description || "");
  const [priority, setPriority] = useState(() =>
    task?.priority === "URGENT" ? "HIGH" : task?.priority || "MEDIUM",
  );
  const [dueDate, setDueDate] = useState(() => task?.dueDate || todayStr);
  const [startTime, setStartTime] = useState(() => task?.startTime || null);
  const [durationMinutes, setDurationMinutes] = useState(() =>
    Number(task?.durationMinutes || 60),
  );
  const [youtubeUrlInput, setYoutubeUrlInput] = useState("");
  const [youtubeVideos, setYoutubeVideos] = useState(() =>
    task ? normalizeYouTubeMetaList(task.youtubeMeta) : [],
  );
  const [isFetchingYoutube, setIsFetchingYoutube] = useState(false);
  const [youtubeError, setYoutubeError] = useState("");
  const [isPomodoro, setIsPomodoro] = useState(() => Boolean(task?.isPomodoro));
  const [workCycle, setWorkCycle] = useState(() => Number(task?.workCycle || 25));
  const [breakCycle, setBreakCycle] = useState(() => Number(task?.breakCycle || 5));
  const [isRecurring, setIsRecurring] = useState(() => Boolean(task?.isRecurring));
  const [subtasks, setSubtasks] = useState(() =>
    Array.isArray(task?.subtasks) ? task.subtasks : [],
  );

  // Multi-day continuing task state
  const [scheduleScope, setScheduleScope] = useState("single");
  const [multiMode, setMultiMode] = useState("weekdays");
  const [multiStartDate, setMultiStartDate] = useState(
    () => todayStr || getLocalDateString(),
  );
  const [selectedWeekdays, setSelectedWeekdays] = useState([6, 0, 1]);
  const [weeksCount, setWeeksCount] = useState(1);
  const [consecutiveDays, setConsecutiveDays] = useState(3);
  const [removedDates, setRemovedDates] = useState([]);
  const [applyToSeries, setApplyToSeries] = useState(false);
  const [scheduleError, setScheduleError] = useState("");

  const [isDatePickerOpen, setIsDatePickerOpen] = useState(false);
  const [isTimePickerOpen, setIsTimePickerOpen] = useState(false);

  const isSleepConflict = Boolean(
    startTime && (() => {
      const [h] = startTime.split(":").map(Number);
      return !isNaN(h) && (h >= 23 || h < 6);
    })()
  );
  const [isSaving, setIsSaving] = useState(false);
  const [jumpToSlide, setJumpToSlide] = useState(null);
  const titleInputRef = useRef(null);
  const youtubeInputRef = useRef(null);
  const [prevIsOpen, setPrevIsOpen] = useState(isOpen);
  const [prevTaskId, setPrevTaskId] = useState(task?.id);
  const [prevTaskUpdatedAt, setPrevTaskUpdatedAt] = useState(task?.updatedAt);

  if (
    prevIsOpen !== isOpen ||
    prevTaskId !== task?.id ||
    prevTaskUpdatedAt !== task?.updatedAt
  ) {
    setPrevIsOpen(isOpen);
    setPrevTaskId(task?.id);
    setPrevTaskUpdatedAt(task?.updatedAt);
    if (task) {
      setTitle(task.title || "");
      setDescription(task.description || "");
      setPriority(task.priority === "URGENT" ? "HIGH" : task.priority || "MEDIUM");
      setDueDate(task.dueDate || todayStr);
      setStartTime(task.startTime || null);
      setDurationMinutes(task.durationMinutes || 60);
      setYoutubeVideos(normalizeYouTubeMetaList(task.youtubeMeta));
      setYoutubeUrlInput("");
      setIsPomodoro(Boolean(task.isPomodoro));
      setWorkCycle(task.workCycle || 25);
      setBreakCycle(task.breakCycle || 5);
      setIsRecurring(Boolean(task.isRecurring));
      setSubtasks(Array.isArray(task.subtasks) ? task.subtasks : []);
      setScheduleScope("single");
      setApplyToSeries(false);
      setScheduleError("");
    } else {
      setTitle("");
      setDescription("");
      setPriority("MEDIUM");
      setDueDate(todayStr);
      setStartTime(null);
      setDurationMinutes(60);
      setYoutubeVideos([]);
      setYoutubeUrlInput("");
      setIsPomodoro(false);
      setWorkCycle(25);
      setBreakCycle(5);
      setIsRecurring(false);
      setSubtasks([]);
      setScheduleScope("single");
      setMultiMode("weekdays");
      setMultiStartDate(todayStr || getLocalDateString());
      setSelectedWeekdays([6, 0, 1]);
      setWeeksCount(1);
      setConsecutiveDays(3);
      setRemovedDates([]);
      setApplyToSeries(false);
      setScheduleError("");
    }
  }

  const seriesMeta = task ? parseTaskSeriesMeta(task) : null;
  const resolvedDates = (() => {
    if (task || scheduleScope !== "multi") return [];
    const base =
      multiMode === "weekdays"
        ? resolveWeekdayDates({
            startDate: multiStartDate,
            weekdays: selectedWeekdays,
            weeksCount,
          })
        : resolveConsecutiveDates(multiStartDate, consecutiveDays);
    return base.filter((d) => !removedDates.includes(d));
  })();

  useEffect(() => {
    const trimmed = youtubeUrlInput.trim();
    if (!trimmed) {
      setYoutubeError("");
      return;
    }
    if (!/(youtube\.com|youtu\.be)/i.test(trimmed)) {
      setYoutubeError("");
      return;
    }
    const timer = setTimeout(async () => {
      setIsFetchingYoutube(true);
      setYoutubeError("");
      try {
        const res = await fetch(`/api/youtube/metadata?url=${encodeURIComponent(trimmed)}`);
        const json = await res.json();
        if (json.success && json.data) {
          const item = json.data;
          setYoutubeVideos((prev) =>
            prev.some((v) => v.videoId === item.videoId) ? prev : [...prev, item]
          );
          setYoutubeUrlInput("");
        } else {
          setYoutubeError(json.error || "تعذر جلب بيانات الفيديو");
        }
      } catch {
        setYoutubeError("تعذر الاتصال لجلب بيانات الفيديو");
      } finally {
        setIsFetchingYoutube(false);
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [youtubeUrlInput]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSaving) return;
    if (!title.trim()) {
      setJumpToSlide({ index: 0, nonce: Date.now() });
      setTimeout(() => titleInputRef.current?.focus({ preventScroll: true }), 140);
      return;
    }

    if (!task && scheduleScope === "multi" && resolvedDates.length === 0) {
      setScheduleError("اختر يوماً واحداً على الأقل لإنشاء المهمة المستمرة.");
      setJumpToSlide({ index: 1, nonce: Date.now() });
      return;
    }

    setIsSaving(true);
    setScheduleError("");
    try {
      const basePayload = {
        id: task?.id,
        title: title.trim(),
        description: description.trim() || null,
        priority,
        dueDate: dueDate || null,
        startTime: startTime || null,
        durationMinutes: durationMinutes ? Number(durationMinutes) : null,
        youtubeMeta:
          youtubeVideos.length === 0
            ? null
            : youtubeVideos.length === 1
              ? youtubeVideos[0]
              : youtubeVideos,
        isPomodoro,
        workCycle: Number(workCycle),
        breakCycle: Number(breakCycle),
        isRecurring,
        subtasks,
      };

      if (!task && scheduleScope === "multi" && resolvedDates.length > 1) {
        await onSave(buildMultiDayTaskPayloads(basePayload, resolvedDates));
      } else if (!task && scheduleScope === "multi" && resolvedDates.length === 1) {
        await onSave({ ...basePayload, dueDate: resolvedDates[0] });
      } else if (task && seriesMeta && applyToSeries) {
        await onSave({
          ...basePayload,
          _applyToSeries: true,
          _seriesId: seriesMeta.seriesId,
        });
      } else {
        await onSave(basePayload);
      }
      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <>
      <Modal
        isOpen={isOpen}
        onClose={onClose}
        maxWidth="lg"
        title={task ? "تعديل تفاصيل المهمة" : "إنشاء مهمة جديدة"}
      >
        <form onSubmit={handleSubmit} className="space-y-4 text-right">
          <HorizontalFormCarousel
            resetKey={`${isOpen}-${task?.id || "new"}`}
            jumpToSlide={jumpToSlide}
            onSlideChange={(idx) => {
              if (idx === 0) {
                setTimeout(() => titleInputRef.current?.focus({ preventScroll: true }), 120);
              } else if (idx === 3) {
                setTimeout(() => youtubeInputRef.current?.focus({ preventScroll: true }), 120);
              }
            }}
            sections={[
              { id: "basics", title: "اسم المهمة والوصف" },
              { id: "schedule", title: "الميعاد والوقت والمدة" },
              { id: "priority-subtasks", title: "الأولوية وبومودورو والمهام الفرعية" },
              { id: "links", title: "الروابط والفيديوهات" },
            ]}
          >
            {/* Slide 1: Title & Description */}
            <div className="space-y-4">
              <div className="space-y-1">
                <label className="inline-block mb-2 text-xs font-bold text-zinc-300">عنوان المهمة *</label>
                <input
                  ref={titleInputRef}
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="مثال: مراجعة وثيقة معمارية النظام، حل تمارين الفيزياء..."
                  maxLength={200}
                  className="w-full px-3.5 py-2.5 rounded-2xl bg-zinc-900 border border-zinc-800 text-xs sm:text-sm text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-violet-500"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-zinc-300 mb-2 inline-block">الوصف أو الملاحظات (اختياري)</label>
                <textarea
                  rows={14}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="تفاصيل إضافية، روابط، متطلبات الإنجاز..."
                  className="w-full px-3.5 py-2 rounded-2xl bg-zinc-900 border border-zinc-800 text-xs text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-violet-500 resize-none"
                />
              </div>
            </div>

            {/* Slide 2: Date, Start Time, Duration, Pomodoro & Recurrence */}
            <div className="space-y-3.5">
              <MultiDayScheduleSection
                isEditing={Boolean(task)}
                seriesMeta={seriesMeta}
                applyToSeries={applyToSeries}
                onApplyToSeriesChange={setApplyToSeries}
                scheduleScope={scheduleScope}
                onScheduleScopeChange={(val) => {
                  setScheduleScope(val);
                  if (val === "multi" && /^\d{4}-\d{2}-\d{2}$/.test(dueDate || "")) {
                    setMultiStartDate(dueDate);
                    setRemovedDates([]);
                  }
                  setScheduleError("");
                }}
                multiMode={multiMode}
                onMultiModeChange={(val) => {
                  setMultiMode(val);
                  setRemovedDates([]);
                  setScheduleError("");
                }}
                startDate={multiStartDate}
                onStartDateChange={(val) => {
                  setMultiStartDate(val);
                  setRemovedDates([]);
                  setScheduleError("");
                }}
                selectedWeekdays={selectedWeekdays}
                onToggleWeekday={(day) => {
                  setSelectedWeekdays((prev) =>
                    prev.includes(day)
                      ? prev.filter((d) => d !== day)
                      : [...prev, day],
                  );
                  setRemovedDates([]);
                  setScheduleError("");
                }}
                weeksCount={weeksCount}
                onWeeksCountChange={(w) => {
                  setWeeksCount(w);
                  setRemovedDates([]);
                }}
                consecutiveDays={consecutiveDays}
                onConsecutiveDaysChange={(d) => {
                  setConsecutiveDays(d);
                  setRemovedDates([]);
                }}
                resolvedDates={resolvedDates}
                onRemoveDate={(d) =>
                  setRemovedDates((prev) => (prev.includes(d) ? prev : [...prev, d]))
                }
                durationMinutes={durationMinutes}
              />

              {scheduleError && (
                <p className="text-xs text-rose-400 font-medium">{scheduleError}</p>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {(Boolean(task) || scheduleScope === "single") && (
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-zinc-300">التاريخ</label>
                    <button
                      type="button"
                      onClick={() => setIsDatePickerOpen(true)}
                      className="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-zinc-200 hover:border-zinc-700 transition-colors"
                    >
                      <span className="truncate">{dueDate || "بدون موعد"}</span>
                      <Calendar className="w-4 h-4 text-zinc-400 shrink-0" />
                    </button>
                  </div>
                )}

                <div className={`space-y-1 ${!task && scheduleScope === "multi" ? "sm:col-span-2" : ""}`}>
                  <label className="text-xs font-bold text-zinc-300">وقت البدء المجدول</label>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setIsTimePickerOpen(true)}
                      className="flex-1 flex items-center justify-between px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-zinc-200 hover:border-zinc-700 transition-colors"
                    >
                      <span className="truncate">{startTime || "غير محدد"}</span>
                      <Clock className="w-4 h-4 text-zinc-400 shrink-0" />
                    </button>
                    {startTime && (
                      <button
                        type="button"
                        onClick={() => setStartTime(null)}
                        className="p-2 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-500 hover:text-red-400 hover:border-red-500/40 transition-colors"
                        title="مسح وقت البدء"
                      >
                        ✕
                      </button>
                    )}
                  </div>
                  {isSleepConflict && (
                    <div className="flex items-center gap-1.5 p-1.5 rounded-lg bg-amber-500/10 border border-amber-500/20 text-amber-300 text-[10px]">
                      <Moon className="w-3 h-3 text-amber-400 shrink-0" />
                      <span>تنبيه: وقت البدء يقع ضمن ساعات النوم المعتادة (١١ م - ٦ ص).</span>
                    </div>
                  )}
                </div>
              </div>

              <DurationStepper
                value={durationMinutes}
                onChange={(mins) => setDurationMinutes(mins)}
                label={
                  !task && scheduleScope === "multi"
                    ? "المدة اليومية لكل يوم"
                    : "هتاخد وقت قد إيه؟"
                }
              />

              {(Boolean(task) || scheduleScope === "single") && (
                <label className="flex items-center justify-between p-2.5 rounded-xl bg-zinc-900/50 border border-zinc-800 cursor-pointer">
                  <div className="flex items-center gap-2 text-xs font-semibold text-zinc-200">
                    <Repeat className="w-4 h-4 text-emerald-400" />
                    <span>تكرار أسبوعي</span>
                  </div>
                  <input
                    type="checkbox"
                    checked={isRecurring}
                    onChange={(e) => setIsRecurring(e.target.checked)}
                    className="rounded text-emerald-600 focus:ring-emerald-500"
                  />
                </label>
              )}
            </div>

            {/* Slide 3: Priority, Pomodoro & Subtasks */}
            <div className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-zinc-300">الأولوية</label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: "LOW", label: "منخفضة" },
                    { id: "MEDIUM", label: "متوسطة" },
                    { id: "HIGH", label: "عالية" },
                  ].map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setPriority(p.id)}
                      className={`py-2 px-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                        priority === p.id
                          ? "bg-violet-600/20 border-violet-500/50 text-violet-200"
                          : "bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-zinc-200"
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              <PomodoroConfigPicker
                isPomodoro={isPomodoro}
                onToggle={setIsPomodoro}
                workCycle={workCycle}
                breakCycle={breakCycle}
                onSelectPreset={(w, b) => {
                  setWorkCycle(w);
                  setBreakCycle(b);
                }}
                durationMinutes={durationMinutes}
              />

              <SubtasksEditor subtasks={subtasks} onChange={setSubtasks} />
            </div>

            {/* Slide 4: YouTube Links */}
            <div className="space-y-2">
              <label className="text-xs font-bold text-zinc-300 flex items-center gap-1.5">
                <Video className="w-4 h-4 text-red-400" />
                <span>روابط فيديو يوتيوب (اختياري)</span>
              </label>
              <div className="relative">
                <input
                  ref={youtubeInputRef}
                  type="url"
                  dir="ltr"
                  value={youtubeUrlInput}
                  onChange={(e) => setYoutubeUrlInput(e.target.value)}
                  placeholder="الصق رابط يوتيوب أو أي رابط هنا..."
                  className="w-full pr-10 pl-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-red-500/50 text-left"
                />
                <button
                  type="button"
                  onClick={async () => {
                    const trimmed = youtubeUrlInput.trim();
                    if (!isValidHttpUrl(trimmed)) {
                      setYoutubeError("يرجى إدخال رابط صالح");
                      return;
                    }
                    if (!/(youtube\.com|youtu\.be)/i.test(trimmed)) {
                      try {
                        const parsed = new URL(trimmed);
                        const linkItem = {
                          videoId: `link-${crypto.randomUUID().slice(0, 8)}`,
                          url: trimmed,
                          title: parsed.hostname.replace(/^www\./, ""),
                          channelName: trimmed,
                          thumbnailUrl: "",
                        };
                        setYoutubeVideos((prev) =>
                          prev.some((v) => v.url === trimmed) ? prev : [...prev, linkItem]
                        );
                        setYoutubeUrlInput("");
                        setYoutubeError("");
                      } catch {
                        setYoutubeError("يرجى إدخال رابط صالح");
                      }
                      return;
                    }
                    setIsFetchingYoutube(true);
                    setYoutubeError("");
                    try {
                      const res = await fetch(`/api/youtube/metadata?url=${encodeURIComponent(trimmed)}`);
                      const json = await res.json();
                      if (json.success && json.data) {
                        const item = json.data;
                        setYoutubeVideos((prev) =>
                          prev.some((v) => v.videoId === item.videoId) ? prev : [...prev, item]
                        );
                        setYoutubeUrlInput("");
                      } else {
                        setYoutubeError(json.error || "تعذر جلب بيانات الفيديو");
                      }
                    } catch {
                      setYoutubeError("تعذر الاتصال لجلب بيانات الفيديو");
                    } finally {
                      setIsFetchingYoutube(false);
                    }
                  }}
                  disabled={isFetchingYoutube || !isValidHttpUrl(youtubeUrlInput)}
                  aria-label="إضافة الرابط"
                  className={`absolute right-2 top-1/2 -translate-y-1/2 w-6 h-6 rounded-lg border flex items-center justify-center transition-colors ${
                    isValidHttpUrl(youtubeUrlInput) && !isFetchingYoutube
                      ? "bg-emerald-600/25 hover:bg-emerald-600/40 border-emerald-500/50 text-emerald-300 cursor-pointer"
                      : "bg-zinc-800/50 border-zinc-700/50 text-zinc-500 opacity-50 cursor-not-allowed"
                  }`}
                >
                  {isFetchingYoutube ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-red-400" />
                  ) : (
                    <Check className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
              {youtubeError && <p className="text-[11px] text-red-400">{youtubeError}</p>}
              {youtubeVideos.length > 0 && (
                <div className="space-y-1.5">
                  {youtubeVideos.map((yt) => (
                    <YouTubePreviewCard
                      key={yt.videoId}
                      meta={yt}
                      compact
                      readOnly
                      onRemove={() => {
                        setYoutubeVideos((prev) =>
                          prev.filter((v) => v.videoId !== yt.videoId)
                        );
                      }}
                    />
                  ))}
                </div>
              )}
            </div>
          </HorizontalFormCarousel>

          {/* Submit Actions */}
          <div className="flex items-center justify-start gap-2.5 pt-3 border-t border-zinc-800/80">
            <button
              type="submit"
              aria-disabled={!title.trim() || isSaving}
              className={`py-2.5 px-5 rounded-xl bg-violet-600 text-white text-xs max-[400px]:text-[11px] font-bold transition-all flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 ${
                !title.trim() || isSaving
                  ? "opacity-45 cursor-not-allowed shadow-none"
                  : "hover:bg-violet-500 shadow-lg shadow-violet-600/25 cursor-pointer"
              }`}
            >
              <Check className="w-4 h-4 shrink-0" />
              <span>{task ? "حفظ التعديلات" : "إنشاء المهمة"}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="py-2.5 px-4 rounded-xl border border-zinc-800 bg-zinc-900 text-zinc-300 text-xs max-[400px]:text-[11px] font-semibold hover:bg-zinc-850 hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              إلغاء
            </button>
          </div>
        </form>
      </Modal>

      {/* Date Picker Modal */}
      <DatePickerModal
        isOpen={isDatePickerOpen}
        onClose={() => setIsDatePickerOpen(false)}
        value={dueDate}
        onChange={(newDate) => setDueDate(newDate)}
      />

      {/* Time Picker Modal */}
      <TimePickerModal
        isOpen={isTimePickerOpen}
        onClose={() => setIsTimePickerOpen(false)}
        value={startTime}
        onChange={(newTime) => setStartTime(newTime)}
      />
    </>
  );
}
