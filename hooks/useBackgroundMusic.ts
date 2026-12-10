"use client";

import { useCallback, useEffect, useRef, useSyncExternalStore } from "react";
import {
  backgroundMusicEngine,
  type BackgroundMusicMode,
  type BackgroundMusicPrefsPatch,
} from "@/lib/background-music";
import { useTempo } from "@/components/context/TempoContext";

type TempoPreferencesContext = {
  updatePreferences?: (
    patch: BackgroundMusicPrefsPatch,
    options?: { sync?: boolean },
  ) => Promise<unknown>;
} | null;

/**
 * React hook for controlling Tempo's streaming background music (`/jazz_music.mp3`).
 * Syncs instant local controls (mute, volume, mode) with userPreferences seamlessly
 * without spamming IndexedDB/cloud sync while dragging the volume slider.
 */
export function useBackgroundMusic() {
  const snapshot = useSyncExternalStore(
    backgroundMusicEngine.subscribe,
    backgroundMusicEngine.getSnapshot,
    backgroundMusicEngine.getServerSnapshot,
  );

  const tempo = useTempo() as TempoPreferencesContext;
  const updatePreferences = tempo?.updatePreferences;
  const updatePreferencesRef = useRef(updatePreferences);
  useEffect(() => {
    updatePreferencesRef.current = updatePreferences;
  }, [updatePreferences]);

  const persistTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (persistTimerRef.current) {
        clearTimeout(persistTimerRef.current);
      }
    };
  }, []);

  const schedulePersistPreferences = useCallback((delayMs: number = 0) => {
    if (persistTimerRef.current) {
      clearTimeout(persistTimerRef.current);
      persistTimerRef.current = null;
    }

    const flush = () => {
      const updater = updatePreferencesRef.current;
      if (!updater) return;
      const current = backgroundMusicEngine.getSnapshot();
      void updater({
        backgroundMusicEnabled: current.enabled,
        backgroundMusicMode: current.mode,
        backgroundMusicVolume: current.volume,
      }).catch(() => {});
    };

    if (delayMs <= 0) {
      flush();
    } else {
      persistTimerRef.current = setTimeout(() => {
        persistTimerRef.current = null;
        flush();
      }, delayMs);
    }
  }, []);

  const setEnabled = useCallback(
    (enabled: boolean) => {
      backgroundMusicEngine.setEnabled(enabled);
      schedulePersistPreferences(0);
    },
    [schedulePersistPreferences],
  );

  const toggleMute = useCallback(() => {
    backgroundMusicEngine.toggleMute();
    schedulePersistPreferences(0);
  }, [schedulePersistPreferences]);

  const setMode = useCallback(
    (mode: BackgroundMusicMode) => {
      backgroundMusicEngine.setMode(mode);
      schedulePersistPreferences(0);
    },
    [schedulePersistPreferences],
  );

  const setVolume = useCallback(
    (volume: number) => {
      backgroundMusicEngine.setVolume(volume);
      schedulePersistPreferences(500);
    },
    [schedulePersistPreferences],
  );

  const commitVolume = useCallback(() => {
    schedulePersistPreferences(0);
  }, [schedulePersistPreferences]);

  return {
    ...snapshot,
    volumePercent: Math.round(snapshot.volume * 100),
    isMuted: !snapshot.enabled || snapshot.volume <= 0,
    setEnabled,
    toggleMute,
    setMode,
    setVolume,
    commitVolume,
  };
}
