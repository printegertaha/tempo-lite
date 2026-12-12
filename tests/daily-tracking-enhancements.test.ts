import assert from "node:assert/strict";
import test from "node:test";
import {
  calculatePrayerScheduleForDate,
  evaluateVisiblePrayersForTime,
  formatAdhanCountdown,
  getSecondsUntilPrayerAdhan,
  parseHHMMToMinutes,
  resolvePrayerScheduleForDate,
  isPrayerMissed,
} from "@/lib/prayers/prayer-schedule";
import {
  buildMultiDayTaskPayloads,
  getVisibleTaskTags,
  groupTasksBySeries,
  parseTaskSeriesMeta,
  resolveConsecutiveDates,
  resolveWeekdayDates,
} from "@/lib/tasks/multi-day";
import {
  evaluateTrackerProgressForDate,
  selectDailyObligations,
} from "@/lib/daily-obligations";
import {
  calculateTrackerMetrics,
  calculateTrackerStreak,
} from "@/lib/analytics";

test("time-aware Home prayer visibility hides future prayers and keeps entered prayers until decided", () => {
  const schedule = calculatePrayerScheduleForDate({
    dateStr: "2026-12-12",
    countryCode: "EG",
    governorate: "القاهرة",
    timezone: "Africa/Cairo",
  });
  const fajrMin = parseHHMMToMinutes(schedule.fajr.scheduledTime)!;
  const dhuhrMin = parseHHMMToMinutes(schedule.dhuhr.scheduledTime)!;

  // 1. At 01:00 AM (before Fajr - 15 min) -> 0 eligible & 0 pending prayers!
  const at1am = evaluateVisiblePrayersForTime({
    dateStr: "2026-12-12",
    nowMinutesOverride: 60,
    timezone: "Africa/Cairo",
    schedule,
    records: [],
  });
  assert.equal(at1am.eligiblePrayers.length, 0);
  assert.equal(at1am.pendingPrayers.length, 0);
  assert.equal(at1am.nextUpcomingPrayer?.prayerKey, "fajr");

  // 2. At Fajr - 15 min -> Fajr appears as approaching, others remain hidden
  const beforeFajr = evaluateVisiblePrayersForTime({
    dateStr: "2026-12-12",
    nowMinutesOverride: fajrMin - 15,
    timezone: "Africa/Cairo",
    schedule,
    records: [],
  });
  assert.equal(beforeFajr.eligibleCount, 1);
  assert.equal(beforeFajr.pendingPrayers.length, 1);
  assert.equal(beforeFajr.pendingPrayers[0].prayerKey, "fajr");
  assert.equal(beforeFajr.pendingPrayers[0].isApproaching, true);
  assert.equal(beforeFajr.pendingPrayers[0].hasEntered, false);

  // 3. After Dhuhr enters (e.g. 30 min after Dhuhr), undecided Fajr & Dhuhr are BOTH pending
  const afterDhuhr = evaluateVisiblePrayersForTime({
    dateStr: "2026-12-12",
    nowMinutesOverride: dhuhrMin + 30,
    timezone: "Africa/Cairo",
    schedule,
    records: [],
  });
  assert.deepEqual(
    afterDhuhr.pendingPrayers.map((p) => p.prayerKey),
    ["fajr", "dhuhr"],
  );

  // 4. Marking Fajr as missed ("مصلتش" + reason) removes it from pending without incrementing completedCount
  const missedFajrRec = {
    prayerKey: "fajr",
    isCompleted: false,
    location: "missed",
    notes: "نوم",
  };
  assert.equal(isPrayerMissed(missedFajrRec), true);

  const afterMissedFajr = evaluateVisiblePrayersForTime({
    dateStr: "2026-12-12",
    nowMinutesOverride: dhuhrMin + 30,
    timezone: "Africa/Cairo",
    schedule,
    records: [missedFajrRec],
  });
  assert.equal(afterMissedFajr.missedCount, 1);
  assert.equal(afterMissedFajr.completedCount, 0);
  assert.deepEqual(
    afterMissedFajr.pendingPrayers.map((p) => p.prayerKey),
    ["dhuhr"],
  );

  // 5. At 23:30 with all 5 undecided -> all 5 appear in pendingPrayers
  const lateNight = evaluateVisiblePrayersForTime({
    dateStr: "2026-12-12",
    nowMinutesOverride: 23 * 60 + 30,
    timezone: "Africa/Cairo",
    schedule,
    records: [],
  });
  assert.equal(lateNight.pendingPrayers.length, 5);
});

test("offline solar prayer schedule produces monotonic times and scopes shared governorates by country", () => {
  const cairo = calculatePrayerScheduleForDate({
    dateStr: "2026-12-12",
    countryCode: "EG",
    governorate: "القاهرة",
    timezone: "Africa/Cairo",
  });
  const riyadh = calculatePrayerScheduleForDate({
    dateStr: "2026-12-12",
    countryCode: "SA",
    governorate: "الرياض",
    timezone: "Asia/Riyadh",
    prayerCalc: "أم القرى",
  });

  for (const sched of [cairo, riyadh]) {
    const mins = [
      parseHHMMToMinutes(sched.fajr.scheduledTime)!,
      parseHHMMToMinutes(sched.dhuhr.scheduledTime)!,
      parseHHMMToMinutes(sched.asr.scheduledTime)!,
      parseHHMMToMinutes(sched.maghrib.scheduledTime)!,
      parseHHMMToMinutes(sched.isha.scheduledTime)!,
    ];
    for (let i = 1; i < mins.length; i++) {
      assert.ok(mins[i] > mins[i - 1], `Expected monotonic times in ${JSON.stringify(sched)}`);
    }
  }

  // Country-scoped "الشرقية" (Egypt Sharqia vs Saudi Eastern Province)
  const egSharqiya = calculatePrayerScheduleForDate({
    dateStr: "2026-12-12",
    countryCode: "EG",
    governorate: "الشرقية",
    timezone: "Africa/Cairo",
  });
  const saSharqiya = calculatePrayerScheduleForDate({
    dateStr: "2026-12-12",
    countryCode: "SA",
    governorate: "الشرقية",
    timezone: "Asia/Riyadh",
  });
  assert.notEqual(
    egSharqiya.maghrib.scheduledTime,
    saSharqiya.maghrib.scheduledTime,
  );
  // Saudi Sharqiya (Dammam, UTC+3, ~50E) has different Fajr/Dhuhr than Cairo Sharqia (UTC+2, ~31.5E)
  assert.notEqual(
    egSharqiya.fajr.scheduledTime,
    saSharqiya.fajr.scheduledTime,
  );

  // Custom override takes precedence cleanly
  const customResolved = resolvePrayerScheduleForDate({
    dateStr: "2026-12-12",
    timezone: "Africa/Cairo",
    userPreferences: {
      countryCode: "EG",
      governorate: "القاهرة",
      customPrayerSchedule: {
        fajr: { name: "الفجر", scheduledTime: "05:00" },
        dhuhr: { name: "الظهر", scheduledTime: "12:00" },
        asr: { name: "العصر", scheduledTime: "14:45" },
        maghrib: { name: "المغرب", scheduledTime: "17:00" },
        isha: { name: "العشاء", scheduledTime: "18:20" },
      },
    },
  });
  assert.equal(customResolved.isCustom, true);
  assert.equal(customResolved.schedule.fajr.scheduledTime, "05:00");
  assert.equal(customResolved.schedule.maghrib.scheduledTime, "17:00");

  // Wall-clock Adhan countdown is deterministic across reloads
  // 2026-12-12 05:09:00 Africa/Cairo (UTC+2) == 2026-12-12T03:09:00.000Z
  const nowBeforeAdhanMs = Date.parse("2026-12-12T03:04:45.000Z"); // 4m 15s remaining
  const secsLeft = getSecondsUntilPrayerAdhan({
    dateStr: "2026-12-12",
    scheduledTime: "05:09",
    timezone: "Africa/Cairo",
    nowMs: nowBeforeAdhanMs,
  });
  assert.equal(secsLeft, 255);
  assert.equal(formatAdhanCountdown(secsLeft), "04:15");

  // Reloading 30 seconds later produces exact 03:45 without resetting
  const secsAfterReload = getSecondsUntilPrayerAdhan({
    dateStr: "2026-12-12",
    scheduledTime: "05:09",
    timezone: "Africa/Cairo",
    nowMs: nowBeforeAdhanMs + 30_000,
  });
  assert.equal(secsAfterReload, 225);
  assert.equal(formatAdhanCountdown(secsAfterReload), "03:45");

  // Once Adhan time arrives or passes, countdown clamps to 0
  assert.equal(
    getSecondsUntilPrayerAdhan({
      dateStr: "2026-12-12",
      scheduledTime: "05:09",
      timezone: "Africa/Cairo",
      nowMs: Date.parse("2026-12-12T03:09:05.000Z"),
    }),
    0,
  );
});

test("multi-day continuing tasks resolve Sat/Sun/Mon and consecutive dates with linked series tags", () => {
  // 2026-12-12 is a Saturday
  const weekdayDates = resolveWeekdayDates({
    startDate: "2026-12-12",
    weekdays: [6, 0, 1], // السبت، الأحد، الإثنين
    weeksCount: 1,
  });
  assert.deepEqual(weekdayDates, ["2026-12-12", "2026-12-13", "2026-12-14"]);

  const consecutiveDates = resolveConsecutiveDates("2026-12-12", 4);
  assert.deepEqual(consecutiveDates, [
    "2026-12-12",
    "2026-12-13",
    "2026-12-14",
    "2026-12-15",
  ]);

  const payloads = buildMultiDayTaskPayloads(
    {
      title: "مذاكرة مشروع التخرج",
      durationMinutes: 240,
      tags: ["دراسة", "مهم"],
      priority: "HIGH",
    },
    weekdayDates,
  );
  assert.equal(payloads.length, 3);

  const metas = payloads.map((p) => parseTaskSeriesMeta(p));
  assert.ok(metas.every((m) => m !== null));
  assert.equal(metas[0]!.seriesId, metas[1]!.seriesId);
  assert.equal(metas[1]!.seriesId, metas[2]!.seriesId);
  assert.deepEqual(
    metas.map((m) => `${m!.dayIndex}/${m!.totalDays}`),
    ["1/3", "2/3", "3/3"],
  );
  assert.ok(payloads.every((p) => p.durationMinutes === 240));
  assert.deepEqual(getVisibleTaskTags(payloads[0].tags), ["دراسة", "مهم"]);

  // Grouping collapses all occurrences of a multi-day series into 1 card in "all"/"upcoming"
  const standalone = {
    id: "single-1",
    title: "مهمة عادية",
    dueDate: "2026-12-12",
    status: "TODO",
    tags: ["عام"],
  };
  const groupedAll = groupTasksBySeries([...payloads, standalone], {
    allTasks: [...payloads, standalone],
    todayStr: "2026-12-13",
    groupSeries: true,
  });
  assert.equal(groupedAll.length, 2);
  assert.equal(groupedAll[0].task.dueDate, "2026-12-13");
  assert.equal(groupedAll[0].seriesTasks.length, 3);
  assert.equal(groupedAll[0].allSeriesTasks.length, 3);
  assert.equal(groupedAll[1].task.id, "single-1");
  assert.equal(groupedAll[1].seriesId, null);

  // Whitespace-padded internal series tags are still hidden and parsed cleanly
  assert.deepEqual(getVisibleTaskTags([" __series:abcd1234:2/4 ", "شغل"]), ["شغل"]);
  assert.equal(parseTaskSeriesMeta([" __series:abcd1234:2/4 "])?.dayIndex, 2);
});

test("habit not_done records do not inflate completions or streaks, and done-with-notes preserves notes", () => {
  const tracker = {
    id: "trk-read",
    name: "قراءة",
    metricType: "BOOLEAN",
    scheduleConfig: { type: "daily", days: [0, 1, 2, 3, 4, 5, 6] },
    createdAt: "2026-12-01T00:00:00.000Z",
    isArchived: false,
  };

  const notDoneEntry = {
    id: "ent-1",
    trackerId: "trk-read",
    localDate: "2026-12-12",
    occurredAt: "2026-12-12T20:00:00.000Z",
    valueBoolean: false,
    entryPayload: { outcome: "not_done", notDoneReason: "ضغط شغل" },
    notes: "ضغط شغل",
  };

  const notDoneProgress = evaluateTrackerProgressForDate(tracker, [notDoneEntry]);
  assert.equal(notDoneProgress.isNotDone, true);
  assert.equal(notDoneProgress.isCompleted, false);
  assert.equal(notDoneProgress.notDoneReason, "ضغط شغل");

  const doneWithNotesEntry = {
    id: "ent-2",
    trackerId: "trk-read",
    localDate: "2026-12-11",
    occurredAt: "2026-12-11T21:00:00.000Z",
    valueBoolean: true,
    entryPayload: { outcome: "done" },
    notes: "خلصت فصل كامل",
  };

  const doneProgress = evaluateTrackerProgressForDate(tracker, [
    doneWithNotesEntry,
  ]);
  assert.equal(doneProgress.isNotDone, false);
  assert.equal(doneProgress.isCompleted, true);
  assert.equal(doneProgress.latestNotes, "خلصت فصل كامل");

  const streakNotDoneOnly = calculateTrackerStreak(
    tracker,
    [notDoneEntry],
    "2026-12-12",
  );
  assert.equal(streakNotDoneOnly.currentStreak, 0);
  assert.equal(streakNotDoneOnly.bestStreak, 0);
  assert.equal(streakNotDoneOnly.lastCompletedDate, null);

  const streak = calculateTrackerStreak(
    tracker,
    [doneWithNotesEntry, notDoneEntry],
    "2026-12-12",
  );
  // Today (2026-12-12) is not_done on a scheduled day -> currentStreak is 0 (not inflated!), last completed stays 2026-12-11
  assert.equal(streak.currentStreak, 0);
  assert.equal(streak.lastCompletedDate, "2026-12-11");

  const metrics = calculateTrackerMetrics(tracker, [
    doneWithNotesEntry,
    notDoneEntry,
  ]);
  assert.equal((metrics as any).completedCount, 1);

  const metricsNotDoneOnly = calculateTrackerMetrics(tracker, [notDoneEntry]);
  assert.equal((metricsNotDoneOnly as any).completedCount, 0);
});

test("selectDailyObligations excludes CANCELLED tasks, not_done habits, and future prayers at 01:00 AM", () => {
  const cairoSchedule = calculatePrayerScheduleForDate({
    dateStr: "2026-12-12",
    countryCode: "EG",
    governorate: "القاهرة",
    timezone: "Africa/Cairo",
  });

  // 2026-12-11T23:00:00Z = 2026-12-12 01:00:00 in Africa/Cairo (UTC+2)
  const oneAmCairo = new Date("2026-12-11T23:00:00.000Z");

  const summary = selectDailyObligations({
    todayStr: "2026-12-12",
    timezone: "Africa/Cairo",
    now: oneAmCairo,
    prayerSchedule: cairoSchedule,
    tasks: [
      {
        id: "t-open",
        userId: "u1",
        title: "مهمة مفتوحة",
        status: "TODO",
        dueDate: "2026-12-12",
        isArchived: false,
      } as any,
      {
        id: "t-not-done",
        userId: "u1",
        title: "مهمة ما اتعملتش",
        status: "CANCELLED",
        dueDate: "2026-12-12",
        isArchived: false,
      } as any,
      {
        id: "t-overdue-cancelled",
        userId: "u1",
        title: "مهمة سابقة ما اتعملتش",
        status: "CANCELLED",
        dueDate: "2026-12-10",
        isArchived: false,
      } as any,
    ],
    trackers: [
      {
        id: "h-not-done",
        name: "جري",
        metricType: "BOOLEAN",
        scheduleConfig: { type: "daily", days: [0, 1, 2, 3, 4, 5, 6] },
        isArchived: false,
        isPaused: false,
      },
      {
        id: "h-pending",
        name: "ورد القرآن",
        metricType: "BOOLEAN",
        scheduleConfig: { type: "daily", days: [0, 1, 2, 3, 4, 5, 6] },
        isArchived: false,
        isPaused: false,
      },
    ],
    trackerEntries: [
      {
        id: "e-not-done",
        trackerId: "h-not-done",
        localDate: "2026-12-12",
        valueBoolean: false,
        entryPayload: { outcome: "not_done", notDoneReason: "إرهاق" },
      },
    ],
    prayersToday: [],
    userPreferences: {
      religion: "muslim",
      prayerTrackingEnabled: true,
      countryCode: "EG",
      governorate: "القاهرة",
    },
  });

  assert.deepEqual(
    summary.todayTasks.map((t) => t.id),
    ["t-open"],
  );
  assert.equal(summary.overdueTasks.length, 0);
  assert.deepEqual(
    summary.pendingHabits.map((h) => h.tracker.id),
    ["h-pending"],
  );
  assert.equal(summary.pendingPrayers.length, 0);
});
