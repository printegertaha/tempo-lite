"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CheckCircle2,
  Clock,
  Coffee,
  Moon,
  PauseCircle,
  Pencil,
  PlayCircle,
  Sun,
  Trash2,
} from "lucide-react";
import Modal from "@/components/ui/Modal";
import DatePickerField from "@/components/ui/DatePickerField";
import TimePickerField from "@/components/ui/TimePickerField";
import { useLocalSession } from "@/hooks/useLocalSession";
import { useTempo } from "@/components/context/TempoContext";
import { localSleepRepo } from "@/lib/local-db";
import {
  addDaysToDateString,
  getDefaultTimezone,
  parseLocalDateTimeToUtc,
  splitUtcToLocalDateTime,
} from "@/lib/dates";
import {
  MAX_SLEEP_DAY_SPAN,
  calculateSleepDuration,
  completeSleepSession,
  deleteSleepSession,
  didSleepCrossMidnight,
  formatSleepClock,
  formatSleepMinutesArabic,
  formatSleepShortDate,
  getActiveSleepSession,
  getAllowedWakeDateRange,
  isSleepSessionMidAwake,
  recordSleepInterruption,
  resumeSleepAfterInterruption,
  startSleepSession,
  updateHistoricalSleepSession,
  validateSleepWakeTimestamp,
} from "@/lib/sleep/sleep-tracker";

export default function SleepSection() {
  const { userId } = useLocalSession();
  const { userPreferences } = useTempo();
  const effectiveUserId = userId || "guest";
  const timezone = userPreferences?.timezone || getDefaultTimezone();

  const [sessions, setSessions] = useState([]);
  const [isLoaded, setIsLoaded] = useState(false);
  const [selectedType, setSelectedType] = useState("main");
  const [nowMs, setNowMs] = useState(() => Date.now());
  const isMutatingRef = useRef(false);
  const [isBusy, setIsBusy] = useState(false);

  // Wake confirmation dialog state
  const [wakeModalOpen, setWakeModalOpen] = useState(false);
  const [wakeEditMode, setWakeEditMode] = useState(false);
  const [wakeDate, setWakeDate] = useState("");
  const [wakeTime, setWakeTime] = useState("");
  const [wakeError, setWakeError] = useState("");

  // Historical edit modal state
  const [editingSession, setEditingSession] = useState(null);
  const [editType, setEditType] = useState("main");
  const [editStartDate, setEditStartDate] = useState("");
  const [editStartTime, setEditStartTime] = useState("");
  const [editEndDate, setEditEndDate] = useState("");
  const [editEndTime, setEditEndTime] = useState("");
  const [editError, setEditError] = useState("");

  const loadSessions = useCallback(async () => {
    try {
      const list = await localSleepRepo.getAllForUser(effectiveUserId);
      setSessions(list);
    } finally {
      setIsLoaded(true);
    }
  }, [effectiveUserId]);

  useEffect(() => {
    void loadSessions();
  }, [loadSessions]);

  const activeSession = useMemo(
    () => getActiveSleepSession(sessions),
    [sessions],
  );
  const completedSessions = useMemo(
    () =>
      sessions
        .filter((s) => s.endedAt !== null)
        .sort(
          (a, b) =>
            new Date(b.endedAt || b.startedAt).getTime() -
            new Date(a.endedAt || a.startedAt).getTime(),
        ),
    [sessions],
  );
  const isMidAwake = isSleepSessionMidAwake(activeSession);

  // Refresh display clock periodically & on tab resume (never used for actual elapsed math)
  useEffect(() => {
    if (!activeSession) return;
    const syncNow = () => setNowMs(Date.now());
    const interval = setInterval(syncNow, 30000);
    const onVisibility = () => {
      if (document.visibilityState === "visible") syncNow();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [activeSession]);

  const activeDuration = useMemo(() => {
    if (!activeSession) return null;
    return calculateSleepDuration(activeSession, nowMs);
  }, [activeSession, nowMs]);

  const activeWakeDateRange = useMemo(() => {
    if (!activeSession) return { minDate: undefined, maxDate: undefined };
    return getAllowedWakeDateRange(activeSession.startedAt, timezone);
  }, [activeSession, timezone]);

  const liveWakeValidationError = useMemo(() => {
    if (!activeSession || !wakeEditMode || !wakeDate || !wakeTime) return "";
    if (activeWakeDateRange.minDate && wakeDate < activeWakeDateRange.minDate) {
      return "لا يمكن اختيار تاريخ استيقاظ قبل تاريخ بداية النوم";
    }
    if (activeWakeDateRange.maxDate && wakeDate > activeWakeDateRange.maxDate) {
      return "تاريخ الاستيقاظ غير منطقي مقارنة ببداية النوم";
    }
    const candidateIso = parseLocalDateTimeToUtc(
      wakeDate,
      wakeTime,
      timezone,
    ).toISOString();
    return (
      validateSleepWakeTimestamp(activeSession.startedAt, candidateIso, {
        requireStrictlyAfter: true,
      }) || ""
    );
  }, [
    activeSession,
    wakeEditMode,
    wakeDate,
    wakeTime,
    timezone,
    activeWakeDateRange,
  ]);

  const editMaxEndDate = useMemo(() => {
    if (!editStartDate) return undefined;
    return addDaysToDateString(editStartDate, MAX_SLEEP_DAY_SPAN);
  }, [editStartDate]);

  const liveEditValidationError = useMemo(() => {
    if (
      !editingSession ||
      !editStartDate ||
      !editStartTime ||
      !editEndDate ||
      !editEndTime
    ) {
      return "";
    }
    if (editEndDate < editStartDate) {
      return "لا يمكن اختيار تاريخ استيقاظ قبل تاريخ بداية النوم";
    }
    if (editMaxEndDate && editEndDate > editMaxEndDate) {
      return "تاريخ الاستيقاظ غير منطقي مقارنة ببداية النوم";
    }
    const startIso = parseLocalDateTimeToUtc(
      editStartDate,
      editStartTime,
      timezone,
    ).toISOString();
    const endIso = parseLocalDateTimeToUtc(
      editEndDate,
      editEndTime,
      timezone,
    ).toISOString();
    return (
      validateSleepWakeTimestamp(startIso, endIso, {
        requireStrictlyAfter: true,
      }) || ""
    );
  }, [
    editingSession,
    editStartDate,
    editStartTime,
    editEndDate,
    editEndTime,
    editMaxEndDate,
    timezone,
  ]);

  const runAtomicUpdate = async (updater) => {
    if (isMutatingRef.current) return null;
    isMutatingRef.current = true;
    setIsBusy(true);
    try {
      const next = await localSleepRepo.updateAtomic(effectiveUserId, updater);
      setSessions(
        [...next].sort(
          (a, b) =>
            new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime(),
        ),
      );
      setNowMs(Date.now());
      return next;
    } finally {
      isMutatingRef.current = false;
      setIsBusy(false);
    }
  };

  const handleStartSleep = async () => {
    await runAtomicUpdate((current) => {
      const res = startSleepSession(current, {
        userId: effectiveUserId,
        type: selectedType,
        timezone,
      });
      return res.sessions;
    });
  };

  const handleOpenWakeConfirm = () => {
    const parts = splitUtcToLocalDateTime(new Date(), timezone);
    setWakeDate(parts.localDate);
    setWakeTime(parts.localTime);
    setWakeEditMode(false);
    setWakeError("");
    setWakeModalOpen(true);
  };

  const handleConfirmWakeNow = async () => {
    if (!activeSession) return;
    const nowIso = new Date().toISOString();
    try {
      await runAtomicUpdate((current) =>
        completeSleepSession(current, activeSession.id, nowIso, timezone),
      );
      setWakeModalOpen(false);
    } catch (err) {
      setWakeError(err?.message || "تعذر تسجيل وقت الاستيقاظ");
    }
  };

  const handleConfirmCustomWake = async (e) => {
    e.preventDefault();
    if (!activeSession) return;
    if (liveWakeValidationError) {
      setWakeError(liveWakeValidationError);
      return;
    }
    try {
      const customUtc = parseLocalDateTimeToUtc(wakeDate, wakeTime, timezone);
      await runAtomicUpdate((current) =>
        completeSleepSession(
          current,
          activeSession.id,
          customUtc.toISOString(),
          timezone,
          { requireStrictlyAfter: true },
        ),
      );
      setWakeModalOpen(false);
    } catch (err) {
      setWakeError(err?.message || "وقت الاستيقاظ غير صالح");
    }
  };

  const handleRecordAwakening = async () => {
    if (!activeSession) return;
    await runAtomicUpdate((current) =>
      recordSleepInterruption(
        current,
        activeSession.id,
        new Date().toISOString(),
      ),
    );
  };

  const handleResumeSleep = async () => {
    if (!activeSession) return;
    await runAtomicUpdate((current) =>
      resumeSleepAfterInterruption(
        current,
        activeSession.id,
        new Date().toISOString(),
      ),
    );
  };

  const openEditHistoryModal = (session) => {
    const startParts = splitUtcToLocalDateTime(session.startedAt, timezone);
    const endParts = splitUtcToLocalDateTime(
      session.endedAt || new Date(),
      timezone,
    );
    setEditingSession(session);
    setEditType(session.type || "main");
    setEditStartDate(startParts.localDate);
    setEditStartTime(startParts.localTime);
    setEditEndDate(endParts.localDate);
    setEditEndTime(endParts.localTime);
    setEditError("");
  };

  const handleSaveHistoricalEdit = async (e) => {
    e.preventDefault();
    if (!editingSession) return;
    if (liveEditValidationError) {
      setEditError(liveEditValidationError);
      return;
    }
    try {
      const nextStart = parseLocalDateTimeToUtc(
        editStartDate,
        editStartTime,
        timezone,
      ).toISOString();
      const nextEnd = parseLocalDateTimeToUtc(
        editEndDate,
        editEndTime,
        timezone,
      ).toISOString();
      await runAtomicUpdate((current) =>
        updateHistoricalSleepSession(current, editingSession.id, {
          startedAt: nextStart,
          endedAt: nextEnd,
          type: editType,
          timezone,
        }),
      );
      setEditingSession(null);
    } catch (err) {
      setEditError(err?.message || "تعذر حفظ التعديل");
    }
  };

  const handleDeleteSession = async (sessionId) => {
    await runAtomicUpdate((current) => deleteSleepSession(current, sessionId));
  };

  return (
    <div className="space-y-6">
      {/* Main Sleep Card */}
      <div className="p-6 rounded-3xl bg-[#0c0e17]/90 border border-zinc-800/80 shadow-xl space-y-5">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center text-indigo-400 shrink-0">
            <Moon className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-lg font-black text-zinc-100">النوم والراحة</h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              متابعة وقت النوم والاستيقاظ بدقة دون الحاجة لإبقاء المتصفح مفتوحاً
            </p>
          </div>
        </div>

        {!isLoaded ? (
          <div className="h-24 rounded-2xl bg-zinc-900/50 animate-pulse border border-zinc-800/60" />
        ) : !activeSession ? (
          <div className="space-y-4">
            {/* Main Sleep vs Nap Switcher */}
            <div className="inline-flex items-center p-1 rounded-2xl bg-zinc-950 border border-zinc-800 gap-1">
              <button
                type="button"
                onClick={() => setSelectedType("main")}
                className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                  selectedType === "main"
                    ? "bg-indigo-600/25 text-indigo-200 border border-indigo-500/40"
                    : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                <Moon className="w-3.5 h-3.5" />
                <span>النوم الرئيسي</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedType("nap")}
                className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                  selectedType === "nap"
                    ? "bg-amber-500/20 text-amber-200 border border-amber-500/40"
                    : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                <Coffee className="w-3.5 h-3.5" />
                <span>قيلولة</span>
              </button>
            </div>

            <div>
              <button
                type="button"
                onClick={handleStartSleep}
                disabled={isBusy}
                data-testid="sleep-start-btn"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 px-7 py-3.5 rounded-2xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white text-sm font-bold shadow-lg shadow-indigo-600/25 transition-all active:scale-[0.99] cursor-pointer"
              >
                <Moon className="w-4 h-4" />
                <span>ابدأ النوم</span>
              </button>
            </div>
          </div>
        ) : (
          /* Active Unfinished Session State */
          <div
            data-testid="sleep-active-card"
            className="p-5 rounded-2xl bg-indigo-950/20 border border-indigo-500/30 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="inline-block w-2.5 h-2.5 rounded-full bg-indigo-400 animate-pulse" />
                  <span className="text-sm font-bold text-zinc-100">
                    {activeSession.type === "nap"
                      ? "قيلولة جارية الآن"
                      : "جلسة النوم الرئيسي جارية"}
                  </span>
                </div>
                <p className="text-xs text-zinc-400 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-indigo-400" />
                  <span>
                    بدأت في{" "}
                    <b className="text-zinc-200">
                      {formatSleepClock(activeSession.startedAt, timezone)}
                    </b>{" "}
                    ({formatSleepShortDate(activeSession.startedAt, timezone)})
                  </span>
                </p>
              </div>

              {activeDuration && (
                <div className="px-3.5 py-2 rounded-xl bg-zinc-950/70 border border-indigo-500/25 text-left">
                  <div className="text-[10px] text-zinc-400">المدة المسجلة</div>
                  <div className="text-sm font-black text-indigo-300">
                    {activeDuration.formattedArabic}
                  </div>
                </div>
              )}
            </div>

            {isMidAwake && (
              <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 text-xs text-amber-200 flex flex-wrap items-center justify-between gap-2">
                <span>تم تسجيل استيقاظ مؤقت أثناء النوم</span>
                <button
                  type="button"
                  onClick={handleResumeSleep}
                  disabled={isBusy}
                  data-testid="sleep-resume-btn"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-100 font-bold cursor-pointer"
                >
                  <PlayCircle className="w-3.5 h-3.5" />
                  <span>رجعت أنام</span>
                </button>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={handleOpenWakeConfirm}
                disabled={isBusy}
                data-testid="sleep-wake-btn"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-sm font-bold shadow-lg shadow-emerald-600/20 transition-all active:scale-[0.99] cursor-pointer"
              >
                <Sun className="w-4 h-4" />
                <span>صحيت</span>
              </button>

              {!isMidAwake && (
                <button
                  type="button"
                  onClick={handleRecordAwakening}
                  disabled={isBusy}
                  data-testid="sleep-interrupt-btn"
                  className="inline-flex items-center gap-1.5 px-4 py-3 rounded-2xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-300 text-xs font-semibold transition-colors cursor-pointer"
                >
                  <PauseCircle className="w-3.5 h-3.5 text-amber-400" />
                  <span>صحيت بالليل؟</span>
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Sleep History */}
      {completedSessions.length > 0 && (
        <div className="p-6 rounded-3xl bg-[#0c0e17]/90 border border-zinc-800/80 shadow-xl space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-zinc-200">سجل النوم</h3>
            <span className="text-xs font-mono text-zinc-500">
              {completedSessions.length} سجل
            </span>
          </div>

          <div className="space-y-2.5">
            {completedSessions.map((session) => {
              const breakdown = calculateSleepDuration(session);
              const crossed = didSleepCrossMidnight(
                session.startedAt,
                session.endedAt,
                timezone,
              );
              const awakeMinutes = Math.floor(breakdown.awakeMs / 60000);
              return (
                <div
                  key={session.id}
                  data-testid={`sleep-history-item-${session.id}`}
                  className="p-3.5 rounded-2xl bg-zinc-900/60 border border-zinc-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                          session.type === "nap"
                            ? "bg-amber-500/15 text-amber-300 border-amber-500/30"
                            : "bg-indigo-500/15 text-indigo-300 border-indigo-500/30"
                        }`}
                      >
                        {session.type === "nap" ? "قيلولة" : "النوم الرئيسي"}
                      </span>
                      <span className="text-sm font-black text-zinc-100">
                        {breakdown.formattedArabic}
                      </span>
                      {awakeMinutes > 0 && (
                        <span className="text-[11px] text-amber-300/90">
                          (تخلله استيقاظ{" "}
                          {formatSleepMinutesArabic(awakeMinutes)})
                        </span>
                      )}
                    </div>

                    <div className="text-xs text-zinc-400 flex flex-wrap items-center gap-1.5">
                      <span>
                        {formatSleepShortDate(session.startedAt, timezone)}{" "}
                        {formatSleepClock(session.startedAt, timezone)}
                      </span>
                      <span>←</span>
                      <span>
                        {crossed
                          ? `${formatSleepShortDate(session.endedAt, timezone)} `
                          : ""}
                        {formatSleepClock(session.endedAt, timezone)}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 self-end sm:self-center shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditHistoryModal(session)}
                      aria-label="تعديل أوقات النوم"
                      title="تعديل أوقات النوم"
                      className="p-2 rounded-xl bg-zinc-800/80 hover:bg-zinc-700 text-zinc-300 transition-colors cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteSession(session.id)}
                      aria-label="حذف السجل"
                      title="حذف السجل"
                      className="p-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Wake Confirmation Dialog */}
      <Modal
        isOpen={wakeModalOpen}
        onClose={() => setWakeModalOpen(false)}
        title="صحيت دلوقتي؟"
        size="sm"
      >
        <div className="space-y-4 text-xs">
          {(wakeError || liveWakeValidationError) && (
            <div
              data-testid="sleep-wake-error"
              className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300"
            >
              {wakeError || liveWakeValidationError}
            </div>
          )}

          {!wakeEditMode ? (
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={handleConfirmWakeNow}
                disabled={isBusy}
                data-testid="sleep-confirm-wake-now"
                className="w-full py-3 px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>أيوه، سجل وقت الاستيقاظ الحالي</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setWakeError("");
                  setWakeEditMode(true);
                }}
                data-testid="sleep-adjust-wake-btn"
                className="w-full py-3 px-4 rounded-2xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-200 text-xs font-bold transition-colors cursor-pointer"
              >
                تعديل وقت الاستيقاظ
              </button>
            </div>
          ) : (
            <form onSubmit={handleConfirmCustomWake} className="space-y-3">
              {activeSession && (
                <div className="px-3 py-2 rounded-xl bg-zinc-900/70 border border-zinc-800 text-[11px] text-zinc-400">
                  بداية النوم:{" "}
                  <b className="text-zinc-200">
                    {formatSleepShortDate(activeSession.startedAt, timezone)}{" "}
                    {formatSleepClock(activeSession.startedAt, timezone)}
                  </b>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-zinc-400 block">تاريخ الاستيقاظ</label>
                  <DatePickerField
                    value={wakeDate}
                    minDate={activeWakeDateRange.minDate}
                    maxDate={activeWakeDateRange.maxDate}
                    onChange={(d) => {
                      setWakeDate(d);
                      setWakeError("");
                    }}
                    title="تاريخ الاستيقاظ"
                    className="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-700 text-xs text-zinc-100"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-zinc-400 block">وقت الاستيقاظ</label>
                  <TimePickerField
                    value={wakeTime}
                    onChange={(t) => {
                      setWakeTime(t);
                      setWakeError("");
                    }}
                    title="وقت الاستيقاظ"
                    className="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-700 text-xs font-mono text-zinc-100"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setWakeEditMode(false)}
                  className="px-4 py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-300 font-semibold cursor-pointer"
                >
                  رجوع
                </button>
                <button
                  type="submit"
                  disabled={isBusy || Boolean(liveWakeValidationError)}
                  data-testid="sleep-save-custom-wake"
                  className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold cursor-pointer"
                >
                  حفظ وقت الاستيقاظ
                </button>
              </div>
            </form>
          )}
        </div>
      </Modal>

      {/* Historical Sleep Session Edit Modal */}
      <Modal
        isOpen={Boolean(editingSession)}
        onClose={() => setEditingSession(null)}
        title="تعديل سجل النوم"
        size="sm"
      >
        <form onSubmit={handleSaveHistoricalEdit} className="space-y-4 text-xs">
          {(editError || liveEditValidationError) && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300">
              {editError || liveEditValidationError}
            </div>
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setEditType("main")}
              className={`flex-1 py-2 rounded-xl border font-bold cursor-pointer ${
                editType === "main"
                  ? "bg-indigo-600/20 border-indigo-500/40 text-indigo-200"
                  : "bg-zinc-900 border-zinc-800 text-zinc-400"
              }`}
            >
              النوم الرئيسي
            </button>
            <button
              type="button"
              onClick={() => setEditType("nap")}
              className={`flex-1 py-2 rounded-xl border font-bold cursor-pointer ${
                editType === "nap"
                  ? "bg-amber-500/20 border-amber-500/40 text-amber-200"
                  : "bg-zinc-900 border-zinc-800 text-zinc-400"
              }`}
            >
              قيلولة
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-zinc-400 block">تاريخ البداية</label>
              <DatePickerField
                value={editStartDate}
                onChange={(d) => {
                  setEditStartDate(d);
                  if (d) {
                    const maxAllowed = addDaysToDateString(
                      d,
                      MAX_SLEEP_DAY_SPAN,
                    );
                    if (editEndDate && editEndDate < d) {
                      setEditEndDate(d);
                    } else if (editEndDate && editEndDate > maxAllowed) {
                      setEditEndDate(maxAllowed);
                    }
                  }
                  setEditError("");
                }}
                className="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-700 text-xs text-zinc-100"
              />
            </div>
            <div className="space-y-1">
              <label className="text-zinc-400 block">وقت البداية</label>
              <TimePickerField
                value={editStartTime}
                onChange={(t) => {
                  setEditStartTime(t);
                  setEditError("");
                }}
                className="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-700 text-xs font-mono text-zinc-100"
              />
            </div>
            <div className="space-y-1">
              <label className="text-zinc-400 block">تاريخ الاستيقاظ</label>
              <DatePickerField
                value={editEndDate}
                minDate={editStartDate || undefined}
                maxDate={editMaxEndDate}
                onChange={(d) => {
                  setEditEndDate(d);
                  setEditError("");
                }}
                className="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-700 text-xs text-zinc-100"
              />
            </div>
            <div className="space-y-1">
              <label className="text-zinc-400 block">وقت الاستيقاظ</label>
              <TimePickerField
                value={editEndTime}
                onChange={(t) => {
                  setEditEndTime(t);
                  setEditError("");
                }}
                className="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-700 text-xs font-mono text-zinc-100"
              />
            </div>
          </div>

          <div className="flex items-center gap-2 pt-2 border-t border-zinc-800">
            <button
              type="button"
              onClick={() => setEditingSession(null)}
              className="px-4 py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-300 font-semibold cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={isBusy || Boolean(liveEditValidationError)}
              className="flex-1 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-bold cursor-pointer"
            >
              حفظ التعديلات
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
