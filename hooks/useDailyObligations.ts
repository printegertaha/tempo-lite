"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import {
  localTrackerRepo,
  localEntryRepo,
  localPrayerRepo,
  type LocalPrayerRecord,
  type LocalTask,
} from "@/lib/local-db";
import {
  selectDailyObligations,
  type DailyObligationSummary,
} from "@/lib/daily-obligations";
import type { PrayerScheduleMap } from "@/lib/prayers/prayer-schedule";

export function useDailyObligations(params: {
  userId: string;
  todayStr: string;
  timezone?: string;
  tasks: LocalTask[];
  userPreferences?: {
    religion?: string | null;
    prayerTrackingEnabled?: boolean;
    weekStartDay?: number;
    countryCode?: string | null;
    governorate?: string | null;
    prayerCalc?: string | null;
    asrMethod?: string | null;
    customPrayerSchedule?: any;
  } | null;
  prayerSchedule?: PrayerScheduleMap;
  initialPrayers?: LocalPrayerRecord[];
}) {
  const {
    userId,
    todayStr,
    timezone,
    tasks,
    userPreferences,
    prayerSchedule,
    initialPrayers = [],
  } = params;

  const [trackers, setTrackers] = useState<any[]>([]);
  const [trackerEntries, setTrackerEntries] = useState<any[]>([]);
  const [prayersToday, setPrayersToday] =
    useState<LocalPrayerRecord[]>(initialPrayers);
  const [auxLoaded, setAuxLoaded] = useState(false);
  const [nowTick, setNowTick] = useState<number>(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => {
      setNowTick(Date.now());
    }, 30000);
    return () => clearInterval(timer);
  }, []);

  const loadAuxStores = useCallback(async () => {
    const owner = userId || "guest";
    try {
      const [localTrackers, localEntries, localPrayers] = await Promise.all([
        localTrackerRepo.getAllForUser(owner, false).catch(() => []),
        localEntryRepo.getAllForUser(owner).catch(() => []),
        localPrayerRepo.getByDate(owner, todayStr).catch(() => []),
      ]);
      setTrackers(Array.isArray(localTrackers) ? localTrackers : []);
      setTrackerEntries(Array.isArray(localEntries) ? localEntries : []);
      setPrayersToday(Array.isArray(localPrayers) ? localPrayers : []);
    } finally {
      setAuxLoaded(true);
    }
  }, [userId, todayStr]);

  useEffect(() => {
    void loadAuxStores();

    const refreshHandler = () => {
      void loadAuxStores();
    };
    window.addEventListener("tempo_data_synced", refreshHandler);
    window.addEventListener("tempo_tasks_updated", refreshHandler);
    window.addEventListener("tempo_prayers_updated", refreshHandler);
    window.addEventListener("tempo_entries_updated", refreshHandler);
    return () => {
      window.removeEventListener("tempo_data_synced", refreshHandler);
      window.removeEventListener("tempo_tasks_updated", refreshHandler);
      window.removeEventListener("tempo_prayers_updated", refreshHandler);
      window.removeEventListener("tempo_entries_updated", refreshHandler);
    };
  }, [loadAuxStores]);

  const obligations: DailyObligationSummary = useMemo(
    () =>
      selectDailyObligations({
        todayStr,
        timezone,
        weekStartDay:
          typeof userPreferences?.weekStartDay === "number"
            ? userPreferences.weekStartDay
            : 6,
        now: new Date(nowTick),
        prayerSchedule,
        tasks,
        trackers,
        trackerEntries,
        prayersToday,
        userPreferences,
      }),
    [
      todayStr,
      timezone,
      nowTick,
      prayerSchedule,
      tasks,
      trackers,
      trackerEntries,
      prayersToday,
      userPreferences,
    ],
  );

  return {
    obligations,
    auxLoaded,
    refreshObligations: loadAuxStores,
  };
}
