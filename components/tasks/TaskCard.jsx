"use client";

import { useState } from "react";
import {
  CheckCircle2,
  Calendar,
  Clock,
  Hourglass,
  Flame,
  MoreVertical,
  Edit2,
  Trash2,
  Archive,
  RotateCcw,
  Tag,
  Link2,
  Folder,
  FastForward,
  Maximize2,
  Play,
  Pause,
  CheckSquare,
  Square,
  Coffee,
  Repeat,
  XCircle,
  CalendarRange,
  ChevronDown,
} from "lucide-react";
import CompletionActionSplit from "@/components/ui/CompletionActionSplit";
import { formatArabicDueDate } from "@/lib/dates";
import {
  formatDateChipAr,
  getVisibleTaskTags,
  parseTaskSeriesMeta,
} from "@/lib/tasks/multi-day";
import { formatDurationReadableAr } from "@/components/tasks/DurationStepper";
import TruncatedTaskTitle from "@/components/tasks/TruncatedTaskTitle";
import YouTubePreviewCard, {
  normalizeYouTubeMetaList,
} from "@/components/tasks/YouTubePreviewCard";

const MUTED_META_CLASS =
  "bg-zinc-900/50 border border-zinc-800/70 text-zinc-500 font-normal";

const PRIORITY_CONFIG = {
  URGENT: {
    label: "عاجلة",
    color: MUTED_META_CLASS,
    badge: "border-zinc-800 text-zinc-500",
    glow: "",
  },
  HIGH: {
    label: "مرتفعة",
    color: MUTED_META_CLASS,
    badge: "border-zinc-800 text-zinc-500",
    glow: "",
  },
  MEDIUM: {
    label: "متوسطة",
    color: MUTED_META_CLASS,
    badge: "border-zinc-800 text-zinc-500",
    glow: "",
  },
  LOW: {
    label: "منخفضة",
    color: MUTED_META_CLASS,
    badge: "border-zinc-800 text-zinc-500",
    glow: "",
  },
};

export default function TaskCard({
  task,
  seriesTasks = null,
  allSeriesTasks = null,
  todayStr,
  onToggleStatus,
  onEdit,
  onPostpone,
  onDelete,
  onDeleteSeries,
  onArchive,
  onOpenZen,
  onStartTimer,
  isTimerRunning = false,
  runningTimerSeconds = null,
  onPauseTimer,
  onResumeTimer,
  pausedTimerSeconds = null,
  onToggleSubtask,
  onMarkNotDone,
  onReopen,
  notDoneReason = null,
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [postponeMenuOpen, setPostponeMenuOpen] = useState(false);
  const [subtasksExpanded, setSubtasksExpanded] = useState(false);
  const [seriesExpanded, setSeriesExpanded] = useState(false);
  const [titleExpanded, setTitleExpanded] = useState(false);

  const isCompleted = task.status === "COMPLETED";
  const isCancelled = task.status === "CANCELLED";
  const isFinished = isCompleted || isCancelled;
  const isTimerActiveRunning = Boolean(isTimerRunning && !isFinished);
  const seriesMeta = parseTaskSeriesMeta(task);
  const isGroupedSeries = Array.isArray(seriesTasks) && seriesTasks.length > 1;
  const displaySeriesDays =
    Array.isArray(allSeriesTasks) && allSeriesTasks.length > 1
      ? allSeriesTasks
      : Array.isArray(seriesTasks) && seriesTasks.length > 1
        ? seriesTasks
        : [];
  const completedSeriesCount = displaySeriesDays.filter(
    (d) => d.status === "COMPLETED",
  ).length;
  const visibleTags = getVisibleTaskTags(task.tags);
  const resolvedNotDoneReason = notDoneReason || task.notDoneReason || null;
  const priorityInfo = PRIORITY_CONFIG[task.priority] || PRIORITY_CONFIG.MEDIUM;
  const dueInfo = formatArabicDueDate(task.dueDate, todayStr);

  const handleToggle = (e) => {
    e?.stopPropagation?.();
    if (isCancelled) {
      if (onReopen) {
        onReopen(task.id);
      } else if (onToggleStatus) {
        onToggleStatus(task.id);
      }
      return;
    }
    if (onToggleStatus) {
      onToggleStatus(task.id);
    }
  };

  const subtasks = Array.isArray(task.subtasks) ? task.subtasks : [];
  const completedSubtasksCount = subtasks.filter((s) => s.completed).length;

  const handlePostponeClick = (days) => {
    setPostponeMenuOpen(false);
    setMenuOpen(false);
    if (onPostpone) {
      onPostpone(task.id, days);
    }
  };

  return (
    <article
      className={`group relative rounded-2xl border transition-all duration-200 bg-zinc-950/75 p-5 sm:p-6 min-h-[184px] flex flex-col justify-between h-full ${
        isCompleted
          ? "border-zinc-800/50 opacity-60 bg-zinc-900/20"
          : isCancelled
          ? "border-rose-900/50 bg-rose-950/10"
          : isTimerActiveRunning
          ? "border-violet-500/45 bg-violet-950/15 shadow-md shadow-violet-950/20"
          : dueInfo.isOverdue
          ? "border-red-950/60 hover:border-red-500/40 bg-red-950/5 shadow-md shadow-red-950/20"
          : dueInfo.isToday
          ? "border-amber-950/60 hover:border-amber-500/40 bg-amber-950/5"
          : "border-zinc-800/80 hover:border-zinc-700 hover:bg-zinc-900/50 hover:shadow-xl hover:shadow-black/50"
      }`}
    >
      <div className="min-w-0">
        {/* Top Header: Checkbox + Chevron Split + Full-Width Uniform Title */}
        <div className="flex items-start gap-2 min-w-0">
          <div className="mt-0.5 shrink-0">
            <CompletionActionSplit
              variant="checkbox"
              dropdownAlign="start"
              isCompleted={isCompleted}
              isNotDone={isCancelled}
              isOverdue={dueInfo.isOverdue}
              onComplete={handleToggle}
              onMarkNotDone={
                !isFinished && onMarkNotDone
                  ? () => onMarkNotDone(task)
                  : undefined
              }
              completeAriaLabel={
                isCancelled || isCompleted
                  ? "إعادة فتح المهمة"
                  : "إتمام المهمة"
              }
            />
          </div>

          {task.priority && (
            <span
              className="mt-1 w-4 h-4 rounded-full bg-zinc-900/80 border border-zinc-800/80 text-[10px] font-mono text-zinc-500 flex items-center justify-center leading-none shrink-0"
              title={`أولوية ${
                task.priority === "HIGH" || task.priority === "URGENT"
                  ? 1
                  : task.priority === "LOW"
                    ? 3
                    : 2
              }`}
            >
              {task.priority === "HIGH" || task.priority === "URGENT"
                ? 1
                : task.priority === "LOW"
                  ? 3
                  : 2}
            </span>
          )}

          <TruncatedTaskTitle
            title={task.title}
            isCompleted={isCompleted}
            isExpanded={titleExpanded}
            onToggleExpand={() => setTitleExpanded((prev) => !prev)}
            size="md"
          />
        </div>

        {/* Badges bar (Muted uniform gray so focus stays on task title) */}
        <div className="flex items-center gap-2 flex-wrap mt-3">

              {/* Status badge for not-done tasks */}
              {isCancelled && (
                <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full bg-rose-500/15 border border-rose-500/35 text-rose-300 font-bold">
                  <XCircle className="w-2.5 h-2.5" />
                  <span>ما اتعملتش</span>
                </span>
              )}

              {/* Start Time Badge */}
              <span className={`inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full font-mono ${MUTED_META_CLASS}`}>
                <Clock className="w-2.5 h-2.5 text-zinc-500" />
                <span>{task.startTime || "بدون معاد"}</span>
              </span>

              {/* Planned Duration Badge (always visible even when Pomodoro is active) */}
              <span className={`inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full font-mono ${MUTED_META_CLASS}`}>
                <Hourglass className="w-2.5 h-2.5 text-zinc-500" />
                <span>
                  {task.durationMinutes
                    ? formatDurationReadableAr(task.durationMinutes)
                    : "بدون مدة"}
                </span>
              </span>

              {/* Pomodoro Badge */}
              {task.isPomodoro && (
                <span className={`inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full font-mono ${MUTED_META_CLASS}`}>
                  <Flame className="w-2.5 h-2.5 text-zinc-500" />
                  <span>{task.workCycle || 25}+{task.breakCycle || 5}د بومودورو</span>
                </span>
              )}

              {/* Due Date Indicator */}
              {task.dueDate && (
                <span
                  className={`text-[10px] px-2 py-0.5 rounded-full font-mono flex items-center gap-1 ${MUTED_META_CLASS}`}
                >
                  <Calendar className="w-2.5 h-2.5 text-zinc-500" />
                  <span>{dueInfo.label}</span>
                </span>
              )}

              {/* Multi-day Series Badge */}
              {seriesMeta && (
                <span
                  className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full bg-violet-500/10 border border-violet-500/25 text-violet-300 font-bold"
                  title="مهمة مستمرة على عدة أيام"
                >
                  <CalendarRange className="w-2.5 h-2.5" />
                  <span>
                    {isGroupedSeries
                      ? `مستمرة • ${displaySeriesDays.length || seriesMeta.totalDays} أيام`
                      : `مستمرة • يوم ${seriesMeta.dayIndex}/${seriesMeta.totalDays}`}
                  </span>
                </span>
              )}

              {/* Recurring Badge */}
              {task.isRecurring && (
                <span
                  className={`inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded-full ${MUTED_META_CLASS}`}
                  title="مهمة دورية تتكرر أسبوعياً"
                >
                  <Repeat className="w-2.5 h-2.5 text-zinc-500" />
                  <span>دورية</span>
                </span>
              )}

              {/* Running Timer Status Badge */}
              {isTimerActiveRunning && (
                <span className="inline-flex items-center gap-1.5 text-[10px] px-2 py-0.5 rounded-full bg-violet-500/15 border border-violet-500/35 text-violet-200 font-bold">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 motion-safe:animate-ping" />
                  <span>جارية الآن</span>
                  {runningTimerSeconds !== null && (
                    <span dir="ltr" className="font-mono text-violet-100">
                      {`${String(Math.floor(runningTimerSeconds / 60)).padStart(2, "0")}:${String(
                        runningTimerSeconds % 60,
                      ).padStart(2, "0")}`}
                    </span>
                  )}
                </span>
              )}

              {/* Paused Timer Status Badge */}
              {!isTimerActiveRunning && pausedTimerSeconds !== null && !isFinished && (
                <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/35 text-amber-300 font-bold">
                  <Pause className="w-2.5 h-2.5" />
                  <span>متوقفة مؤقتاً</span>
                  <span dir="ltr" className="font-mono text-amber-200">
                    {`${String(Math.floor(pausedTimerSeconds / 60)).padStart(2, "0")}:${String(
                      pausedTimerSeconds % 60
                    ).padStart(2, "0")}`}
                  </span>
                </span>
              )}
            </div>

            {/* Not-Done Reason Notice */}
            {isCancelled && resolvedNotDoneReason && (
              <div className="mt-2.5 rounded-xl border border-rose-500/25 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
                <span className="font-semibold text-rose-300">السبب: </span>
                <span className="break-words">{resolvedNotDoneReason}</span>
              </div>
            )}

            {/* Description (uniform 1-line unless title card is expanded) */}
            {task.description && (
              <p
                className={`text-xs mt-2 leading-relaxed ${
                  titleExpanded
                    ? "whitespace-pre-wrap break-words"
                    : "truncate"
                } ${
                  isCompleted
                    ? "text-zinc-600 line-through"
                    : isCancelled
                      ? "text-zinc-500"
                      : "text-zinc-400"
                }`}
              >
                {task.description}
              </p>
            )}

            {normalizeYouTubeMetaList(task.youtubeMeta).length > 0 && (
              <div className="mt-3 space-y-1.5">
                {normalizeYouTubeMetaList(task.youtubeMeta).map((yt) => (
                  <YouTubePreviewCard key={yt.videoId} meta={yt} compact />
                ))}
              </div>
            )}

            {/* Grouped Multi-Day Series Schedule Drawer */}
            {isGroupedSeries && displaySeriesDays.length > 1 && (
              <div className="mt-3 pt-2.5 border-t border-zinc-900">
                <button
                  type="button"
                  onClick={() => setSeriesExpanded((prev) => !prev)}
                  className="w-full flex items-center justify-between text-[11px] text-zinc-300 hover:text-white transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-1.5">
                    <CalendarRange className="w-3.5 h-3.5 text-violet-400 shrink-0" />
                    <span>أيام المهمة:</span>
                    <span className="font-mono font-bold text-violet-300">
                      {completedSeriesCount} / {displaySeriesDays.length}
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1 text-[10px] text-zinc-400">
                    <span>{seriesExpanded ? "إخفاء" : "عرض الأيام"}</span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 transition-transform duration-150 ${
                        seriesExpanded ? "rotate-180" : ""
                      }`}
                    />
                  </span>
                </button>

                <div className="w-full h-1 rounded-full bg-zinc-900 mt-1.5 overflow-hidden">
                  <div
                    className="h-full bg-violet-500 rounded-full transition-all duration-300"
                    style={{
                      width: `${(completedSeriesCount / displaySeriesDays.length) * 100}%`,
                    }}
                  />
                </div>

                {seriesExpanded && (
                  <div className="mt-2 space-y-1.5 max-h-44 overflow-y-auto pl-1">
                    {displaySeriesDays.map((dayTask) => {
                      const dayDone = dayTask.status === "COMPLETED";
                      const dayCancelled = dayTask.status === "CANCELLED";
                      const dayDue = formatArabicDueDate(
                        dayTask.dueDate,
                        todayStr,
                      );
                      return (
                        <div
                          key={dayTask.id}
                          className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-xl bg-zinc-900/60 border border-zinc-800/70 text-[11px]"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              if (dayCancelled) {
                                onReopen?.(dayTask.id);
                              } else {
                                onToggleStatus?.(dayTask.id);
                              }
                            }}
                            className="flex items-center gap-2 min-w-0 flex-1 text-right cursor-pointer"
                          >
                            {dayDone ? (
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                            ) : dayCancelled ? (
                              <XCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                            ) : (
                              <span className="w-3.5 h-3.5 rounded-full border border-zinc-500 shrink-0" />
                            )}
                            <span
                              className={`truncate ${
                                dayDone
                                  ? "line-through text-zinc-500"
                                  : dayCancelled
                                    ? "text-rose-300"
                                    : "text-zinc-200"
                              }`}
                            >
                              {dayTask.dueDate
                                ? formatDateChipAr(dayTask.dueDate)
                                : "بدون تاريخ"}
                            </span>
                            {(dayDue.isToday || dayDue.isOverdue || dayDue.label === "غداً") && (
                              <span
                                className={`text-[10px] px-1.5 py-0.2 rounded-md shrink-0 ${
                                  dayDue.isToday
                                    ? "bg-amber-500/15 text-amber-300"
                                    : dayDue.isOverdue
                                      ? "bg-red-500/15 text-red-300"
                                      : "bg-sky-500/15 text-sky-300"
                                }`}
                              >
                                {dayDue.isToday
                                  ? "اليوم"
                                  : dayDue.isOverdue
                                    ? "متأخرة"
                                    : "غداً"}
                              </span>
                            )}
                          </button>

                          <div className="flex items-center gap-1 shrink-0">
                            {dayDone && (
                              <span className="text-[10px] text-emerald-400 font-semibold">
                                تم
                              </span>
                            )}
                            {dayCancelled && (
                              <span className="text-[10px] text-rose-400 font-semibold">
                                ما اتعملتش
                              </span>
                            )}
                            {onDelete && (
                              <button
                                type="button"
                                onClick={() => onDelete(dayTask.id)}
                                className="p-1 rounded-lg text-zinc-500 hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
                                title="حذف هذا اليوم فقط"
                                aria-label="حذف هذا اليوم فقط"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Sub-tasks checklist progress */}
            {subtasks.length > 0 && (
              <div className="mt-3 pt-2.5 border-t border-zinc-900">
                <button
                  type="button"
                  onClick={() => setSubtasksExpanded(!subtasksExpanded)}
                  className="w-full flex items-center justify-between text-[11px] text-zinc-400 hover:text-zinc-200 transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-1.5">
                    <CheckSquare className="w-3.5 h-3.5 text-violet-400" />
                    <span>المهام الفرعية:</span>
                    <span className="font-mono font-bold text-zinc-300">
                      {completedSubtasksCount} / {subtasks.length}
                    </span>
                  </div>
                  <span className="text-[10px] text-zinc-500">
                    {subtasksExpanded ? "إخفاء" : "عرض"}
                  </span>
                </button>

                {/* Progress bar */}
                <div className="w-full h-1 rounded-full bg-zinc-900 mt-1.5 overflow-hidden">
                  <div
                    className="h-full bg-violet-500 rounded-full transition-all duration-300"
                    style={{
                      width: `${(completedSubtasksCount / subtasks.length) * 100}%`,
                    }}
                  />
                </div>

                {/* Expanded Subtasks */}
                {subtasksExpanded && (
                  <div className="mt-2 space-y-1.5 pl-2">
                    {subtasks.map((st) => (
                      <div
                        key={st.id}
                        onClick={() => onToggleSubtask && onToggleSubtask(task.id, st.id)}
                        className="flex items-center gap-2 text-xs text-zinc-300 hover:text-white cursor-pointer py-0.5"
                      >
                        {st.completed ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        ) : (
                          <Square className="w-3.5 h-3.5 text-zinc-600 shrink-0" />
                        )}
                        <span className={st.completed ? "line-through text-zinc-500" : ""}>
                          {st.title}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
      </div>

      {/* Unified Card Footer: Life Area / Tags + Action Controls */}
      <footer className="flex items-center justify-between gap-2.5 mt-4 pt-3.5 border-t border-zinc-900">
        <div className="flex items-center gap-1.5 flex-wrap min-w-0 flex-1">
          {task.lifeArea && (
            <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-md bg-zinc-900 border border-zinc-800 text-zinc-300 max-w-[130px] truncate">
              <Folder className="w-2.5 h-2.5 text-zinc-400 shrink-0" />
              <span className="truncate">{task.lifeArea.name}</span>
            </span>
          )}
          {visibleTags.slice(0, 2).map((tag, idx) => (
              <span
                key={idx}
                className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-md bg-zinc-900/60 border border-zinc-800/80 text-zinc-400 max-w-[90px] truncate"
              >
                <Tag className="w-2.5 h-2.5 shrink-0" />
                <span className="truncate">{tag}</span>
              </span>
            ))}
        </div>

        {/* Action Controls (Fixed clean toolbar baseline across all cards) */}
        <div className="flex items-center gap-1 shrink-0">
            {/* Pause Running Timer OR Resume Paused Timer OR Start Stopwatch Timer Button */}
            {isTimerActiveRunning && onPauseTimer ? (
              <button
                type="button"
                onClick={() => onPauseTimer(task)}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-violet-500/20 hover:bg-violet-500/30 border border-violet-500/40 text-violet-100 text-[11px] font-bold transition-colors cursor-pointer"
                title="إيقاف مؤقت للمهمة الجارية"
              >
                <Pause className="w-3.5 h-3.5 fill-violet-200" />
                <span>إيقاف</span>
              </button>
            ) : pausedTimerSeconds !== null && onResumeTimer && !isFinished ? (
              <button
                type="button"
                onClick={() => onResumeTimer(task)}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 text-amber-200 text-[11px] font-bold transition-colors cursor-pointer"
                title="استئناف المؤقت المتوقف"
              >
                <Play className="w-3.5 h-3.5 fill-amber-300" />
                <span>استئناف</span>
              </button>
            ) : (
              onStartTimer &&
              !isFinished && (
                <button
                  type="button"
                  onClick={() => onStartTimer(task)}
                  className="p-2 rounded-xl text-zinc-400 hover:text-emerald-400 hover:bg-emerald-500/10 transition-colors cursor-pointer"
                  title="تشغيل مؤقت المهمة"
                >
                  <Play className="w-4 h-4" />
                </button>
              )
            )}

            {/* Zen Mode Button (Focus) */}
            {onOpenZen && !isFinished && (
              <button
                type="button"
                onClick={() => onOpenZen(task)}
                className="p-2 rounded-xl text-zinc-400 hover:text-violet-400 hover:bg-violet-500/10 transition-colors cursor-pointer"
                title="فتح وضع التركيز العميق (Zen Mode)"
              >
                <Maximize2 className="w-4 h-4" />
              </button>
            )}

            {/* Quick Reopen for Not-Done tasks */}
            {isCancelled && onReopen && (
              <button
                type="button"
                onClick={() => onReopen(task.id)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-zinc-900 border border-zinc-700 hover:border-violet-500/40 text-zinc-200 hover:text-white text-[11px] font-semibold transition-colors cursor-pointer"
                title="إعادة فتح المهمة"
              >
                <RotateCcw className="w-3 h-3" />
                <span>إعادة فتح</span>
              </button>
            )}

            {/* Quick Postpone Button */}
            {!isFinished && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setPostponeMenuOpen((prev) => !prev)}
                  className="p-2 rounded-xl text-zinc-400 hover:text-amber-400 hover:bg-zinc-800/60 transition-colors cursor-pointer"
                  title="تأجيل المهمة"
                >
                  <FastForward className="w-4 h-4" />
                </button>

                {postponeMenuOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-20"
                      onClick={() => setPostponeMenuOpen(false)}
                    />
                  <div
                    className="absolute left-0 mt-1 w-36 rounded-2xl bg-zinc-900 border border-zinc-800 shadow-2xl py-1 z-30 text-xs"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="px-2.5 py-1 text-[10px] text-zinc-400 font-semibold border-b border-zinc-800/80">
                      تأجيل المهمة
                    </div>
                    <button
                      type="button"
                      onClick={() => handlePostponeClick(1)}
                      className="w-full text-right px-3 py-1.5 text-zinc-200 hover:bg-zinc-800 hover:text-amber-300 transition-colors"
                    >
                      +1 يوم (غداً)
                    </button>
               
                    <button
                      type="button"
                      onClick={() => handlePostponeClick(7)}
                      className="w-full text-right px-3 py-1.5 text-zinc-200 hover:bg-zinc-800 hover:text-amber-300 transition-colors"
                    >
                      +أسبوع
                    </button>
                  </div>
                  </>
                )}
              </div>
            )}

            {/* More Menu */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen((prev) => !prev)}
                className="p-1.5 rounded-xl text-zinc-500 hover:text-zinc-200 hover:bg-zinc-800/60 transition-colors cursor-pointer"
                title="خيارات إضافية"
              >
                <MoreVertical className="w-4 h-4" />
              </button>

              {menuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-20"
                    onClick={() => setMenuOpen(false)}
                  />
                <div
                  className="absolute left-0 mt-1 w-44 rounded-2xl bg-zinc-900 border border-zinc-800 shadow-2xl py-1 z-30 text-xs"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onEdit(task);
                    }}
                    className="w-full text-right px-3 py-1.5 text-zinc-200 hover:bg-zinc-800 flex items-center gap-2 transition-colors cursor-pointer"
                  >
                    <Edit2 className="w-3.5 h-3.5 text-zinc-400" />
                    <span>تعديل</span>
                  </button>

                  {!isFinished && onMarkNotDone && (
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onMarkNotDone(task);
                      }}
                      className="w-full text-right px-3 py-1.5 text-rose-300 hover:bg-rose-500/10 flex items-center gap-2 transition-colors cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5 text-rose-400" />
                      <span>ما اتعملتش</span>
                    </button>
                  )}

                  {isCancelled && onReopen && (
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onReopen(task.id);
                      }}
                      className="w-full text-right px-3 py-1.5 text-emerald-300 hover:bg-emerald-500/10 flex items-center gap-2 transition-colors cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5 text-emerald-400" />
                      <span>إعادة فتح</span>
                    </button>
                  )}

                  {onArchive && (
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onArchive(task.id, !task.isArchived);
                      }}
                      className="w-full text-right px-3 py-1.5 text-zinc-200 hover:bg-zinc-800 flex items-center gap-2 transition-colors cursor-pointer"
                    >
                      {task.isArchived ? (
                        <>
                          <RotateCcw className="w-3.5 h-3.5 text-zinc-400" />
                          <span>استعادة</span>
                        </>
                      ) : (
                        <>
                          <Archive className="w-3.5 h-3.5 text-zinc-400" />
                          <span>أرشفة</span>
                        </>
                      )}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onDelete(task.id);
                    }}
                    className="w-full text-right px-3 py-1.5 text-red-400 hover:bg-red-500/10 flex items-center gap-2 border-t border-zinc-800/80 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{seriesMeta ? "حذف هذا اليوم" : "حذف"}</span>
                  </button>

                  {seriesMeta && onDeleteSeries && (
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onDeleteSeries(seriesMeta.seriesId);
                      }}
                      className="w-full text-right px-3 py-1.5 text-rose-300 hover:bg-rose-500/15 flex items-center gap-2 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>حذف السلسلة بالكامل</span>
                    </button>
                  )}
                </div>
                </>
              )}
            </div>
        </div>
      </footer>
    </article>
  );
}
