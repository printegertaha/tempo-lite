"use client";

import { useState, useMemo, useEffect, useRef, useCallback } from "react";
import {
  Plus,
  Search,
  Filter,
  CheckCircle2,
  Calendar,
  Clock,
  AlertTriangle,
  Folder,
  Archive,
  Layers,
  Sparkles,
  Loader2,
  ListTodo,
  Volume2,
  VolumeX,
  Trash2,
  ChevronDown,
  Check,
  XCircle,
} from "lucide-react";
import TaskCard from "./TaskCard";
import TaskModal from "./TaskModal";
import TaskOutcomeModal from "./TaskOutcomeModal";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import { activeTimerEngine } from "@/lib/timer/active-timer";
import { useActiveTimer } from "@/hooks/useActiveTimer";
import SyncStatusBadge from "@/components/sync/SyncStatusBadge";
import { useLocalTasks } from "@/hooks/useLocalTasks";
import { useLocalSession } from "@/hooks/useLocalSession";
import { useTempo } from "@/components/context/TempoContext";
import {
  localLifeAreaRepo,
  localTrackerRepo,
  localTaskSessionRepo,
} from "@/lib/local-db";
import { useKeyboardShortcuts } from "@/hooks/useKeyboardShortcuts";
import { soundManager } from "@/lib/audio";
import { getLocalDateString, getDefaultTimezone } from "@/lib/dates";
import { groupTasksBySeries, parseTaskSeriesMeta } from "@/lib/tasks/multi-day";

export default function TasksView({
  userId: propUserId,
  initialLocalDate,
  timezone,
  initialTasks,
  initialLifeAreas = [],
  initialTrackers = [],
}) {
  const { userPreferences } = useTempo();
  const [showControls, setShowControls] = useState(false);
  const { userId: sessionUserId, isGuest: sessionIsGuest } = useLocalSession();
  const userId = propUserId || sessionUserId || "guest";
  const isGuest = propUserId
    ? !propUserId || propUserId === "guest"
    : sessionIsGuest;
  const effectiveTimezone =
    userPreferences?.timezone ||
    (timezone && !isGuest ? timezone : getDefaultTimezone());
  const {
    session: timerSession,
    elapsedSeconds: timerElapsedSeconds,
    pause: pauseActiveTimer,
    resume: resumeActiveTimer,
  } = useActiveTimer();

  const {
    tasks,
    isLoaded,
    addTask,
    addTasksBatch,
    updateTask,
    updateSeriesTasks,
    toggleTaskStatus,
    markTaskNotDone,
    reopenTask,
    deleteTask,
    deleteSeriesTasks,
    deleteAllTasks,
    postponeTask,
  } = useLocalTasks(userId, initialTasks, {
    scope: "full",
    includeArchived: true,
    timezone: effectiveTimezone,
  });

  const [lifeAreas, setLifeAreas] = useState(initialLifeAreas);
  const [trackers, setTrackers] = useState(initialTrackers);

  useEffect(() => {
    let active = true;
    const loadRefs = () => {
      Promise.all([
        localLifeAreaRepo.getAllForUser(userId, false).catch(() => []),
        localTrackerRepo.getAllForUser(userId, false).catch(() => []),
      ]).then(([areas, trks]) => {
        if (!active) return;
        if (areas.length > 0 || !initialLifeAreas.length) setLifeAreas(areas);
        if (trks.length > 0 || !initialTrackers.length) setTrackers(trks);
      });
    };
    loadRefs();
    const onSynced = (ev) => {
      const types = ev?.detail?.changedTypes || [];
      if (types.includes("life_area") || types.includes("tracker")) loadRefs();
    };
    window.addEventListener("tempo_data_synced", onSynced);
    return () => {
      active = false;
      window.removeEventListener("tempo_data_synced", onSynced);
    };
  }, [userId, initialLifeAreas.length, initialTrackers.length]);

  // Filters & Tabs
  const [activeTab, setActiveTab] = useState("today"); // "today" | "all" | "overdue" | "upcoming" | "completed" | "archived"
  const [selectedAreaId, setSelectedAreaId] = useState("");
  const [areaDropdownOpen, setAreaDropdownOpen] = useState(false);
  const areaDropdownRef = useRef(null);

  useEffect(() => {
    if (!areaDropdownOpen) return;
    const onOutside = (e) => {
      if (
        areaDropdownRef.current &&
        !areaDropdownRef.current.contains(e.target)
      ) {
        setAreaDropdownOpen(false);
      }
    };
    const onEsc = (e) => {
      if (e.key === "Escape") setAreaDropdownOpen(false);
    };
    document.addEventListener("mousedown", onOutside);
    document.addEventListener("keydown", onEsc);
    return () => {
      document.removeEventListener("mousedown", onOutside);
      document.removeEventListener("keydown", onEsc);
    };
  }, [areaDropdownOpen]);
  const [selectedTrackerId, setSelectedTrackerId] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [localDate, setLocalDate] = useState(
    () => initialLocalDate || getLocalDateString(new Date(), effectiveTimezone),
  );

  useEffect(() => {
    const syncDate = () => {
      const currentLocal = getLocalDateString(new Date(), effectiveTimezone);
      setLocalDate((prev) => (prev !== currentLocal ? currentLocal : prev));
    };
    syncDate();
    const timer = setInterval(syncDate, 60000);
    return () => clearInterval(timer);
  }, [effectiveTimezone]);

  // Modal State
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState(null);
  const [taskOutcomeTarget, setTaskOutcomeTarget] = useState(null); // { task, mode: "done" | "not_done" }
  const [notDoneReasonsByTaskId, setNotDoneReasonsByTaskId] = useState({});
  const [isDeletingAll, setIsDeletingAll] = useState(false);

  const loadNotDoneReasons = useCallback(async () => {
    try {
      const uid = userId || "guest";
      const sessions = await localTaskSessionRepo.getAllForUser(uid);
      const map = {};
      const sorted = [...sessions].sort((a, b) =>
        String(b.updatedAt || b.createdAt || "").localeCompare(
          String(a.updatedAt || a.createdAt || ""),
        ),
      );
      for (const s of sorted) {
        if (
          s?.taskId &&
          !map[s.taskId] &&
          (s.status === "not_done" || s.completionSource === "not_done") &&
          s.notes
        ) {
          map[s.taskId] = s.notes;
        }
      }
      setNotDoneReasonsByTaskId(map);
    } catch (err) {
      console.error("[TasksView] Failed to load not-done reasons:", err);
    }
  }, [userId]);

  useEffect(() => {
    loadNotDoneReasons();
    const handleUpdated = () => {
      loadNotDoneReasons();
    };
    window.addEventListener("tempo_tasks_updated", handleUpdated);
    return () => window.removeEventListener("tempo_tasks_updated", handleUpdated);
  }, [loadNotDoneReasons]);

  // Sound toggle state
  const [soundEnabled, setSoundEnabled] = useState(() =>
    soundManager.isEnabled(),
  );
  const toggleSound = () => {
    const next = !soundEnabled;
    soundManager.setEnabled(next);
    setSoundEnabled(next);
    if (next) soundManager.playClick();
  };

  // Keyboard shortcuts
  useKeyboardShortcuts({
    onQuickAdd: () => {
      setEditingTask(null);
      setModalOpen(true);
    },
    onEscape: () => {
      setModalOpen(false);
    },
  });

  const todayStr = localDate || getLocalDateString();

  // Deduplicate tasks and compute in-memory dynamic statistics
  const { uniqueTaskList, stats } = useMemo(() => {
    const seen = new Set();
    const list = [];
    for (const t of tasks) {
      if (t && t.id && !seen.has(t.id)) {
        seen.add(t.id);
        list.push(t);
      }
    }

    let todayCount = 0;
    let overdueCount = 0;
    let upcomingCount = 0;
    let completedCount = 0;
    let notDoneCount = 0;
    let allActiveCount = 0;
    let archivedCount = 0;
    const seenAllSeries = new Set();
    const seenUpcomingSeries = new Set();

    for (const t of list) {
      if (t.isArchived) {
        archivedCount++;
        continue;
      }
      if (t.status === "COMPLETED") {
        completedCount++;
        continue;
      }
      if (t.status === "CANCELLED") {
        notDoneCount++;
        continue;
      }
      const meta = parseTaskSeriesMeta(t);
      if (!meta) {
        allActiveCount++;
      } else if (!seenAllSeries.has(meta.seriesId)) {
        seenAllSeries.add(meta.seriesId);
        allActiveCount++;
      }
      if (!t.dueDate) {
        continue;
      }
      if (t.dueDate === todayStr) {
        todayCount++;
      } else if (t.dueDate < todayStr) {
        overdueCount++;
      } else if (t.dueDate > todayStr) {
        if (!meta) {
          upcomingCount++;
        } else if (!seenUpcomingSeries.has(meta.seriesId)) {
          seenUpcomingSeries.add(meta.seriesId);
          upcomingCount++;
        }
      }
    }

    return {
      uniqueTaskList: list,
      stats: {
        todayCount,
        overdueCount,
        upcomingCount,
        completedCount,
        notDoneCount,
        allActiveCount,
        archivedCount,
      },
    };
  }, [tasks, todayStr]);

  // Instant Filtered Tasks List
  const filteredTasks = useMemo(() => {
    return uniqueTaskList.filter((task) => {
      // 1. Search Query
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        const matchesTitle = task.title?.toLowerCase().includes(query);
        const matchesDesc = task.description?.toLowerCase().includes(query);
        if (!matchesTitle && !matchesDesc) return false;
      }

      // 2. Life Area Filter
      if (selectedAreaId && task.lifeAreaId !== selectedAreaId) {
        return false;
      }

      // 3. Linked Tracker Filter
      if (selectedTrackerId && task.trackerId !== selectedTrackerId) {
        return false;
      }

      // 4. View Tabs
      if (activeTab === "archived") {
        return task.isArchived;
      }
      if (task.isArchived) {
        return false;
      }

      if (activeTab === "completed") {
        return task.status === "COMPLETED";
      }

      if (activeTab === "not_done") {
        return task.status === "CANCELLED";
      }

      if (activeTab === "today") {
        return (
          task.dueDate === todayStr &&
          task.status !== "COMPLETED" &&
          task.status !== "CANCELLED"
        );
      }

      if (activeTab === "overdue") {
        return (
          task.dueDate &&
          task.dueDate < todayStr &&
          task.status !== "COMPLETED" &&
          task.status !== "CANCELLED"
        );
      }

      if (activeTab === "upcoming") {
        return (
          task.dueDate &&
          task.dueDate > todayStr &&
          task.status !== "COMPLETED" &&
          task.status !== "CANCELLED"
        );
      }

      // "all"
      return task.status !== "COMPLETED" && task.status !== "CANCELLED";
    });
  }, [
    uniqueTaskList,
    activeTab,
    selectedAreaId,
    selectedTrackerId,
    searchQuery,
    todayStr,
  ]);

  const groupedTasks = useMemo(
    () =>
      groupTasksBySeries(filteredTasks, {
        allTasks: uniqueTaskList,
        todayStr,
        groupSeries: activeTab === "all" || activeTab === "upcoming",
      }),
    [filteredTasks, uniqueTaskList, todayStr, activeTab],
  );

  const [deleteAllDialogOpen, setDeleteAllDialogOpen] = useState(false);

  // Handle Delete All Tasks
  const handleConfirmDeleteAll = async () => {
    setIsDeletingAll(true);
    try {
      await deleteAllTasks();
      setDeleteAllDialogOpen(false);
    } finally {
      setIsDeletingAll(false);
    }
  };

  // Handle Modal Save (Create single/multi-day and Edit single/series)
  const handleModalSave = async (data) => {
    if (Array.isArray(data)) {
      await addTasksBatch(data);
      const hasToday = data.some((d) => d.dueDate === todayStr);
      if (!hasToday) {
        setActiveTab("upcoming");
      }
    } else if (editingTask) {
      if (data?._applyToSeries && data?._seriesId) {
        const { _applyToSeries, _seriesId, ...patch } = data;
        await updateSeriesTasks(_seriesId, editingTask.id, patch);
      } else {
        await updateTask(editingTask.id, data);
      }
    } else {
      await addTask(data);
      if (!data.dueDate || !data.startTime) {
        setActiveTab("all");
      }
    }
    setModalOpen(false);
    setEditingTask(null);
  };

  const handleToggleTaskClick = async (taskId) => {
    const target = uniqueTaskList.find((t) => t.id === taskId);
    if (!target) {
      await toggleTaskStatus(taskId);
      return;
    }
    if (target.status !== "COMPLETED" && target.status !== "CANCELLED") {
      setTaskOutcomeTarget({ task: target, mode: "done" });
      return;
    }
    await toggleTaskStatus(taskId);
  };

  const handleConfirmTaskDone = async (notes) => {
    const targetTask = taskOutcomeTarget?.task;
    if (!targetTask) return;
    await toggleTaskStatus(targetTask.id, notes);
    await loadNotDoneReasons();
    setTaskOutcomeTarget(null);
  };

  const handleConfirmNotDone = async (reason) => {
    const targetTask = taskOutcomeTarget?.task;
    if (!targetTask) return;
    await markTaskNotDone(
      targetTask.id,
      reason,
      targetTask.dueDate || todayStr,
    );
    await loadNotDoneReasons();
    setTaskOutcomeTarget(null);
  };

  const handleReopenTask = async (taskId) => {
    await reopenTask(taskId);
    await loadNotDoneReasons();
  };

  // Handle Subtask toggle
  const handleToggleSubtask = async (taskId, subtaskId) => {
    const task = uniqueTaskList.find((t) => t.id === taskId);
    if (!task) return;

    const subtasks = Array.isArray(task.subtasks) ? [...task.subtasks] : [];
    const updatedSubtasks = subtasks.map((st) =>
      st.id === subtaskId ? { ...st, completed: !st.completed } : st,
    );

    const allCompleted =
      updatedSubtasks.length > 0 && updatedSubtasks.every((st) => st.completed);
    await updateTask(taskId, {
      subtasks: updatedSubtasks,
      status: allCompleted ? "COMPLETED" : "TODO",
    });
  };

  // Tabs Configuration for Unified Header (اليوم -> الكل -> المتأخرة -> القادمة -> المكتملة -> الأرشيف)
  const FILTER_TABS = [
    {
      id: "today",
      label: "اليوم",
      count: stats.todayCount,
      icon: Calendar,
      activeColor:
        "bg-violet-600/20 text-violet-300 border-violet-500/40 shadow-sm",
      badgeColor: "bg-violet-500/25 text-violet-200",
    },
    {
      id: "all",
      label: "الكل",
      count: stats.allActiveCount,
      icon: ListTodo,
      activeColor: "bg-zinc-800 text-zinc-100 border-zinc-700 shadow-sm",
      badgeColor: "bg-zinc-850 text-zinc-300",
    },
    {
      id: "overdue",
      label: "المتأخرة",
      count: stats.overdueCount,
      icon: AlertTriangle,
      activeColor: "bg-red-500/20 text-red-300 border-red-500/40 shadow-sm",
      badgeColor:
        stats.overdueCount > 0
          ? "bg-red-500/30 text-red-200 font-black animate-pulse"
          : "bg-zinc-800 text-zinc-400",
    },
    {
      id: "upcoming",
      label: "القادمة",
      count: stats.upcomingCount,
      icon: Clock,
      activeColor: "bg-sky-500/20 text-sky-300 border-sky-500/40 shadow-sm",
      badgeColor: "bg-sky-500/25 text-sky-200",
    },
    {
      id: "completed",
      label: "المكتملة",
      count: stats.completedCount,
      icon: CheckCircle2,
      activeColor:
        "bg-emerald-500/20 text-emerald-300 border-emerald-500/40 shadow-sm",
      badgeColor: "bg-emerald-500/25 text-emerald-200",
    },
    {
      id: "not_done",
      label: "ما اتعملتش",
      count: stats.notDoneCount,
      icon: XCircle,
      activeColor:
        "bg-rose-500/20 text-rose-300 border-rose-500/40 shadow-sm",
      badgeColor: "bg-rose-500/25 text-rose-200",
    },
    {
      id: "archived",
      label: "الأرشيف",
      count: stats.archivedCount,
      icon: Archive,
      activeColor: "bg-zinc-800 text-zinc-300 border-zinc-700 shadow-sm",
      badgeColor: "bg-zinc-850 text-zinc-400",
    },
  ];

  return (
    <div className="space-y-5 select-none">
      {/* Page Header: Clickable "إدارة المهام والأولويات" toggle + "+" Quick Add button */}
      <div className="flex items-center justify-between gap-3 border-b border-zinc-800/80 pb-4">
        <button
          type="button"
          onClick={() => setShowControls((prev) => !prev)}
          aria-expanded={showControls}
          className="group flex items-center gap-2 text-right cursor-pointer focus:outline-none"
        >
          <h1 className="text-xl sm:text-3xl font-extrabold text-zinc-100 group-hover:text-violet-300 transition-colors tracking-tight">
            إدارة المهام والأولويات
          </h1>
          <ChevronDown
            className={`w-5 h-5 text-zinc-400 group-hover:text-violet-300 transition-transform duration-200 ${
              showControls ? "rotate-180" : ""
            }`}
          />
        </button>

        <button
          type="button"
          onClick={() => {
            setEditingTask(null);
            setModalOpen(true);
          }}
          aria-label="إضافة مهمة جديدة"
          title="إضافة مهمة جديدة"
          className="p-2.5 rounded-xl bg-gray-950 hover:bg-gray-900 text-white shadow-lg shadow-violet-600/30 transition-all active:scale-95 cursor-pointer shrink-0"
        >
          <Plus className="w-5 h-5" />
        </button>
      </div>

      {showControls && (
        <div className="space-y-4">
          {/* 1. Sleek Compact Top Bar: New Task on far right, Delete All on far left */}
          <div className="flex items-center justify-between gap-3 p-3.5 sm:p-4 rounded-2xl bg-[#0c0e17]/90 border border-zinc-800/80 shadow-xl backdrop-blur-xl">
            <button
              type="button"
              onClick={() => {
                setEditingTask(null);
                setModalOpen(true);
              }}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-bold shadow-lg shadow-violet-600/30 transition-all active:scale-95 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>مهمة جديدة</span>
            </button>

            <button
              type="button"
              onClick={() => setDeleteAllDialogOpen(true)}
              disabled={isDeletingAll || uniqueTaskList.length === 0}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-bold transition-all active:scale-95 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed bg-zinc-900 hover:bg-rose-500/15 text-zinc-400 hover:text-rose-300 border-zinc-800 hover:border-rose-500/35"
              title="حذف جميع المهام"
            >
              {isDeletingAll ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Trash2 className="w-4 h-4" />
              )}
              <span className="hidden sm:inline">حذف الكل</span>
            </button>
          </div>

          {/* 10. Unified Compact Interactive Filter Bar (Replaces redundant stat cards & horizontal tabs) */}
          <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
            {/* Outer padded container -> Inner scrollable tabs div with ultra-thin hairline scrollbar */}
            <div className="p-1.5 rounded-2xl bg-zinc-950/80 border border-zinc-800/80">
              <div
                role="tablist"
                aria-label="تصفية المهام"
                style={{
                  scrollbarWidth: "thin",
                  scrollbarColor: "rgba(161,161,170,0.22) transparent",
                }}
                className="flex sm:grid sm:grid-cols-7 gap-1.5 pb-1 sm:pb-0 overflow-x-auto sm:overflow-visible snap-x snap-proximity [&::-webkit-scrollbar]:h-[2px] [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-zinc-600/40"
              >
                {FILTER_TABS.map((tab) => {
                  const Icon = tab.icon;
                  const isActive = activeTab === tab.id;

                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={(e) => {
                        setActiveTab(tab.id);
                        soundManager.playClick();
                        e.currentTarget.scrollIntoView({
                          block: "nearest",
                          inline: "nearest",
                          behavior: "smooth",
                        });
                      }}
                      className={`shrink-0 sm:shrink snap-start flex items-center justify-center gap-1.5 px-3 sm:px-2.5 py-2 rounded-xl border transition-all text-xs font-semibold cursor-pointer whitespace-nowrap ${
                        isActive
                          ? tab.activeColor
                          : "border-transparent text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900/60"
                      }`}
                    >
                      <Icon
                        className={`w-3.5 h-3.5 ${
                          isActive
                            ? ""
                            : tab.id === "overdue" && tab.count > 0
                              ? "text-red-400"
                              : "text-zinc-500"
                        }`}
                      />
                      <span className="truncate">{tab.label}</span>
                      <span
                        className={`px-1.5 py-0.2 rounded-md font-mono text-[10px] font-bold ${
                          isActive
                            ? tab.badgeColor
                            : "text-zinc-500 bg-zinc-900"
                        }`}
                      >
                        {tab.count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Filter by Life Area (Custom Dropdown) & Instant Search */}
            <div className="flex items-center gap-2">
              {lifeAreas.length > 0 && (
                <div className="relative shrink-0" ref={areaDropdownRef}>
                  <button
                    type="button"
                    onClick={() => setAreaDropdownOpen((v) => !v)}
                    aria-expanded={areaDropdownOpen}
                    aria-haspopup="listbox"
                    className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                      selectedAreaId
                        ? "bg-violet-600/15 border-violet-500/40 text-violet-200"
                        : "bg-zinc-900 border-zinc-800 text-zinc-300 hover:border-zinc-700"
                    }`}
                  >
                    <Folder className="w-3.5 h-3.5 text-violet-400 shrink-0" />
                    <span className="max-w-[110px] truncate">
                      {lifeAreas.find((a) => a.id === selectedAreaId)?.name ||
                        "جميع المجالات"}
                    </span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 text-zinc-400 transition-transform duration-150 ${
                        areaDropdownOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>

                  {areaDropdownOpen && (
                    <div
                      role="listbox"
                      className="absolute right-0 sm:left-0 sm:right-auto top-full mt-1.5 min-w-[180px] max-h-60 overflow-y-auto p-1.5 rounded-2xl bg-[#0c0e17]/98 border border-zinc-800 shadow-2xl backdrop-blur-2xl z-40 space-y-0.5 animate-in fade-in slide-in-from-top-1 duration-150"
                    >
                      <button
                        type="button"
                        role="option"
                        aria-selected={!selectedAreaId}
                        onClick={() => {
                          setSelectedAreaId("");
                          setAreaDropdownOpen(false);
                        }}
                        className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                          !selectedAreaId
                            ? "bg-violet-600/20 text-violet-200"
                            : "text-zinc-300 hover:bg-zinc-800/70"
                        }`}
                      >
                        <span>جميع المجالات</span>
                        {!selectedAreaId && (
                          <Check className="w-3.5 h-3.5 text-violet-400 shrink-0" />
                        )}
                      </button>
                      {lifeAreas.map((a) => {
                        const isSelected = selectedAreaId === a.id;
                        return (
                          <button
                            key={a.id}
                            type="button"
                            role="option"
                            aria-selected={isSelected}
                            onClick={() => {
                              setSelectedAreaId(a.id);
                              setAreaDropdownOpen(false);
                            }}
                            className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                              isSelected
                                ? "bg-violet-600/20 text-violet-200"
                                : "text-zinc-300 hover:bg-zinc-800/70"
                            }`}
                          >
                            <span className="truncate">{a.name}</span>
                            {isSelected && (
                              <Check className="w-3.5 h-3.5 text-violet-400 shrink-0" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              <div className="relative flex-1 md:w-48">
                <Search className="w-3.5 h-3.5 text-zinc-500 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="بحث في المهام..."
                  className="w-full pr-8 pl-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-violet-500"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 2. Tasks Content Cards: Starts Immediately without scrolling */}
      {!isLoaded ? (
        <div className="py-16 text-center space-y-3">
          <Loader2 className="w-8 h-8 animate-spin text-violet-500 mx-auto" />
          <p className="text-xs text-zinc-500">
            جاري قراءة البيانات المحلية...
          </p>
        </div>
      ) : filteredTasks.length === 0 ? (
        <div className="p-8 sm:p-12 rounded-3xl bg-zinc-950/60 border border-zinc-800/80 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-zinc-900/90 border border-zinc-800 flex items-center justify-center mx-auto text-zinc-400">
            {activeTab === "overdue" ? (
              <CheckCircle2 className="w-6 h-6 text-emerald-400" />
            ) : (
              <ListTodo className="w-6 h-6 text-violet-400" />
            )}
          </div>
          <div>
            <h3 className="text-sm font-bold text-zinc-200">
              {activeTab === "overdue"
                ? "ممتاز! لا توجد أية مهام متأخرة لديك"
                : activeTab === "today"
                  ? "لا توجد مهام مستحقة لليوم"
                  : activeTab === "completed"
                    ? "لا توجد مهام مكتملة في هذا العرض"
                    : activeTab === "archived"
                      ? "الأرشيف فارغ"
                      : "لا توجد مهام تطابق هذا الفلتر"}
            </h3>
            <p className="text-xs text-zinc-500 max-w-sm mx-auto mt-1">
              {activeTab === "overdue"
                ? "جدولك يسير في موعده بدقة. واصل الحفاظ على زخم إنجازك!"
                : "أضف مهامك الجديدة لتنظيم يومك بدقة والربط بين أهدافك وعاداتك."}
            </p>
          </div>
        </div>
      ) : (
        /* Responsive Card Grid with generous card sizing */
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
          {groupedTasks.map(({ key, task, seriesTasks, allSeriesTasks }) => (
            <TaskCard
              key={key}
              task={task}
              seriesTasks={seriesTasks}
              allSeriesTasks={allSeriesTasks}
              todayStr={todayStr}
              onToggleStatus={handleToggleTaskClick}
              onEdit={(t) => {
                setEditingTask(t);
                setModalOpen(true);
              }}
              onPostpone={(id, days) => postponeTask(id, days)}
              onDelete={deleteTask}
              onDeleteSeries={deleteSeriesTasks}
              onArchive={async (id, archived) => {
                await updateTask(id, { isArchived: archived });
              }}
              onOpenZen={(t) =>
                activeTimerEngine.requestStart(
                  t,
                  "zen_pomodoro",
                  userId || "guest",
                )
              }
              onStartTimer={(t) =>
                activeTimerEngine.requestStart(
                  t,
                  "stopwatch",
                  userId || "guest",
                )
              }
              isTimerRunning={Boolean(
                timerSession &&
                  timerSession.status === "running" &&
                  timerSession.isRunning &&
                  timerSession.taskId === task.id,
              )}
              runningTimerSeconds={
                timerSession &&
                timerSession.status === "running" &&
                timerSession.isRunning &&
                timerSession.taskId === task.id
                  ? timerElapsedSeconds
                  : null
              }
              onPauseTimer={() => pauseActiveTimer()}
              pausedTimerSeconds={
                timerSession &&
                timerSession.status === "paused" &&
                timerSession.taskId === task.id
                  ? timerElapsedSeconds
                  : null
              }
              onResumeTimer={() => resumeActiveTimer()}
              onToggleSubtask={handleToggleSubtask}
              onMarkNotDone={(t) =>
                setTaskOutcomeTarget({ task: t, mode: "not_done" })
              }
              onReopen={handleReopenTask}
              notDoneReason={notDoneReasonsByTaskId[task.id] || null}
            />
          ))}
        </div>
      )}

      {/* Task Creation & Edit Modal */}
      <TaskModal
        key={editingTask?.id || "new"}
        isOpen={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditingTask(null);
        }}
        task={editingTask}
        lifeAreas={lifeAreas}
        trackers={trackers}
        todayStr={todayStr}
        onSave={handleModalSave}
      />

      {/* Task Done / Not Done Confirmation Modal */}
      <TaskOutcomeModal
        isOpen={Boolean(taskOutcomeTarget)}
        task={taskOutcomeTarget?.task || null}
        initialMode={taskOutcomeTarget?.mode || "done"}
        initialReason={
          taskOutcomeTarget?.task
            ? notDoneReasonsByTaskId[taskOutcomeTarget.task.id] || ""
            : ""
        }
        onClose={() => setTaskOutcomeTarget(null)}
        onConfirmDone={handleConfirmTaskDone}
        onConfirmNotDone={handleConfirmNotDone}
      />

      {/* Confirm Delete All Tasks Modal */}
      <ConfirmDialog
        isOpen={deleteAllDialogOpen}
        onClose={() => !isDeletingAll && setDeleteAllDialogOpen(false)}
        onConfirm={handleConfirmDeleteAll}
        title="هل تريد حذف جميع المهام؟"
        description="تحذير: سيتم حذف كافة المهام نهائياً بما فيها المهام المكتملة والمؤرشفة، ولا يمكن التراجع عن هذا الإجراء."
        confirmLabel="حذف"
        cancelLabel="إلغاء"
        isDestructive={true}
        isLoading={isDeletingAll}
      />
    </div>
  );
}
