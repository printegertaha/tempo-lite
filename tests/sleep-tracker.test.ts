import assert from "node:assert/strict";
import test from "node:test";
import { parseLocalDateTimeToUtc } from "@/lib/dates";
import {
  calculateSleepDuration,
  completeSleepSession,
  deleteSleepSession,
  didSleepCrossMidnight,
  getActiveSleepSession,
  getAllowedWakeDateRange,
  isSleepSessionMidAwake,
  recordSleepInterruption,
  resumeSleepAfterInterruption,
  startSleepSession,
  updateHistoricalSleepSession,
  validateSleepWakeTimestamp,
  type SleepSession,
} from "@/lib/sleep/sleep-tracker";

test("starts a main sleep session and prevents duplicate sessions on repeated clicks", () => {
  const initial: SleepSession[] = [];
  const t1 = "2026-11-27T21:00:00.000Z";

  const first = startSleepSession(initial, {
    userId: "user-1",
    type: "main",
    timezone: "Africa/Cairo",
    startedAt: t1,
  });

  assert.equal(first.created, true);
  assert.equal(first.sessions.length, 1);
  assert.equal(first.session.type, "main");
  assert.equal(first.session.startedAt, t1);
  assert.equal(first.session.endedAt, null);

  // Rapid duplicate click should NOT create a second active session
  const duplicate = startSleepSession(first.sessions, {
    userId: "user-1",
    type: "nap",
    timezone: "Africa/Cairo",
    startedAt: "2026-11-27T21:00:02.000Z",
  });

  assert.equal(duplicate.created, false);
  assert.equal(duplicate.sessions.length, 1);
  assert.equal(duplicate.session.id, first.session.id);
  assert.equal(duplicate.session.startedAt, t1);
});

test("handles overnight sleep crossing midnight in configured timezone without live timers", () => {
  const tz = "Africa/Cairo";
  const startUtc = parseLocalDateTimeToUtc("2026-11-27", "23:30", tz).toISOString();
  const wakeUtc = parseLocalDateTimeToUtc("2026-11-28", "07:15", tz).toISOString();

  const { sessions, session } = startSleepSession([], {
    userId: "user-1",
    type: "main",
    timezone: tz,
    startedAt: startUtc,
  });

  // Simulate reopening app 7h 45m later before clicking wake
  const midCheck = calculateSleepDuration(session, new Date(wakeUtc).getTime());
  assert.equal(midCheck.hours, 7);
  assert.equal(midCheck.minutes, 45);
  assert.equal(midCheck.formattedArabic, "7 ساعات و 45 دقيقة");

  const completed = completeSleepSession(sessions, session.id, wakeUtc, tz);
  assert.equal(getActiveSleepSession(completed), null);
  assert.equal(completed[0].endedAt, wakeUtc);
  assert.equal(didSleepCrossMidnight(completed[0].startedAt, completed[0].endedAt, tz), true);

  const finalDur = calculateSleepDuration(completed[0]);
  assert.equal(finalDur.totalMinutes, 7 * 60 + 45);
  assert.equal(finalDur.awakeMs, 0);
});

test("supports naps and multiple sleep periods on the same day", () => {
  const tz = "Africa/Cairo";
  const mainStart = parseLocalDateTimeToUtc("2026-11-27", "00:30", tz).toISOString();
  const mainEnd = parseLocalDateTimeToUtc("2026-11-27", "06:30", tz).toISOString();

  let state = startSleepSession([], {
    userId: "user-1",
    type: "main",
    timezone: tz,
    startedAt: mainStart,
  }).sessions;
  state = completeSleepSession(state, state[0].id, mainEnd, tz);

  // Later same day: afternoon nap
  const napStart = parseLocalDateTimeToUtc("2026-11-27", "14:00", tz).toISOString();
  const napEnd = parseLocalDateTimeToUtc("2026-11-27", "14:45", tz).toISOString();
  const napRes = startSleepSession(state, {
    userId: "user-1",
    type: "nap",
    timezone: tz,
    startedAt: napStart,
  });
  assert.equal(napRes.created, true);
  state = completeSleepSession(napRes.sessions, napRes.session.id, napEnd, tz);

  assert.equal(state.length, 2);
  const nap = state.find((s) => s.type === "nap")!;
  const main = state.find((s) => s.type === "main")!;
  assert.equal(calculateSleepDuration(main).totalMinutes, 360);
  assert.equal(calculateSleepDuration(nap).totalMinutes, 45);
  assert.equal(calculateSleepDuration(nap).formattedArabic, "45 دقيقة");
});

test("excludes explicitly recorded awake intervals accurately without inventing missing data", () => {
  const tz = "Africa/Cairo";
  const start = parseLocalDateTimeToUtc("2026-11-27", "23:00", tz).toISOString();
  const wokeNight = parseLocalDateTimeToUtc("2026-11-28", "02:00", tz).toISOString();
  const backToSleep = parseLocalDateTimeToUtc("2026-11-28", "02:30", tz).toISOString();
  const morningWake = parseLocalDateTimeToUtc("2026-11-28", "07:00", tz).toISOString();

  let sessions = startSleepSession([], {
    userId: "user-1",
    type: "main",
    timezone: tz,
    startedAt: start,
  }).sessions;
  const sid = sessions[0].id;

  // Interrupt + repeated click guard
  sessions = recordSleepInterruption(sessions, sid, wokeNight);
  sessions = recordSleepInterruption(sessions, sid, wokeNight);
  assert.equal(sessions[0].awakeIntervals.length, 1);
  assert.equal(isSleepSessionMidAwake(sessions[0]), true);

  sessions = resumeSleepAfterInterruption(sessions, sid, backToSleep);
  assert.equal(isSleepSessionMidAwake(sessions[0]), false);

  sessions = completeSleepSession(sessions, sid, morningWake, tz);
  const dur = calculateSleepDuration(sessions[0]);
  // 8 hours total span - 30 min awake = 7 hours 30 minutes
  assert.equal(dur.rawSpanMs, 8 * 3600 * 1000);
  assert.equal(dur.awakeMs, 30 * 60 * 1000);
  assert.equal(dur.hours, 7);
  assert.equal(dur.minutes, 30);
});

test("rejects wake time earlier than start time and supports historical editing & deletion", () => {
  const tz = "Africa/Cairo";
  const start = parseLocalDateTimeToUtc("2026-11-27", "22:00", tz).toISOString();
  const invalidWake = parseLocalDateTimeToUtc("2026-11-27", "21:00", tz).toISOString();
  const validWake = parseLocalDateTimeToUtc("2026-11-28", "06:00", tz).toISOString();

  let sessions = startSleepSession([], {
    userId: "user-1",
    type: "main",
    timezone: tz,
    startedAt: start,
  }).sessions;
  const sid = sessions[0].id;

  assert.throws(() => completeSleepSession(sessions, sid, invalidWake, tz));

  sessions = completeSleepSession(sessions, sid, validWake, tz);
  assert.equal(calculateSleepDuration(sessions[0]).hours, 8);

  const editedStart = parseLocalDateTimeToUtc("2026-11-27", "22:30", tz).toISOString();
  const editedEnd = parseLocalDateTimeToUtc("2026-11-28", "07:00", tz).toISOString();
  sessions = updateHistoricalSleepSession(sessions, sid, {
    startedAt: editedStart,
    endedAt: editedEnd,
    type: "main",
    timezone: tz,
  });
  assert.equal(calculateSleepDuration(sessions[0]).totalMinutes, 8 * 60 + 30);

  sessions = deleteSleepSession(sessions, sid);
  assert.equal(sessions.length, 0);
});

test("survives simulated browser closure & reopen via JSON serialization and closes open interruption on wake", () => {
  const tz = "Asia/Riyadh";
  const start = parseLocalDateTimeToUtc("2026-11-27", "23:00", tz).toISOString();
  const wokeNight = parseLocalDateTimeToUtc("2026-11-28", "04:00", tz).toISOString();
  const adjustedWake = parseLocalDateTimeToUtc("2026-11-28", "06:30", tz).toISOString();

  let persistedJson = "[]";
  const save = (list: SleepSession[]) => {
    persistedJson = JSON.stringify(list);
  };
  const reopenApp = (): SleepSession[] => JSON.parse(persistedJson);

  // 1. User starts sleep before closing browser
  const started = startSleepSession(reopenApp(), {
    userId: "guest",
    type: "main",
    timezone: tz,
    startedAt: start,
  });
  save(started.sessions);

  // 2. User reopens later, logs waking at 04:00, closes browser again
  const afterReopen1 = recordSleepInterruption(reopenApp(), started.session.id, wokeNight);
  save(afterReopen1);

  // 3. Reopens at 06:30 and confirms wake directly without resuming sleep
  const reopened2 = reopenApp();
  const active = getActiveSleepSession(reopened2);
  assert.ok(active);
  assert.equal(active.id, started.session.id);

  const completed = completeSleepSession(reopened2, active.id, adjustedWake, tz);
  save(completed);

  const finalList = reopenApp();
  assert.equal(getActiveSleepSession(finalList), null);
  const dur = calculateSleepDuration(finalList[0]);
  // 23:00 -> 04:00 asleep (5h), 04:00 -> 06:30 awake (2.5h) => 5h net sleep
  assert.equal(dur.hours, 5);
  assert.equal(dur.minutes, 0);
  assert.equal(dur.awakeMs, 150 * 60 * 1000);
});

test("enforces realistic wake date/time bounds (must be after start and <= 72h / 2-day span)", () => {
  const tz = "Africa/Cairo";
  const start = parseLocalDateTimeToUtc("2026-01-01", "14:00", tz).toISOString();

  // Allowed calendar range: 2026-01-01 through 2026-01-03 (1/1 -> 2/1 or 3/1)
  const range = getAllowedWakeDateRange(start, tz);
  assert.equal(range.minDate, "2026-01-01");
  assert.equal(range.maxDate, "2026-01-03");

  // Same day earlier (13:00 < 14:00) -> invalid
  const sameDayEarlier = parseLocalDateTimeToUtc("2026-01-01", "13:00", tz).toISOString();
  assert.ok(validateSleepWakeTimestamp(start, sameDayEarlier, { requireStrictlyAfter: true }));

  // Same day equal (14:00 == 14:00) -> invalid when strictly after
  assert.ok(validateSleepWakeTimestamp(start, start, { requireStrictlyAfter: true }));

  // Previous date (2025-12-31) -> invalid
  const prevDay = parseLocalDateTimeToUtc("2025-12-31", "15:00", tz).toISOString();
  assert.ok(validateSleepWakeTimestamp(start, prevDay, { requireStrictlyAfter: true }));

  // Months later (2026-10-30) -> invalid (> 72h)
  const monthsLater = parseLocalDateTimeToUtc("2026-10-30", "10:00", tz).toISOString();
  assert.ok(validateSleepWakeTimestamp(start, monthsLater, { requireStrictlyAfter: true }));

  // Next day (2026-01-02 07:00) or 2 days later (2026-01-03 10:00) -> valid
  const nextDayValid = parseLocalDateTimeToUtc("2026-01-02", "07:00", tz).toISOString();
  assert.equal(validateSleepWakeTimestamp(start, nextDayValid, { requireStrictlyAfter: true }), null);

  const twoDaysLaterValid = parseLocalDateTimeToUtc("2026-01-03", "10:00", tz).toISOString();
  assert.equal(validateSleepWakeTimestamp(start, twoDaysLaterValid, { requireStrictlyAfter: true }), null);
});
