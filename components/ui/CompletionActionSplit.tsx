"use client";

import { useEffect, useState } from "react";
import {
  Check,
  CheckCircle2,
  ChevronDown,
  Circle,
  Loader2,
  XCircle,
} from "lucide-react";

interface CompletionActionSplitProps {
  variant?: "checkbox" | "check-icon";
  menuOnly?: boolean;
  isCompleted?: boolean;
  isNotDone?: boolean;
  isOverdue?: boolean;
  isLoading?: boolean;
  disabled?: boolean;
  onComplete?: (e?: React.MouseEvent<HTMLButtonElement>) => void;
  onMarkNotDone?: () => void;
  notDoneLabel?: string;
  extraAction?: {
    label: string;
    onClick: () => void;
  };
  completeAriaLabel?: string;
  menuAriaLabel?: string;
  dropdownAlign?: "start" | "end";
  completeTestId?: string;
  menuTestId?: string;
}

export default function CompletionActionSplit({
  variant = "checkbox",
  menuOnly = false,
  isCompleted = false,
  isNotDone = false,
  isOverdue = false,
  isLoading = false,
  disabled = false,
  onComplete,
  onMarkNotDone,
  notDoneLabel = "ما اتعملتش",
  extraAction,
  completeAriaLabel = "تأكيد الإتمام",
  menuAriaLabel = "خيارات الحالة",
  dropdownAlign = "start",
  completeTestId,
  menuTestId,
}: CompletionActionSplitProps) {
  const [open, setOpen] = useState(false);

  const hasMenu =
    menuOnly && Boolean(onMarkNotDone || extraAction) && !isCompleted && !isNotDone;

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open]);

  const positionClass = dropdownAlign === "end" ? "left-0" : "right-0";

  return (
    <div
      className="relative inline-flex items-center gap-0.5 shrink-0"
      onTouchStart={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
    >
      {!menuOnly && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            if (!disabled && !isLoading) {
              onComplete?.(e);
            }
          }}
          disabled={disabled || isLoading}
          data-testid={completeTestId}
          aria-label={completeAriaLabel}
          title={completeAriaLabel}
          className={
            variant === "checkbox"
              ? `p-1 rounded-lg transition-all active:scale-90 shrink-0 cursor-pointer disabled:opacity-50 ${
                  isCompleted
                    ? "text-emerald-400 hover:text-emerald-300"
                    : isNotDone
                      ? "text-rose-400 hover:text-rose-300"
                      : isOverdue
                        ? "text-red-400 hover:text-red-300"
                        : "text-zinc-500 hover:text-emerald-400"
                }`
              : `w-9 h-9 rounded-xl border flex items-center justify-center transition-all active:scale-95 shrink-0 cursor-pointer disabled:opacity-50 ${
                  isCompleted
                    ? "bg-emerald-500/25 border-emerald-500/50 text-emerald-300"
                    : isNotDone
                      ? "bg-rose-500/20 border-rose-500/40 text-rose-300"
                      : "bg-emerald-600/20 hover:bg-emerald-600/30 border-emerald-500/35 text-emerald-300"
                }`
          }
        >
          {isLoading ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : variant === "checkbox" ? (
            isCompleted ? (
              <CheckCircle2 className="w-5 h-5 fill-emerald-500/10 text-emerald-400" />
            ) : isNotDone ? (
              <XCircle className="w-5 h-5 fill-rose-500/10 text-rose-400" />
            ) : (
              <Circle className="w-5 h-5" />
            )
          ) : isNotDone ? (
            <XCircle className="w-4 h-4" />
          ) : (
            <Check className="w-4 h-4" />
          )}
        </button>
      )}

      {hasMenu && (
        <>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setOpen((prev) => !prev);
            }}
            data-testid={menuTestId}
            aria-label={menuAriaLabel}
            aria-expanded={open}
            aria-haspopup="menu"
            title={menuAriaLabel}
            className="min-w-[26px] min-h-[32px] flex items-center justify-center rounded-lg text-zinc-500 hover:text-zinc-200 hover:bg-zinc-800/70 transition-colors cursor-pointer"
          >
            <ChevronDown
              className={`w-3.5 h-3.5 transition-transform duration-150 ${
                open ? "rotate-180 text-zinc-200" : ""
              }`}
            />
          </button>

          {open && (
            <>
              <div
                className="fixed inset-0 z-30"
                onClick={(e) => {
                  e.stopPropagation();
                  setOpen(false);
                }}
              />
              <div
                role="menu"
                className={`absolute top-full ${positionClass} mt-1.5 w-40 rounded-2xl bg-zinc-950 border border-zinc-800 shadow-2xl p-1.5 z-40 space-y-0.5 text-right text-xs`}
                onClick={(e) => e.stopPropagation()}
              >
                {onMarkNotDone && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setOpen(false);
                      onMarkNotDone();
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2.5 rounded-xl text-rose-300 hover:bg-rose-500/15 font-bold transition-colors cursor-pointer"
                  >
                    <XCircle className="w-4 h-4 shrink-0" />
                    <span>{notDoneLabel}</span>
                  </button>
                )}

                {extraAction && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setOpen(false);
                      extraAction.onClick();
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-zinc-300 hover:text-white hover:bg-zinc-900 font-medium transition-colors cursor-pointer"
                  >
                    <span>{extraAction.label}</span>
                  </button>
                )}
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
