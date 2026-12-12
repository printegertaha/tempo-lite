"use client";

import { useState, useEffect, useId, useRef } from "react";
import {
  CheckCircle2,
  XCircle,
  AlertCircle,
  CalendarRange,
} from "lucide-react";
import Modal from "@/components/ui/Modal";
import { parseTaskSeriesMeta } from "@/lib/tasks/multi-day";

const QUICK_TASK_REASONS = [
  "ضغط شغل / مفيش وقت",
  "تعب أو إرهاق",
  "ظرف طارئ",
  "تسويف / تشتت",
  "أولويات تانية أهم",
  "محتاجة تقسيم أو وقت أطول",
];

interface TaskOutcomeModalProps {
  isOpen: boolean;
  task: any | null;
  initialMode?: "done" | "not_done";
  initialReason?: string;
  onClose: () => void;
  onConfirmDone: (notes: string | null) => Promise<void> | void;
  onConfirmNotDone: (reason: string) => Promise<void> | void;
}

export default function TaskOutcomeModal({
  isOpen,
  task,
  initialMode = "done",
  initialReason = "",
  onClose,
  onConfirmDone,
  onConfirmNotDone,
}: TaskOutcomeModalProps) {
  const [mode, setMode] = useState<"done" | "not_done">(initialMode);
  const [notes, setNotes] = useState("");
  const [reason, setReason] = useState(initialReason);
  const [error, setError] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const notesId = useId();
  const reasonId = useId();
  const errorId = useId();
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setMode(initialMode === "not_done" ? "not_done" : "done");
    setNotes("");
    setReason(initialReason || "");
    setError("");
    setIsSaving(false);
  }, [isOpen, task?.id, initialMode, initialReason]);

  const seriesMeta = parseTaskSeriesMeta(task);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;

    if (mode === "not_done") {
      const trimmed = reason.trim();
      if (!trimmed) {
        setError("يرجى كتابة سبب عدم تنفيذ المهمة");
        textareaRef.current?.focus();
        return;
      }
      setIsSaving(true);
      try {
        await onConfirmNotDone(trimmed);
      } finally {
        setIsSaving(false);
      }
      return;
    }

    setIsSaving(true);
    try {
      await onConfirmDone(notes.trim() || null);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen && Boolean(task)}
      onClose={onClose}
      title={mode === "done" ? "تأكيد إتمام المهمة" : "المهمة ما اتعملتش"}
      maxWidth="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Outcome Tabs */}
        <div
          role="tablist"
          aria-label="حالة تنفيذ المهمة"
          className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-zinc-900 border border-zinc-800"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === "done"}
            onClick={() => {
              setMode("done");
              setError("");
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

        {/* Task Header Summary */}
        {task && (
          <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 px-3.5 py-2.5 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-zinc-100 break-words">
                {task.title}
              </span>
              {seriesMeta && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-violet-500/15 border border-violet-500/30 text-[10px] font-bold text-violet-300 shrink-0">
                  <CalendarRange className="w-3 h-3" />
                  <span>
                    يوم {seriesMeta.dayIndex}/{seriesMeta.totalDays}
                  </span>
                </span>
              )}
            </div>
            {task.dueDate && (
              <p className="text-[11px] font-mono text-zinc-400">
                التاريخ: {task.dueDate}
              </p>
            )}
          </div>
        )}

        {mode === "done" ? (
          <div className="space-y-3">
            <div className="flex items-start gap-2.5 rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-3 text-xs text-emerald-200">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <p className="font-bold text-emerald-300">تأكيد إتمام المهمة</p>
                <p className="text-[11px] text-emerald-200/85">
                  هل تم إنجاز هذه المهمة بالفعل؟ يمكنك إضافة ملاحظة اختيارية قبل
                  التأكيد.
                </p>
              </div>
            </div>

            <div>
              <label
                htmlFor={notesId}
                className="block text-xs font-semibold text-zinc-200 mb-1.5"
              >
                ملاحظة قبل التأكيد (اختياري)
              </label>
              <textarea
                id={notesId}
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="اكتب أي ملاحظة أو نتيجة مهمة حول إنجاز هذه المهمة..."
                className="w-full rounded-xl border border-zinc-800 bg-zinc-900/90 p-3 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-emerald-500 focus:outline-none resize-none"
              />
            </div>
          </div>
        ) : (
          <div className="space-y-3 rounded-2xl border border-rose-500/25 bg-rose-500/5 p-3.5">
            <div className="space-y-1.5">
              <span className="block text-[11px] font-semibold text-rose-300">
                أسباب سريعة
              </span>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_TASK_REASONS.map((chip) => {
                  const active = reason.trim() === chip;
                  return (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => {
                        setReason(chip);
                        setError("");
                      }}
                      className={`px-2.5 py-1 rounded-xl text-[11px] font-medium border transition-colors cursor-pointer ${
                        active
                          ? "bg-rose-500/20 border-rose-500/50 text-rose-200"
                          : "bg-zinc-900 border-zinc-800 text-zinc-300 hover:border-rose-500/35 hover:text-rose-200"
                      }`}
                    >
                      {chip}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label
                htmlFor={reasonId}
                className="block text-xs font-semibold text-zinc-200 mb-1.5"
              >
                ليه المهمة ما اتعملتش؟ <span className="text-rose-400">*</span>
              </label>
              <textarea
                id={reasonId}
                ref={textareaRef}
                rows={3}
                value={reason}
                onChange={(e) => {
                  setReason(e.target.value);
                  if (error) setError("");
                }}
                aria-invalid={Boolean(error)}
                aria-describedby={error ? errorId : undefined}
                placeholder="اكتب السبب باختصار عشان تفتكره في سجل اليوم..."
                className="w-full rounded-xl border border-zinc-800 bg-zinc-900/90 p-3 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-rose-500 focus:outline-none resize-none"
              />
              {error && (
                <p
                  id={errorId}
                  role="alert"
                  className="mt-1.5 flex items-center gap-1.5 text-[11px] text-rose-300"
                >
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{error}</span>
                </p>
              )}
            </div>
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-zinc-800">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-xs font-medium text-zinc-300 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            إلغاء
          </button>
          <button
            type="submit"
            disabled={isSaving}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white transition-colors disabled:opacity-50 cursor-pointer ${
              mode === "not_done"
                ? "bg-rose-600 hover:bg-rose-500"
                : "bg-emerald-600 hover:bg-emerald-500"
            }`}
          >
            {mode === "not_done" ? (
              <XCircle className="w-4 h-4" />
            ) : (
              <CheckCircle2 className="w-4 h-4" />
            )}
            <span>
              {isSaving
                ? "جاري الحفظ..."
                : mode === "not_done"
                  ? "تأكيد: ما اتعملتش"
                  : "تأكيد الإتمام"}
            </span>
          </button>
        </div>
      </form>
    </Modal>
  );
}
