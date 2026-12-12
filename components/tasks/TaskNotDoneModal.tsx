"use client";

import { useState, useEffect, useId, useRef } from "react";
import { XCircle, AlertCircle } from "lucide-react";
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

interface TaskNotDoneModalProps {
  isOpen: boolean;
  task: any | null;
  initialReason?: string;
  onClose: () => void;
  onConfirm: (reason: string) => Promise<void> | void;
}

export default function TaskNotDoneModal({
  isOpen,
  task,
  initialReason = "",
  onClose,
  onConfirm,
}: TaskNotDoneModalProps) {
  const [reason, setReason] = useState(initialReason);
  const [error, setError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const textareaId = useId();
  const errorId = useId();
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      setReason(initialReason || "");
      setError("");
      setIsSaving(false);
    }
  }, [isOpen, task?.id, initialReason]);

  if (!isOpen || !task) return null;

  const seriesMeta = parseTaskSeriesMeta(task);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = reason.trim();
    if (!trimmed) {
      setError("من فضلك اكتب سبب عدم إتمام المهمة عشان تقدر تراجعه بعدين.");
      textareaRef.current?.focus();
      return;
    }

    setIsSaving(true);
    setError("");
    try {
      await onConfirm(trimmed);
      onClose();
    } catch {
      setError("تعذر حفظ الحالة، حاول مرة أخرى.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      maxWidth="md"
      title={
        <span className="flex items-center gap-2 text-rose-300">
          <XCircle className="w-5 h-5 text-rose-400 shrink-0" />
          <span>تسجيل المهمة: ما اتعملتش</span>
        </span>
      }
      description="هتظهر في «عملت إيه النهاردة» على أنها ما اتعملتش مع السبب اللي هتسجله."
    >
      <form onSubmit={handleSubmit} className="space-y-4 text-right" noValidate>
        <div className="p-3.5 rounded-2xl bg-zinc-900/70 border border-zinc-800 space-y-1">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="text-sm font-bold text-zinc-100">{task.title}</span>
            {seriesMeta && (
              <span className="px-2 py-0.5 rounded-full bg-violet-500/15 border border-violet-500/30 text-violet-300 text-[10px] font-bold">
                مستمرة • يوم {seriesMeta.dayIndex} من {seriesMeta.totalDays}
              </span>
            )}
          </div>
          {task.dueDate && (
            <p className="text-[11px] font-mono text-zinc-500">
              التاريخ المجدول: {task.dueDate}
            </p>
          )}
        </div>

        <div className="space-y-2">
          <span className="block text-xs font-semibold text-zinc-400">
            أسباب سريعة (اختياري):
          </span>
          <div className="flex flex-wrap gap-1.5">
            {QUICK_TASK_REASONS.map((chip) => {
              const isSelected = reason.trim() === chip;
              return (
                <button
                  key={chip}
                  type="button"
                  onClick={() => {
                    setReason(chip);
                    if (error) setError("");
                  }}
                  className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-semibold transition-colors cursor-pointer ${
                    isSelected
                      ? "bg-rose-500/20 border-rose-500/40 text-rose-200"
                      : "bg-zinc-900/80 border-zinc-800 text-zinc-300 hover:border-zinc-700 hover:text-white"
                  }`}
                >
                  {chip}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor={textareaId}
            className="block text-xs font-bold text-zinc-200"
          >
            ليه ما اتعملتش؟ <span className="text-rose-400" aria-hidden="true">*</span>
          </label>
          <textarea
            id={textareaId}
            ref={textareaRef}
            name="not_done_reason"
            rows={3}
            maxLength={500}
            required
            autoFocus
            value={reason}
            aria-invalid={error ? "true" : undefined}
            aria-describedby={error ? errorId : undefined}
            onChange={(e) => {
              setReason(e.target.value);
              if (error) setError("");
            }}
            placeholder="اكتب السبب بوضوح عشان تعرف إيه اللي عطلك وتعالجه..."
            className="w-full p-3 rounded-2xl bg-zinc-900 border border-zinc-800 text-sm text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-rose-500"
          />
          {error && (
            <p
              id={errorId}
              role="alert"
              className="flex items-center gap-1.5 text-xs text-rose-400 font-medium"
            >
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span>{error}</span>
            </p>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-zinc-800/80">
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            className="px-4 py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-300 text-xs font-semibold transition-colors cursor-pointer"
          >
            إلغاء
          </button>
          <button
            type="submit"
            disabled={isSaving}
            className="flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white text-xs font-bold shadow-lg shadow-rose-600/20 transition-colors cursor-pointer"
          >
            <XCircle className="w-4 h-4" />
            <span>{isSaving ? "جاري الحفظ..." : "تأكيد (ما اتعملتش)"}</span>
          </button>
        </div>
      </form>
    </Modal>
  );
}
