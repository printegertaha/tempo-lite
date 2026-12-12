"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import { soundManager } from "@/lib/audio";
import { X } from "lucide-react";
import CompletionActionSplit from "@/components/ui/CompletionActionSplit";
import { PRAYER_NAMES_ARABIC } from "@/lib/validations/prayer";
import { localPrayerRepo, localOutboxRepo } from "@/lib/local-db";
import { syncEngine } from "@/lib/sync/sync-engine";
import { useTempo } from "@/components/context/TempoContext";
import {
  evaluateVisiblePrayersForTime,
  formatAdhanCountdown,
  getSecondsUntilPrayerAdhan,
  isPrayerMissed,
  PRAYER_ORDER,
} from "@/lib/prayers/prayer-schedule";
import PrayerActionModal from "@/components/prayer/PrayerActionModal";

function buildDefaultDayPrayers(dateStr) {
  return PRAYER_ORDER.map((key) => ({
    id: `${dateStr}_${key}`,
    prayerKey: key,
    nameArabic: PRAYER_NAMES_ARABIC[key],
    date: dateStr,
    isCompleted: false,
    completedAt: null,
    location: null,
    withSunnah: false,
    notes: null,
  }));
}

async function savePrayerRecordLocalFirst({ isGuest, userId, dateStr, record }) {
  const effectiveUserId = isGuest ? "guest" : userId;
  const localRec = {
    id:
      record.id && record.id !== `${dateStr}_${record.prayerKey}`
        ? record.id
        : `${effectiveUserId}_${dateStr}_${record.prayerKey}`,
    userId: effectiveUserId,
    date: dateStr,
    prayerKey: record.prayerKey,
    isCompleted: Boolean(record.isCompleted),
    completedAt: record.completedAt || null,
    location: record.location || null,
    withSunnah: Boolean(record.withSunnah),
    notes: record.notes || null,
    clientUpdatedAt: Date.now(),
  };
  await localPrayerRepo.save(localRec);

  if (!isGuest) {
    await localOutboxRepo.add({
      mutationId: crypto.randomUUID(),
      userId: effectiveUserId,
      entityType: "prayer_record",
      entityId: localRec.id,
      action: "update",
      payload: {
        date: dateStr,
        prayerKey: localRec.prayerKey,
        isCompleted: localRec.isCompleted,
        completedAt: localRec.completedAt,
        location: localRec.location,
        withSunnah: localRec.withSunnah,
        notes: localRec.notes,
      },
      clientTimestamp: Date.now(),
      version: 1,
      status: "pending",
      retryCount: 0,
    });
    syncEngine.scheduleSync(500);
  }

  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent("tempo_prayers_updated", {
        detail: { userId: effectiveUserId, dateStr },
      }),
    );
  }
}

export function HomePrayerCard({
  prayer,
  userId,
  dateStr,
  timezone,
  showDisableButton = false,
  onDisablePrayerTracking,
  isDraggable = false,
}) {
  const isGuest = !userId || userId === "guest";
  const { userPreferences } = useTempo();
  const effectiveTimezone = timezone || userPreferences?.timezone;
  const [modalState, setModalState] = useState(null); // { prayer, mode: "prayed" | "missed" }
  const [nowMs, setNowMs] = useState(0);

  const rawRec = prayer.record || null;
  const isDone = Boolean(rawRec?.isCompleted);
  const missed = isPrayerMissed(rawRec);

  const remainingAdhanSeconds =
    nowMs > 0 && !isDone && !missed
      ? getSecondsUntilPrayerAdhan({
          dateStr,
          scheduledTime: prayer.scheduledTime,
          timezone: effectiveTimezone,
          nowMs,
        })
      : 0;

  useEffect(() => {
    if (isDone || missed) return;
    queueMicrotask(() => {
      setNowMs(Date.now());
    });
    const initialRemaining = getSecondsUntilPrayerAdhan({
      dateStr,
      scheduledTime: prayer.scheduledTime,
      timezone: effectiveTimezone,
      nowMs: Date.now(),
    });
    if (initialRemaining <= 0) return;

    const timer = setInterval(() => {
      const current = Date.now();
      setNowMs(current);
      if (
        getSecondsUntilPrayerAdhan({
          dateStr,
          scheduledTime: prayer.scheduledTime,
          timezone: effectiveTimezone,
          nowMs: current,
        }) <= 0
      ) {
        clearInterval(timer);
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [dateStr, prayer.scheduledTime, effectiveTimezone, isDone, missed]);

  const openModal = useCallback(
    (mode) => {
      setModalState({
        prayer: {
          ...prayer,
          ...(rawRec || {}),
          prayerKey: prayer.prayerKey,
          nameArabic: prayer.nameArabic,
          scheduledTime: prayer.scheduledTime,
        },
        mode,
      });
    },
    [prayer, rawRec],
  );

  const handleSavePrayedDetails = useCallback(
    async ({ location, withSunnah, notes }) => {
      const updatedItem = {
        ...(rawRec || {}),
        prayerKey: prayer.prayerKey,
        nameArabic: prayer.nameArabic,
        isCompleted: true,
        completedAt: rawRec?.completedAt || new Date().toISOString(),
        location,
        withSunnah: Boolean(withSunnah),
        notes: notes || null,
      };
      soundManager.playTaskDone();
      await savePrayerRecordLocalFirst({
        isGuest,
        userId,
        dateStr,
        record: updatedItem,
      });
    },
    [rawRec, prayer, isGuest, userId, dateStr],
  );

  const handleSaveMissedPrayer = useCallback(
    async (reason) => {
      const updatedItem = {
        ...(rawRec || {}),
        prayerKey: prayer.prayerKey,
        nameArabic: prayer.nameArabic,
        isCompleted: false,
        completedAt: null,
        location: "missed",
        withSunnah: false,
        notes: reason,
      };
      soundManager.playClick();
      await savePrayerRecordLocalFirst({
        isGuest,
        userId,
        dateStr,
        record: updatedItem,
      });
    },
    [rawRec, prayer, isGuest, userId, dateStr],
  );

  const handleResetPendingPrayer = useCallback(async () => {
    const updatedItem = {
      ...(rawRec || {}),
      prayerKey: prayer.prayerKey,
      nameArabic: prayer.nameArabic,
      isCompleted: false,
      completedAt: null,
      location: null,
      withSunnah: false,
      notes: null,
    };
    soundManager.playClick();
    await savePrayerRecordLocalFirst({
      isGuest,
      userId,
      dateStr,
      record: updatedItem,
    });
  }, [rawRec, prayer, isGuest, userId, dateStr]);

  return (
    <>
      <div
        data-testid={`home-prayer-item-${prayer.prayerKey}`}
        className={`group relative rounded-2xl border transition-all duration-150 p-4 sm:p-5 flex items-center justify-between gap-3 ${
          isDraggable ? "cursor-grab active:cursor-grabbing" : ""
        } ${
          isDone
            ? "bg-emerald-950/25 border-emerald-500/35 text-emerald-200"
            : missed
              ? "bg-rose-950/20 border-rose-500/30 text-rose-200"
              : "bg-zinc-900/70 hover:bg-zinc-900 border-zinc-800 shadow-sm hover:border-zinc-750 text-zinc-100"
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <div className="shrink-0">
            <CompletionActionSplit
              variant="checkbox"
              dropdownAlign="start"
              isCompleted={isDone}
              isNotDone={missed}
              notDoneLabel="مصلتش"
              completeAriaLabel={`تسجيل أداء صلاة ${prayer.nameArabic}`}
              completeTestId={`prayer-done-btn-${prayer.prayerKey}`}
              onComplete={() => openModal("prayed")}
              onMarkNotDone={!isDone ? () => openModal("missed") : undefined}
              extraAction={{
                label: "تفاصيل الصلاة",
                onClick: () => openModal(missed ? "missed" : "prayed"),
              }}
            />
          </div>

          <div className="min-w-0 flex-1 space-y-0.5">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm font-bold text-zinc-100 leading-snug">
                صلاة {prayer.nameArabic}
              </span>
              <span className="font-mono text-xs text-zinc-400">
                {prayer.scheduledTime}
              </span>
              {!isDone && !missed && remainingAdhanSeconds > 0 && (
                <span
                  data-testid={`prayer-adhan-countdown-${prayer.prayerKey}`}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-[11px] text-emerald-300 font-semibold"
                  title="الوقت المتبقي للأذان"
                >
                  <span>متبقي للأذان</span>
                  <span dir="ltr" className="font-mono tabular-nums font-bold">
                    {formatAdhanCountdown(remainingAdhanSeconds)}
                  </span>
                </span>
              )}
            </div>

            {missed && (
              <p className="text-[11px] text-rose-300 truncate">
                ما اتصلتش{rawRec?.notes ? `: ${rawRec.notes}` : ""}
              </p>
            )}
          </div>
        </div>

        {onDisablePrayerTracking && showDisableButton && (
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onDisablePrayerTracking}
              data-testid="disable-prayer-tracker-btn"
              aria-label="إخفاء متابعة الصلوات"
              title="إخفاء متابعة الصلوات (يمكنك إعادة تفعيلها من الإعدادات)"
              className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-200 hover:bg-zinc-800/70 lg:opacity-0 lg:group-hover:opacity-100 lg:focus-visible:opacity-100 transition-all cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      <PrayerActionModal
        isOpen={Boolean(modalState)}
        prayer={modalState?.prayer || null}
        initialMode={modalState?.mode || "prayed"}
        onClose={() => setModalState(null)}
        onSavePrayed={handleSavePrayedDetails}
        onSaveMissed={handleSaveMissedPrayer}
        onResetPending={handleResetPendingPrayer}
      />
    </>
  );
}

export default function HomePrayerBar({
  userId,
  dateStr,
  timezone,
  initialPrayers = [],
  pendingOnly = false,
  prayerContext = null,
  onDisablePrayerTracking,
}) {
  const isGuest = !userId || userId === "guest";
  const { prayerSchedule, userPreferences } = useTempo();
  const effectiveTimezone = timezone || userPreferences?.timezone;

  const [prayers, setPrayers] = useState(() => {
    if (initialPrayers && initialPrayers.length === 5) {
      return initialPrayers;
    }
    return buildDefaultDayPrayers(dateStr);
  });

  const [nowTick, setNowTick] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNowTick(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    let active = true;
    const effectiveUserId = isGuest ? "guest" : userId;

    const loadPrayersFromIdb = () => {
      localPrayerRepo
        .getByDate(effectiveUserId, dateStr)
        .then((records) => {
          if (!active) return;
          if (!records || records.length === 0) {
            if (!initialPrayers || initialPrayers.length !== 5) {
              setPrayers(buildDefaultDayPrayers(dateStr));
            }
            return;
          }
          const recMap = new Map(records.map((r) => [r.prayerKey, r]));
          setPrayers(
            buildDefaultDayPrayers(dateStr).map((p) => {
              const r = recMap.get(p.prayerKey);
              if (!r) return p;
              return {
                ...p,
                id: r.id,
                isCompleted: Boolean(r.isCompleted),
                completedAt: r.completedAt || null,
                location: r.location || null,
                withSunnah: Boolean(r.withSunnah),
                notes: r.notes || null,
              };
            }),
          );
        })
        .catch(() => {});
    };

    loadPrayersFromIdb();
    const onSynced = (ev) => {
      const types = ev?.detail?.changedTypes || [];
      if (types.includes("prayer_record")) loadPrayersFromIdb();
    };
    const onPrayersUpdated = () => loadPrayersFromIdb();
    window.addEventListener("tempo_data_synced", onSynced);
    window.addEventListener("tempo_prayers_updated", onPrayersUpdated);
    return () => {
      active = false;
      window.removeEventListener("tempo_data_synced", onSynced);
      window.removeEventListener("tempo_prayers_updated", onPrayersUpdated);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isGuest, userId, dateStr]);

  const evaluated = useMemo(() => {
    if (prayerContext) return prayerContext;
    return evaluateVisiblePrayersForTime({
      dateStr,
      now: new Date(nowTick),
      timezone: effectiveTimezone,
      schedule: prayerSchedule,
      records: prayers,
    });
  }, [prayerContext, dateStr, nowTick, effectiveTimezone, prayerSchedule, prayers]);

  const displayedPrayers = pendingOnly
    ? evaluated.pendingPrayers
    : evaluated.eligiblePrayers;

  if (pendingOnly && displayedPrayers.length === 0) {
    return null;
  }

  return (
    <div data-testid="home-prayer-bar" className="space-y-2.5">
      {displayedPrayers.map((p, idx) => (
        <HomePrayerCard
          key={p.prayerKey}
          prayer={p}
          userId={userId}
          dateStr={dateStr}
          timezone={effectiveTimezone}
          showDisableButton={idx === 0}
          onDisablePrayerTracking={onDisablePrayerTracking}
        />
      ))}
    </div>
  );
}
