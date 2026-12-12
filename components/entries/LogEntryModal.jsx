"use client";

import { useState, useEffect, useId } from "react";
import {
  Check,
  CheckCircle2,
  XCircle,
  Trash2,
  Loader2,
  AlertCircle,
  CheckSquare,
  Square,
  ShieldCheck,
  ShieldAlert,
} from "lucide-react";
import { getLocalDateString } from "@/lib/dates";
import {
  deleteTrackerEntryLocalFirst,
  markHabitDoneWithNotesLocalFirst,
  markHabitNotDoneLocalFirst,
} from "@/lib/local-db/habit-ops";
import { localEntryRepo } from "@/lib/local-db";
import Modal from "@/components/ui/Modal";
import TimePickerField from "@/components/ui/TimePickerField";

export default function LogEntryModal({
  isOpen,
  onClose,
  userId = "guest",
  timezone = "Asia/Riyadh",
  tracker,
  localDate: defaultLocalDate,
  initialMode = "done",
  onLogged,
  onToast,
}) {
  const [localDate, setLocalDate] = useState(
    defaultLocalDate || getLocalDateString(),
  );
  const [mode, setMode] = useState(initialMode === "not_done" ? "not_done" : "done");
  const [numericValue, setNumericValue] = useState("");
  const [durationMinutes, setDurationMinutes] = useState("30");
  const [timeStart, setTimeStart] = useState("23:00");
  const [timeEnd, setTimeEnd] = useState("07:00");
  const [subject, setSubject] = useState("");
  const [notes, setNotes] = useState("");
  const [reason, setReason] = useState("");
  const [reasonError, setReasonError] = useState("");
  const [completedItemIds, setCompletedItemIds] = useState([]);
  const [isClean, setIsClean] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [dayEntries, setDayEntries] = useState([]);

  const reasonId = useId();
  const reasonErrorId = useId();
  const notesId = useId();

  useEffect(() => {
    if (!isOpen) return;
    setLocalDate(defaultLocalDate || getLocalDateString(new Date(), timezone));
    setMode(initialMode === "not_done" ? "not_done" : "done");
    setReasonError("");
    setNumericValue("");
    setSubject("");
    const defaultMins =
      tracker?.trackerConfig?.targetMinutes ||
      (tracker?.targetValue && tracker.targetValue > 10
        ? tracker.targetValue
        : 30);
    setDurationMinutes(String(defaultMins));
  }, [isOpen, defaultLocalDate, initialMode, tracker?.id, tracker?.trackerConfig?.targetMinutes, tracker?.targetValue, timezone]);

  // Load existing entries immediately from IndexedDB (Local-First)
  useEffect(() => {
    let active = true;
    if (isOpen && tracker?.id && localDate) {
      const effectiveUserId = userId || "guest";
      localEntryRepo
        .getByTrackerAndDate(effectiveUserId, tracker.id, localDate)
        .then((entries) => {
          if (!active) return;
          const list = entries || [];
          setDayEntries(list);

          const notDoneEntry = list.find(
            (ent) => ent?.entryPayload?.outcome === "not_done",
          );
          setReason(
            notDoneEntry?.entryPayload?.notDoneReason ||
              notDoneEntry?.notes ||
              "",
          );

          const positiveEntries = list.filter(
            (ent) => ent?.entryPayload?.outcome !== "not_done",
          );
          const latestPositive = positiveEntries[positiveEntries.length - 1];
          setNotes(latestPositive?.notes || "");

          if (tracker.metricType === "CHECKLIST") {
            const existingIds =
              latestPositive?.entryPayload?.completedItemIds || [];
            if (existingIds.length > 0) {
              setCompletedItemIds(existingIds);
            } else {
              const allItemIds = (tracker.trackerConfig?.items || [])
                .map((it) => it.id)
                .filter(Boolean);
              setCompletedItemIds(allItemIds);
            }
          }

          if (tracker.metricType === "AVOIDANCE") {
            setIsClean(latestPositive?.valueBoolean ?? true);
          }
        })
        .catch(() => {});
    }
    return () => {
      active = false;
    };
  }, [isOpen, tracker?.id, tracker?.metricType, tracker?.trackerConfig?.items, localDate, userId]);

  if (!tracker) return null;

  const metric = tracker.metricType || "BOOLEAN";
  const checklistItems = Array.isArray(tracker.trackerConfig?.items)
    ? tracker.trackerConfig.items
    : [];

  const handleToggleChecklistItem = (itemId) => {
    setCompletedItemIds((prev) =>
      prev.includes(itemId)
        ? prev.filter((id) => id !== itemId)
        : [...prev, itemId],
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (mode === "not_done") {
      const trimmed = reason.trim();
      if (!trimmed) {
        setReasonError("يرجى كتابة سبب عدم تنفيذ العادة");
        return;
      }
      setIsSubmitting(true);
      try {
        const res = await markHabitNotDoneLocalFirst(
          userId,
          tracker,
          localDate,
          trimmed,
        );
        if (res.success) {
          onToast?.("تم تسجيل عدم تنفيذ العادة مع السبب", "info");
          onLogged?.();
          onClose();
        } else {
          onToast?.(res.error || "تعذر حفظ الحالة", "error");
        }
      } catch {
        onToast?.("حدث خطأ غير متوقع", "error");
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await markHabitDoneWithNotesLocalFirst(
        userId,
        tracker,
        localDate,
        {
          notes: notes.trim() || null,
          valueNumeric:
            metric === "NUMBER" || metric === "COUNTER"
              ? numericValue !== ""
                ? Number(numericValue)
                : null
              : null,
          durationMinutes:
            metric === "DURATION" ? Number(durationMinutes) || 30 : null,
          subject: metric === "DURATION" ? subject.trim() || null : null,
          timeStart: metric === "TIME_RANGE" ? timeStart : null,
          timeEnd: metric === "TIME_RANGE" ? timeEnd : null,
          timezone,
          completedItemIds:
            metric === "CHECKLIST" ? completedItemIds : null,
          isClean: metric === "AVOIDANCE" ? isClean : null,
        },
      );

      if (res?.success) {
        onToast?.("تم حفظ السجل بنجاح ✨", "success");
        onLogged?.();
        setNumericValue("");
        setNotes("");
        onClose();
      } else {
        onToast?.(res?.error || "تعذر حفظ السجل", "error");
      }
    } catch {
      onToast?.("حدث خطأ غير متوقع", "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteEntry = async (entryId) => {
    try {
      const res = await deleteTrackerEntryLocalFirst(userId, entryId);
      if (res.success) {
        setDayEntries((prev) => prev.filter((e) => e.id !== entryId));
        onLogged?.();
        onToast?.("تم حذف السجل بنجاح", "info");
      }
    } catch {
      onToast?.("تعذر حذف السجل", "error");
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`تسجيل نشاط: ${tracker.name}`}
      maxWidth="lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Outcome Toggle: Done vs Not Done */}
        <div
          role="tablist"
          aria-label="حالة تنفيذ العادة"
          className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-zinc-900 border border-zinc-800"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === "done"}
            onClick={() => {
              setMode("done");
              setReasonError("");
            }}
            className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              mode === "done"
                ? "bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 shadow-sm"
                : "text-zinc-400 hover:text-zinc-200 border border-transparent"
            }`}
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>اتعملت</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={mode === "not_done"}
            onClick={() => setMode("not_done")}
            className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              mode === "not_done"
                ? "bg-rose-500/20 border border-rose-500/40 text-rose-300 shadow-sm"
                : "text-zinc-400 hover:text-zinc-200 border border-transparent"
            }`}
          >
            <XCircle className="w-4 h-4 shrink-0" />
            <span>ما اتعملتش</span>
          </button>
        </div>

        {mode === "not_done" ? (
          <div className="space-y-3 rounded-2xl border border-rose-500/25 bg-rose-500/5 p-3.5">
            <div>
              <label
                htmlFor={reasonId}
                className="block text-xs font-semibold text-zinc-200 mb-1.5"
              >
                سبب عدم التنفيذ <span className="text-rose-400">*</span>
              </label>
              <textarea
                id={reasonId}
                rows={3}
                value={reason}
                onChange={(e) => {
                  setReason(e.target.value);
                  if (reasonError) setReasonError("");
                }}
                aria-invalid={Boolean(reasonError)}
                aria-describedby={reasonError ? reasonErrorId : undefined}
                placeholder="اكتب ليه العادة ما اتعملتش اليوم..."
                className="w-full px-4 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-rose-500 resize-none"
              />
              {reasonError && (
                <p
                  id={reasonErrorId}
                  role="alert"
                  className="mt-1.5 flex items-center gap-1.5 text-[11px] text-rose-300"
                >
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{reasonError}</span>
                </p>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {/* NUMBER / COUNTER Input */}
            {(metric === "NUMBER" || metric === "COUNTER") && (
              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                  الكمية / القياس {tracker.unit ? `(${tracker.unit})` : ""}{" "}
                  <span className="text-zinc-500 font-normal">
                    (اختياري — الافتراضي {metric === "COUNTER" ? 1 : tracker.targetValue || 1})
                  </span>
                </label>
                <input
                  type="number"
                  step="any"
                  value={numericValue}
                  onChange={(e) => setNumericValue(e.target.value)}
                  placeholder={`مثال: ${tracker.targetValue || 1}`}
                  className="w-full px-4 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-100 focus:outline-none focus:border-violet-500 font-mono text-sm font-bold"
                />
              </div>
            )}

            {/* DURATION Input */}
            {metric === "DURATION" && (
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                    المدة المستغرقة (بالدقائق)
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={durationMinutes}
                    onChange={(e) => setDurationMinutes(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-zinc-100 focus:outline-none focus:border-violet-500 font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                    الموضوع أو عنوان الجلسة (اختياري)
                  </label>
                  <input
                    type="text"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="مثال: قراءة فصل جديد، تدريب..."
                    className="w-full px-4 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-zinc-100 focus:outline-none focus:border-violet-500"
                  />
                </div>
              </div>
            )}

            {/* TIME_RANGE Input */}
            {metric === "TIME_RANGE" && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                    وقت البدء (HH:MM)
                  </label>
                  <TimePickerField
                    value={timeStart}
                    onChange={(t) => setTimeStart(t)}
                    title="تحديد وقت البدء"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-zinc-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                    وقت الانتهاء
                  </label>
                  <TimePickerField
                    value={timeEnd}
                    onChange={(t) => setTimeEnd(t)}
                    title="تحديد وقت الانتهاء"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-zinc-100"
                  />
                </div>
              </div>
            )}

            {/* CHECKLIST Input */}
            {metric === "CHECKLIST" && checklistItems.length > 0 && (
              <div className="space-y-2">
                <span className="block text-xs font-semibold text-zinc-300">
                  العناصر المنجزة ({completedItemIds.length} / {checklistItems.length})
                </span>
                <div className="space-y-1.5 max-h-40 overflow-y-auto">
                  {checklistItems.map((item) => {
                    const checked = completedItemIds.includes(item.id);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleToggleChecklistItem(item.id)}
                        className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl border text-xs text-right transition-colors cursor-pointer ${
                          checked
                            ? "bg-emerald-500/10 border-emerald-500/35 text-emerald-200"
                            : "bg-zinc-900/70 border-zinc-800 text-zinc-300 hover:border-zinc-700"
                        }`}
                      >
                        {checked ? (
                          <CheckSquare className="w-4 h-4 text-emerald-400 shrink-0" />
                        ) : (
                          <Square className="w-4 h-4 text-zinc-500 shrink-0" />
                        )}
                        <span className="truncate">{item.title}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* AVOIDANCE Input */}
            {metric === "AVOIDANCE" && (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setIsClean(true)}
                  className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                    isClean
                      ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-300"
                      : "bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  <span>ملتزم (يوم نظيف)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsClean(false)}
                  className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                    !isClean
                      ? "bg-amber-500/15 border-amber-500/40 text-amber-300"
                      : "bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  <ShieldAlert className="w-4 h-4 shrink-0" />
                  <span>حصل تعثر / زلّة</span>
                </button>
              </div>
            )}

            {/* Notes */}
            <div>
              <label
                htmlFor={notesId}
                className="block text-xs font-semibold text-zinc-300 mb-1.5"
              >
                ملاحظة قبل التأكيد (اختياري)
              </label>
              <textarea
                id={notesId}
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="اكتب أي ملاحظة، شعور، أو تفاصيل حول تنفيذك للعادة اليوم..."
                className="w-full px-4 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-emerald-500 resize-none"
              />
            </div>
          </div>
        )}

        {/* Existing Logs for this date */}
        {dayEntries.length > 0 && (
          <div className="pt-3 border-t border-zinc-800 space-y-2">
            <h5 className="text-[11px] font-bold text-zinc-400">
              السجلات المسجلة لهذا اليوم ({dayEntries.length})
            </h5>
            <div className="space-y-1.5 max-h-36 overflow-y-auto">
              {dayEntries.map((ent) => {
                const isNotDoneRow = ent?.entryPayload?.outcome === "not_done";
                const rowText = isNotDoneRow
                  ? `ما اتعملتش${
                      ent?.entryPayload?.notDoneReason || ent?.notes
                        ? ` — ${ent?.entryPayload?.notDoneReason || ent?.notes}`
                        : ""
                    }`
                  : ent.valueNumeric !== null && ent.valueNumeric !== undefined
                    ? `${ent.valueNumeric} ${tracker.unit || ""}`
                    : ent.valueDuration !== null && ent.valueDuration !== undefined
                      ? `${Math.round(ent.valueDuration / 60)} دقيقة`
                      : ent.valueBoolean !== null && ent.valueBoolean !== undefined
                        ? ent.valueBoolean
                          ? "تمت"
                          : "غير مكتملة"
                        : "مسجل";

                return (
                  <div
                    key={ent.id}
                    className={`flex items-center justify-between gap-2 p-2 rounded-xl border text-xs ${
                      isNotDoneRow
                        ? "bg-rose-500/10 border-rose-500/30 text-rose-200"
                        : "bg-zinc-900/80 border-zinc-800 text-zinc-200"
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-mono text-zinc-400 text-[10px] shrink-0">
                        {new Date(ent.occurredAt).toLocaleTimeString("ar-EG", {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                      <span className="font-bold truncate">{rowText}</span>
                      {!isNotDoneRow && ent.notes && (
                        <span className="text-zinc-400 truncate max-w-[160px]">
                          ({ent.notes})
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteEntry(ent.id)}
                      className="p-1 rounded-lg text-zinc-500 hover:text-rose-400 hover:bg-zinc-800 transition-colors shrink-0 cursor-pointer"
                      title="حذف هذا السجل"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Modal Actions */}
        <div className="flex items-center justify-end gap-3 pt-3 border-t border-zinc-800 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-xs font-medium transition-colors cursor-pointer"
          >
            إلغاء
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className={`flex items-center gap-1.5 px-5 py-2.5 rounded-xl disabled:opacity-50 text-white text-xs font-bold shadow-lg transition-all cursor-pointer ${
              mode === "not_done"
                ? "bg-rose-600 hover:bg-rose-500 shadow-rose-600/30"
                : "bg-emerald-600 hover:bg-emerald-500 shadow-emerald-600/30"
            }`}
          >
            {isSubmitting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : mode === "not_done" ? (
              <XCircle className="w-4 h-4" />
            ) : (
              <Check className="w-4 h-4" />
            )}
            <span>
              {mode === "not_done" ? "تأكيد: ما اتعملتش" : "تأكيد الإتمام"}
            </span>
          </button>
        </div>
      </form>
    </Modal>
  );
}
