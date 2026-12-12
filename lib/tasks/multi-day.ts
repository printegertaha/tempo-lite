import { addDaysToDateString } from "@/lib/dates";

export const SERIES_TAG_PREFIX = "__series:";

export const ARABIC_WEEKDAYS: ReadonlyArray<{
  day: number; // 0=Sunday .. 6=Saturday
  shortLabel: string;
  label: string;
}> = [
  { day: 6, shortLabel: "سبت", label: "السبت" },
  { day: 0, shortLabel: "أحد", label: "الأحد" },
  { day: 1, shortLabel: "إثنين", label: "الإثنين" },
  { day: 2, shortLabel: "ثلاثاء", label: "الثلاثاء" },
  { day: 3, shortLabel: "أربعاء", label: "الأربعاء" },
  { day: 4, shortLabel: "خميس", label: "الخميس" },
  { day: 5, shortLabel: "جمعة", label: "الجمعة" },
];

export interface TaskSeriesMeta {
  seriesId: string;
  dayIndex: number;
  totalDays: number;
}

function getUtcDayOfWeek(dateStr: string): number {
  const [y, m, d] = String(dateStr || "").split("-").map(Number);
  if (!y || !m || !d) return 0;
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function encodeSeriesTag(
  seriesId: string,
  dayIndex: number,
  totalDays: number,
): string {
  const cleanId = String(seriesId || "")
    .replace(/[^a-zA-Z0-9_-]/g, "")
    .slice(0, 12);
  return `${SERIES_TAG_PREFIX}${cleanId}:${dayIndex}/${totalDays}`;
}

export function isInternalSeriesTag(tag: unknown): boolean {
  return typeof tag === "string" && tag.trim().startsWith(SERIES_TAG_PREFIX);
}

export function getVisibleTaskTags(tags: unknown): string[] {
  if (!Array.isArray(tags)) return [];
  return tags.filter(
    (t): t is string => typeof t === "string" && !isInternalSeriesTag(t),
  );
}

export function parseTaskSeriesMeta(taskOrTags: any): TaskSeriesMeta | null {
  const tags = Array.isArray(taskOrTags)
    ? taskOrTags
    : Array.isArray(taskOrTags?.tags)
      ? taskOrTags.tags
      : [];

  for (const tag of tags) {
    if (typeof tag !== "string") continue;
    const trimmed = tag.trim();
    if (!trimmed.startsWith(SERIES_TAG_PREFIX)) continue;
    const raw = trimmed.slice(SERIES_TAG_PREFIX.length);
    const match = /^([a-zA-Z0-9_-]+):(\d+)\/(\d+)$/.exec(raw);
    if (!match) continue;
    const dayIndex = Number(match[2]);
    const totalDays = Number(match[3]);
    if (dayIndex >= 1 && totalDays >= 2) {
      return {
        seriesId: match[1],
        dayIndex,
        totalDays,
      };
    }
  }
  return null;
}

export function resolveConsecutiveDates(
  startDate: string,
  daysCount: number,
): string[] {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(startDate || ""))) return [];
  const count = Math.max(1, Math.min(60, Math.round(Number(daysCount) || 1)));
  const dates: string[] = [];
  for (let i = 0; i < count; i++) {
    dates.push(addDaysToDateString(startDate, i));
  }
  return dates;
}

export function resolveWeekdayDates(params: {
  startDate: string;
  weekdays: number[];
  weeksCount?: number;
}): string[] {
  const { startDate, weekdays, weeksCount = 1 } = params;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(startDate || ""))) return [];
  const validWeekdays = new Set(
    (Array.isArray(weekdays) ? weekdays : [])
      .map((d) => Number(d))
      .filter((d) => Number.isInteger(d) && d >= 0 && d <= 6),
  );
  if (validWeekdays.size === 0) return [];

  const weeks = Math.max(1, Math.min(12, Math.round(Number(weeksCount) || 1)));
  const totalSpanDays = weeks * 7;
  const dates: string[] = [];
  for (let offset = 0; offset < totalSpanDays; offset++) {
    const dStr = addDaysToDateString(startDate, offset);
    if (validWeekdays.has(getUtcDayOfWeek(dStr))) {
      dates.push(dStr);
    }
  }
  return dates;
}

export function formatDateChipAr(dateStr: string): string {
  try {
    const [y, m, d] = dateStr.split("-").map(Number);
    if (!y || !m || !d) return dateStr;
    const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
    return new Intl.DateTimeFormat("ar-EG", {
      timeZone: "UTC",
      weekday: "short",
      day: "numeric",
      month: "short",
    }).format(dt);
  } catch {
    return dateStr;
  }
}

export function buildMultiDayTaskPayloads(
  baseTask: Record<string, any>,
  dates: string[],
): Array<Record<string, any>> {
  const uniqueDates = Array.from(
    new Set(
      (Array.isArray(dates) ? dates : []).filter((d) =>
        /^\d{4}-\d{2}-\d{2}$/.test(String(d || "")),
      ),
    ),
  ).sort();

  const visibleTags = getVisibleTaskTags(baseTask?.tags);
  const rawSubtasks = Array.isArray(baseTask?.subtasks)
    ? baseTask.subtasks
    : [];

  const cloneResetSubtasks = () =>
    rawSubtasks.map((st: any) => ({
      id: st?.id || crypto.randomUUID(),
      title: String(st?.title || ""),
      completed: false,
    }));

  if (uniqueDates.length <= 1) {
    return [
      {
        ...baseTask,
        dueDate: uniqueDates[0] ?? baseTask?.dueDate ?? null,
        tags: visibleTags,
        subtasks: cloneResetSubtasks(),
        status: "TODO",
        completedAt: null,
      },
    ];
  }

  const seriesId = crypto.randomUUID().replace(/-/g, "").slice(0, 8);
  const totalDays = uniqueDates.length;

  return uniqueDates.map((dateStr, idx) => ({
    ...baseTask,
    id: crypto.randomUUID(),
    dueDate: dateStr,
    status: "TODO",
    completedAt: null,
    subtasks: cloneResetSubtasks(),
    tags: [...visibleTags, encodeSeriesTag(seriesId, idx + 1, totalDays)],
  }));
}

export interface GroupedTaskListItem<T = any> {
  key: string;
  task: T;
  seriesId: string | null;
  seriesTasks: T[];
  allSeriesTasks: T[];
}

function compareSeriesTaskOrder(a: any, b: any): number {
  const dateA = String(a?.dueDate || "9999-99-99");
  const dateB = String(b?.dueDate || "9999-99-99");
  if (dateA !== dateB) return dateA.localeCompare(dateB);
  const idxA = parseTaskSeriesMeta(a)?.dayIndex ?? 0;
  const idxB = parseTaskSeriesMeta(b)?.dayIndex ?? 0;
  return idxA - idxB;
}

/**
 * Collapses multiple active occurrences of the same multi-day continuing series
 * into a single list card (representing the nearest active/upcoming day) while
 * attaching all matching days and full series context so users see ONE clean
 * card instead of N duplicate cards in "الكل" / "القادمة".
 */
export function groupTasksBySeries<T extends Record<string, any>>(
  visibleTasks: T[],
  options: {
    allTasks?: T[];
    todayStr?: string;
    groupSeries?: boolean;
  } = {},
): Array<GroupedTaskListItem<T>> {
  const { allTasks = visibleTasks, todayStr = "", groupSeries = true } = options;

  const allBySeries = new Map<string, T[]>();
  for (const t of allTasks) {
    if (t?.isArchived) continue;
    const meta = parseTaskSeriesMeta(t);
    if (!meta) continue;
    const bucket = allBySeries.get(meta.seriesId) || [];
    bucket.push(t);
    allBySeries.set(meta.seriesId, bucket);
  }
  for (const bucket of allBySeries.values()) {
    bucket.sort(compareSeriesTaskOrder);
  }

  if (!groupSeries) {
    return visibleTasks.map((task) => {
      const meta = parseTaskSeriesMeta(task);
      const seriesId = meta?.seriesId ?? null;
      return {
        key: String(task.id),
        task,
        seriesId,
        seriesTasks: [task],
        allSeriesTasks: seriesId ? allBySeries.get(seriesId) || [task] : [task],
      };
    });
  }

  const visibleBySeries = new Map<string, T[]>();
  for (const task of visibleTasks) {
    const meta = parseTaskSeriesMeta(task);
    if (!meta) continue;
    const bucket = visibleBySeries.get(meta.seriesId) || [];
    bucket.push(task);
    visibleBySeries.set(meta.seriesId, bucket);
  }
  for (const bucket of visibleBySeries.values()) {
    bucket.sort(compareSeriesTaskOrder);
  }

  const emittedSeries = new Set<string>();
  const result: Array<GroupedTaskListItem<T>> = [];

  for (const task of visibleTasks) {
    const meta = parseTaskSeriesMeta(task);
    if (!meta) {
      result.push({
        key: String(task.id),
        task,
        seriesId: null,
        seriesTasks: [task],
        allSeriesTasks: [task],
      });
      continue;
    }

    if (emittedSeries.has(meta.seriesId)) continue;
    emittedSeries.add(meta.seriesId);

    const group = visibleBySeries.get(meta.seriesId) || [task];
    const primary =
      (todayStr
        ? group.find((t) => t.dueDate && String(t.dueDate) >= todayStr)
        : null) || group[0];

    result.push({
      key: `series:${meta.seriesId}`,
      task: primary,
      seriesId: meta.seriesId,
      seriesTasks: group,
      allSeriesTasks: allBySeries.get(meta.seriesId) || group,
    });
  }

  return result;
}
