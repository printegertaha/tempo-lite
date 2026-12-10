"use client";

import { useEffect } from "react";
import { activeTimerEngine } from "@/lib/timer/active-timer";
import {
  backgroundMusicEngine,
  type BackgroundMusicPrefsPatch,
} from "@/lib/background-music";
import { useTempo } from "@/components/context/TempoContext";

/**
 * Headless global orchestrator mounted once in RootLayout inside TempoProvider.
 * Keeps the streaming Jazz background music engine synchronized with:
 * 1. The active task timer running state (across all routes, modes, and bubbles)
 * 2. Synced user preferences from IndexedDB / Settings
 */
export default function BackgroundMusicManager() {
  const tempo = useTempo() as {
    userPreferences?: BackgroundMusicPrefsPatch | null;
  } | null;
  const userPreferences = tempo?.userPreferences ?? null;

  useEffect(() => {
    const applyTimerSnapshot = (snap: ReturnType<typeof activeTimerEngine.getSnapshot>) => {
      const running = Boolean(
        snap?.session &&
          snap.session.status === "running" &&
          snap.session.isRunning,
      );
      backgroundMusicEngine.setTaskRunning(running);
    };

    applyTimerSnapshot(activeTimerEngine.getSnapshot());
    const unsub = activeTimerEngine.subscribe(applyTimerSnapshot);
    return () => {
      unsub();
    };
  }, []);

  const bgEnabled = userPreferences?.backgroundMusicEnabled;
  const bgMode = userPreferences?.backgroundMusicMode;
  const bgVolume = userPreferences?.backgroundMusicVolume;

  useEffect(() => {
    if (!userPreferences) return;
    backgroundMusicEngine.syncFromPreferences({
      backgroundMusicEnabled: bgEnabled,
      backgroundMusicMode: bgMode,
      backgroundMusicVolume: bgVolume,
    });
  }, [userPreferences, bgEnabled, bgMode, bgVolume]);

  return null;
}
