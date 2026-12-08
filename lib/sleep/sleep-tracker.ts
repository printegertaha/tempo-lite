import { addDaysToDateString, getLocalDateString, splitUtcToLocalDateTime } from "@/lib/dates";

export const MAX_SLEEP_DURATION_HOURS = 72;
export const MAX_SLEEP_DURATION_MS = MAX_SLEEP_DURATION_HOURS * 60 * 60 * 1000;
export const MAX_SLEEP_DAY_SPAN = 2;

export type SleepType = "main" | "nap";

export interface AwakeInterval {
  id: string;
  wokeAt: string;
  resumedAt: string | null;
}

export interface SleepSession {
  id: string;
  userId: string;
  type: SleepType;
  startedAt: string;
  endedAt: string | null;
  awakeIntervals: AwakeInterval[];
  localDate: string;
  timezone: string;
  createdAt: string;
  updatedAt: string;
}

export interface SleepDurationBreakdown {
  netSleepMs: number;
  rawSpanMs: number;
  awakeMs: number;
  totalMinutes: number;
  hours: number;
  minutes: number;
  formattedArabic: string;
}

function generateId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `sleep_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export function formatSleepMinutesArabic(totalMinutes: number): string {
  const safe = Math.max(0, Math.floor(totalMinutes));
  if (safe === 0) return "أقل من دقيقة";
  const hours = Math.floor(safe / 60);
  const mins = safe % 60;

  const hPart =
    hours === 0
      ? ""
      : hours === 1
        ? "ساعة"
        : hours === 2
          ? "ساعتان"
          : hours <= 10
            ? `${hours} ساعات`
            : `${hours} ساعة`;

  const mPart =
    mins === 0
      ? ""
      : mins === 1
        ? "دقيقة"
        : mins === 2
          ? "دقيقتان"
          : mins <= 10
            ? `${mins} دقائق`
            : `${mins} دقيقة`;

  if (hPart && mPart) return `${hPart} و ${mPart}`;
  return hPart || mPart;
}

/**
 * Computes net sleep duration directly from persisted UTC timestamps,
 * excluding any explicitly recorded awake intervals (merged to avoid double-counting).
 * Does not depend on any browser timer staying alive.
 */
export function calculateSleepDuration(
  session: Pick<SleepSession, "startedAt" | "endedAt" | "awakeIntervals">,
  nowMs: number = Date.now()
): SleepDurationBreakdown {
  const startMs = new Date(session.startedAt).getTime();
  const endMs = session.endedAt ? new Date(session.endedAt).getTime() : nowMs;

  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
    return {
      netSleepMs: 0,
      rawSpanMs: 0,
      awakeMs: 0,
      totalMinutes: 0,
      hours: 0,
      minutes: 0,
      formattedArabic: "أقل من دقيقة",
    };
  }

  const rawSpanMs = endMs - startMs;
  const intervals = Array.isArray(session.awakeIntervals) ? session.awakeIntervals : [];

  const clampedRanges: Array<[number, number]> = [];
  for (const iv of intervals) {
    const wMs = new Date(iv.wokeAt).getTime();
    const rMs = iv.resumedAt ? new Date(iv.resumedAt).getTime() : endMs;
    if (!Number.isFinite(wMs) || !Number.isFinite(rMs)) continue;
    const s = Math.max(startMs, wMs);
    const e = Math.min(endMs, rMs);
    if (e > s) {
      clampedRanges.push([s, e]);
    }
  }

  clampedRanges.sort((a, b) => a[0] - b[0]);
  const merged: Array<[number, number]> = [];
  for (const [s, e] of clampedRanges) {
    if (merged.length === 0 || s > merged[merged.length - 1][1]) {
      merged.push([s, e]);
    } else {
      merged[merged.length - 1][1] = Math.max(merged[merged.length - 1][1], e);
    }
  }

  const awakeMs = merged.reduce((sum, [s, e]) => sum + (e - s), 0);
  const netSleepMs = Math.max(0, rawSpanMs - awakeMs);
  const totalMinutes = Math.floor(netSleepMs / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  return {
    netSleepMs,
    rawSpanMs,
    awakeMs,
    totalMinutes,
    hours,
    minutes,
    formattedArabic: formatSleepMinutesArabic(totalMinutes),
  };
}

export function getActiveSleepSession(sessions: SleepSession[]): SleepSession | null {
  return sessions.find((s) => s && s.endedAt === null) || null;
}

export function isSleepSessionMidAwake(session: SleepSession | null | undefined): boolean {
  if (!session || session.endedAt !== null) return false;
  return (session.awakeIntervals || []).some((iv) => iv.resumedAt === null);
}

/**
 * Starts a new sleep session if no unfinished session exists.
 * Prevents duplicate active sessions from repeated/double clicks.
 */
export function startSleepSession(
  sessions: SleepSession[],
  params: {
    userId: string;
    type?: SleepType;
    timezone?: string;
    startedAt?: string;
    id?: string;
  }
): { sessions: SleepSession[]; session: SleepSession; created: boolean } {
  const existingActive = getActiveSleepSession(sessions);
  if (existingActive) {
    return { sessions, session: existingActive, created: false };
  }

  const timezone = params.timezone || "Africa/Cairo";
  const startedAt = params.startedAt || new Date().toISOString();
  const nowIso = new Date().toISOString();
  const newSession: SleepSession = {
    id: params.id || generateId(),
    userId: params.userId || "guest",
    type: params.type === "nap" ? "nap" : "main",
    startedAt,
    endedAt: null,
    awakeIntervals: [],
    localDate: getLocalDateString(new Date(startedAt), timezone),
    timezone,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  return {
    sessions: [newSession, ...sessions],
    session: newSession,
    created: true,
  };
}

/**
 * Optionally records waking up during an active sleep session.
 * Repeated clicks while already marked awake will not duplicate open intervals.
 */
export function recordSleepInterruption(
  sessions: SleepSession[],
  sessionId: string,
  wokeAtIso?: string
): SleepSession[] {
  const wokeAt = wokeAtIso || new Date().toISOString();
  const nowIso = new Date().toISOString();

  return sessions.map((s) => {
    if (s.id !== sessionId || s.endedAt !== null) return s;
    const intervals = Array.isArray(s.awakeIntervals) ? s.awakeIntervals : [];
    if (intervals.some((iv) => iv.resumedAt === null)) {
      return s;
    }
    const startMs = new Date(s.startedAt).getTime();
    const wokeMs = new Date(wokeAt).getTime();
    const safeWokeAt =
      Number.isFinite(startMs) && Number.isFinite(wokeMs) && wokeMs < startMs
        ? s.startedAt
        : wokeAt;

    return {
      ...s,
      awakeIntervals: [
        ...intervals,
        { id: generateId(), wokeAt: safeWokeAt, resumedAt: null },
      ],
      updatedAt: nowIso,
    };
  });
}

/**
 * Records returning to sleep after an optional mid-sleep awakening.
 */
export function resumeSleepAfterInterruption(
  sessions: SleepSession[],
  sessionId: string,
  resumedAtIso?: string
): SleepSession[] {
  const resumedAt = resumedAtIso || new Date().toISOString();
  const nowIso = new Date().toISOString();

  return sessions.map((s) => {
    if (s.id !== sessionId || s.endedAt !== null) return s;
    const intervals = Array.isArray(s.awakeIntervals) ? s.awakeIntervals : [];
    if (!intervals.some((iv) => iv.resumedAt === null)) return s;

    return {
      ...s,
      awakeIntervals: intervals.map((iv) => {
        if (iv.resumedAt !== null) return iv;
        const wokeMs = new Date(iv.wokeAt).getTime();
        const resMs = new Date(resumedAt).getTime();
        const safeResumedAt =
          Number.isFinite(wokeMs) && Number.isFinite(resMs) && resMs < wokeMs
            ? iv.wokeAt
            : resumedAt;
        return { ...iv, resumedAt: safeResumedAt };
      }),
      updatedAt: nowIso,
    };
  });
}

export function validateSleepWakeTimestamp(
  startedAtIso: string,
  endedAtIso: string,
  options: { requireStrictlyAfter?: boolean } = {}
): string | null {
  const startMs = new Date(startedAtIso).getTime();
  const endMs = new Date(endedAtIso).getTime();

  if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) {
    return "وقت الاستيقاظ غير صالح";
  }

  const isBeforeOrEqual = options.requireStrictlyAfter
    ? endMs <= startMs
    : endMs < startMs;

  if (isBeforeOrEqual) {
    return "وقت الاستيقاظ لازم يكون بعد وقت بداية النوم";
  }

  if (endMs - startMs > MAX_SLEEP_DURATION_MS) {
    return `المدة بين النوم والاستيقاظ لا يمكن أن تتجاوز ${MAX_SLEEP_DURATION_HOURS} ساعة`;
  }

  return null;
}

export function getAllowedWakeDateRange(
  startedAtIso: string,
  timezone: string = "Africa/Cairo"
): { minDate: string; maxDate: string } {
  const { localDate } = splitUtcToLocalDateTime(startedAtIso, timezone);
  return {
    minDate: localDate,
    maxDate: addDaysToDateString(localDate, MAX_SLEEP_DAY_SPAN),
  };
}

/**
 * Completes an active sleep session with an explicit or current wake timestamp.
 */
export function completeSleepSession(
  sessions: SleepSession[],
  sessionId: string,
  endedAtIso?: string,
  timezoneOverride?: string,
  options: { requireStrictlyAfter?: boolean } = {}
): SleepSession[] {
  const endedAt = endedAtIso || new Date().toISOString();
  const endMs = new Date(endedAt).getTime();

  const target = sessions.find((s) => s.id === sessionId);
  if (!target) {
    throw new Error("جلسة النوم غير موجودة");
  }

  const validationError = validateSleepWakeTimestamp(
    target.startedAt,
    endedAt,
    options
  );
  if (validationError) {
    throw new Error(validationError);
  }

  const nowIso = new Date().toISOString();
  const tz = timezoneOverride || target.timezone || "Africa/Cairo";

  return sessions.map((s) => {
    if (s.id !== sessionId) return s;
    const intervals = Array.isArray(s.awakeIntervals) ? s.awakeIntervals : [];
    const closedIntervals = intervals
      .map((iv) => {
        const closedResumed = iv.resumedAt ?? endedAt;
        return { ...iv, resumedAt: closedResumed };
      })
      .filter((iv) => new Date(iv.wokeAt).getTime() <= endMs);

    return {
      ...s,
      endedAt,
      awakeIntervals: closedIntervals,
      localDate: getLocalDateString(new Date(endedAt), tz),
      timezone: tz,
      updatedAt: nowIso,
    };
  });
}

/**
 * Manually edits historical sleep start/wake timestamps and type.
 */
export function updateHistoricalSleepSession(
  sessions: SleepSession[],
  sessionId: string,
  patch: {
    startedAt: string;
    endedAt: string | null;
    type?: SleepType;
    timezone?: string;
    awakeIntervals?: AwakeInterval[];
  }
): SleepSession[] {
  const startMs = new Date(patch.startedAt).getTime();
  if (!Number.isFinite(startMs)) {
    throw new Error("وقت بداية النوم غير صالح");
  }
  if (patch.endedAt !== null) {
    const validationError = validateSleepWakeTimestamp(
      patch.startedAt,
      patch.endedAt,
      { requireStrictlyAfter: true }
    );
    if (validationError) {
      throw new Error(validationError);
    }
  }

  const nowIso = new Date().toISOString();

  return sessions.map((s) => {
    if (s.id !== sessionId) return s;
    const tz = patch.timezone || s.timezone || "Africa/Cairo";
    const refDateStr = patch.endedAt
      ? getLocalDateString(new Date(patch.endedAt), tz)
      : getLocalDateString(new Date(patch.startedAt), tz);
    return {
      ...s,
      type: patch.type ?? s.type,
      startedAt: patch.startedAt,
      endedAt: patch.endedAt,
      awakeIntervals: patch.awakeIntervals ?? s.awakeIntervals,
      localDate: refDateStr,
      timezone: tz,
      updatedAt: nowIso,
    };
  });
}

export function deleteSleepSession(
  sessions: SleepSession[],
  sessionId: string
): SleepSession[] {
  return sessions.filter((s) => s.id !== sessionId);
}

export function formatSleepClock(iso: string, timezone: string): string {
  try {
    return new Intl.DateTimeFormat("ar-EG", {
      timeZone: timezone,
      hour: "numeric",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return splitUtcToLocalDateTime(iso, timezone).localTime;
  }
}

export function formatSleepShortDate(iso: string, timezone: string): string {
  try {
    return new Intl.DateTimeFormat("ar-EG", {
      timeZone: timezone,
      month: "short",
      day: "numeric",
    }).format(new Date(iso));
  } catch {
    return splitUtcToLocalDateTime(iso, timezone).localDate;
  }
}

export function didSleepCrossMidnight(
  startedAt: string,
  endedAt: string | null,
  timezone: string
): boolean {
  if (!endedAt) return false;
  const startLocal = getLocalDateString(new Date(startedAt), timezone);
  const endLocal = getLocalDateString(new Date(endedAt), timezone);
  return startLocal !== endLocal;
}
