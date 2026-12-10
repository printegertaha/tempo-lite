/**
 * Tempo — Streaming Looping Background Music Engine
 *
 * Streams `/jazz_music.mp3` via HTML5 <audio> (preload="none", HTTP Range streaming)
 * so large audio files never load fully into RAM or block initial page load.
 *
 * Supports:
 * - Infinite seamless looping (`audio.loop = true` + ended safeguard)
 * - Two playback modes:
 *   - "task": plays automatically only while an active task timer is running
 *   - "always": plays continuously whenever the site is open
 * - Instant mute/unmute + smooth volume control (0..1) with gentle fade-in/out
 * - Automatic browser autoplay-policy recovery on first user gesture
 * - Persistent localStorage + cross-tab synchronization
 */

export type BackgroundMusicMode = "task" | "always";

export interface BackgroundMusicSnapshot {
  enabled: boolean;
  mode: BackgroundMusicMode;
  volume: number;
  isPlaying: boolean;
  isTaskRunning: boolean;
  blockedByAutoplay: boolean;
}

export interface BackgroundMusicPrefsPatch {
  backgroundMusicEnabled?: boolean;
  backgroundMusicMode?: BackgroundMusicMode;
  backgroundMusicVolume?: number;
}

const MUSIC_SRC = "/jazz_music.mp3";
const STORAGE_KEY_ENABLED = "tempo_bg_music_enabled";
const STORAGE_KEY_MODE = "tempo_bg_music_mode";
const STORAGE_KEY_VOLUME = "tempo_bg_music_volume";
const STORAGE_KEY_LAST_VOL = "tempo_bg_music_last_volume";

export const DEFAULT_BG_MUSIC_ENABLED = true;
export const DEFAULT_BG_MUSIC_MODE: BackgroundMusicMode = "task";
export const DEFAULT_BG_MUSIC_VOLUME = 0.35;

const SERVER_SNAPSHOT: BackgroundMusicSnapshot = Object.freeze({
  enabled: DEFAULT_BG_MUSIC_ENABLED,
  mode: DEFAULT_BG_MUSIC_MODE,
  volume: DEFAULT_BG_MUSIC_VOLUME,
  isPlaying: false,
  isTaskRunning: false,
  blockedByAutoplay: false,
});

function clampVolume(value: unknown, fallback = DEFAULT_BG_MUSIC_VOLUME): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(0, Math.min(1, Math.round(num * 100) / 100));
}

export function normalizeBackgroundMusicMode(
  value: unknown,
  fallback: BackgroundMusicMode = DEFAULT_BG_MUSIC_MODE,
): BackgroundMusicMode {
  return value === "always" || value === "task" ? value : fallback;
}

export function readStoredBackgroundMusicPrefs(): {
  backgroundMusicEnabled: boolean;
  backgroundMusicMode: BackgroundMusicMode;
  backgroundMusicVolume: number;
} {
  if (typeof window === "undefined") {
    return {
      backgroundMusicEnabled: DEFAULT_BG_MUSIC_ENABLED,
      backgroundMusicMode: DEFAULT_BG_MUSIC_MODE,
      backgroundMusicVolume: DEFAULT_BG_MUSIC_VOLUME,
    };
  }
  try {
    const rawEnabled = localStorage.getItem(STORAGE_KEY_ENABLED);
    const rawMode = localStorage.getItem(STORAGE_KEY_MODE);
    const rawVol = localStorage.getItem(STORAGE_KEY_VOLUME);
    return {
      backgroundMusicEnabled:
        rawEnabled !== null ? rawEnabled === "true" : DEFAULT_BG_MUSIC_ENABLED,
      backgroundMusicMode: normalizeBackgroundMusicMode(rawMode),
      backgroundMusicVolume:
        rawVol !== null
          ? clampVolume(parseFloat(rawVol), DEFAULT_BG_MUSIC_VOLUME)
          : DEFAULT_BG_MUSIC_VOLUME,
    };
  } catch {
    return {
      backgroundMusicEnabled: DEFAULT_BG_MUSIC_ENABLED,
      backgroundMusicMode: DEFAULT_BG_MUSIC_MODE,
      backgroundMusicVolume: DEFAULT_BG_MUSIC_VOLUME,
    };
  }
}

type Listener = () => void;

class BackgroundMusicEngine {
  private audio: HTMLAudioElement | null = null;
  private enabled: boolean = DEFAULT_BG_MUSIC_ENABLED;
  private mode: BackgroundMusicMode = DEFAULT_BG_MUSIC_MODE;
  private volume: number = DEFAULT_BG_MUSIC_VOLUME;
  private lastNonZeroVolume: number = DEFAULT_BG_MUSIC_VOLUME;
  private isPlaying: boolean = false;
  private isTaskRunning: boolean = false;
  private blockedByAutoplay: boolean = false;

  private initializedClient: boolean = false;
  private listeners = new Set<Listener>();
  private snapshot: BackgroundMusicSnapshot = SERVER_SNAPSHOT;
  private fadeRafId: number | null = null;
  private fadeEpoch: number = 0;
  private gestureListenerAttached: boolean = false;

  private ensureClientInit() {
    if (this.initializedClient || typeof window === "undefined") return;
    this.initializedClient = true;

    const stored = readStoredBackgroundMusicPrefs();
    this.enabled = stored.backgroundMusicEnabled;
    this.mode = stored.backgroundMusicMode;
    this.volume = stored.backgroundMusicVolume;

    try {
      const rawLast = localStorage.getItem(STORAGE_KEY_LAST_VOL);
      if (rawLast !== null) {
        const parsedLast = clampVolume(parseFloat(rawLast), DEFAULT_BG_MUSIC_VOLUME);
        this.lastNonZeroVolume = parsedLast > 0.02 ? parsedLast : DEFAULT_BG_MUSIC_VOLUME;
      } else if (this.volume > 0.02) {
        this.lastNonZeroVolume = this.volume;
      }
    } catch {
      // ignore storage errors
    }

    this.rebuildSnapshot();

    window.addEventListener("storage", (ev) => {
      if (
        ev.key !== STORAGE_KEY_ENABLED &&
        ev.key !== STORAGE_KEY_MODE &&
        ev.key !== STORAGE_KEY_VOLUME
      ) {
        return;
      }
      const next = readStoredBackgroundMusicPrefs();
      const changed =
        next.backgroundMusicEnabled !== this.enabled ||
        next.backgroundMusicMode !== this.mode ||
        Math.abs(next.backgroundMusicVolume - this.volume) >= 0.005;
      if (!changed) return;

      this.enabled = next.backgroundMusicEnabled;
      this.mode = next.backgroundMusicMode;
      this.volume = next.backgroundMusicVolume;
      if (this.volume > 0.02) {
        this.lastNonZeroVolume = this.volume;
      }
      if (this.audio && !this.audio.paused) {
        this.cancelFade();
        this.audio.volume = this.volume;
      }
      this.emit();
      this.reconcilePlayback();
    });
  }

  private ensureAudio(): HTMLAudioElement | null {
    if (typeof window === "undefined") return null;
    if (!this.audio) {
      const audio = new Audio();
      audio.src = MUSIC_SRC;
      audio.loop = true;
      audio.preload = "none";
      audio.volume = this.volume;

      audio.addEventListener("play", () => {
        if (!this.isPlaying || this.blockedByAutoplay) {
          this.isPlaying = true;
          this.blockedByAutoplay = false;
          this.detachGestureUnlock();
          this.emit();
        }
      });

      audio.addEventListener("playing", () => {
        if (!this.isPlaying || this.blockedByAutoplay) {
          this.isPlaying = true;
          this.blockedByAutoplay = false;
          this.detachGestureUnlock();
          this.emit();
        }
      });

      audio.addEventListener("pause", () => {
        if (this.isPlaying) {
          this.isPlaying = false;
          this.emit();
        }
      });

      audio.addEventListener("ended", () => {
        if (this.shouldPlay()) {
          audio.currentTime = 0;
          void audio.play().catch(() => {});
        }
      });

      this.audio = audio;
    }
    return this.audio;
  }

  private shouldPlay(): boolean {
    if (!this.enabled || this.volume <= 0) return false;
    if (this.mode === "always") return true;
    return this.isTaskRunning;
  }

  private persistToStorage() {
    if (typeof window === "undefined") return;
    try {
      localStorage.setItem(STORAGE_KEY_ENABLED, String(this.enabled));
      localStorage.setItem(STORAGE_KEY_MODE, this.mode);
      localStorage.setItem(STORAGE_KEY_VOLUME, String(this.volume));
      localStorage.setItem(STORAGE_KEY_LAST_VOL, String(this.lastNonZeroVolume));
    } catch {
      // ignore storage errors
    }
  }

  private rebuildSnapshot() {
    this.snapshot = {
      enabled: this.enabled,
      mode: this.mode,
      volume: this.volume,
      isPlaying: this.isPlaying,
      isTaskRunning: this.isTaskRunning,
      blockedByAutoplay: this.blockedByAutoplay,
    };
  }

  private emit() {
    this.rebuildSnapshot();
    this.listeners.forEach((listener) => listener());
  }

  private cancelFade() {
    this.fadeEpoch += 1;
    if (this.fadeRafId !== null && typeof window !== "undefined") {
      cancelAnimationFrame(this.fadeRafId);
      this.fadeRafId = null;
    }
  }

  private fadeVolumeTo(
    audio: HTMLAudioElement,
    targetVol: number,
    durationMs: number,
    onDone?: () => void,
  ) {
    this.cancelFade();
    const epoch = this.fadeEpoch;
    const startVol = audio.volume;
    const clampedTarget = clampVolume(targetVol, 0);

    if (
      typeof window === "undefined" ||
      durationMs <= 0 ||
      Math.abs(startVol - clampedTarget) < 0.005
    ) {
      audio.volume = clampedTarget;
      onDone?.();
      return;
    }

    const startTime = performance.now();
    const step = (now: number) => {
      if (epoch !== this.fadeEpoch) return;
      const progress = Math.min(1, (now - startTime) / durationMs);
      audio.volume = Math.max(
        0,
        Math.min(1, startVol + (clampedTarget - startVol) * progress),
      );
      if (progress < 1) {
        this.fadeRafId = requestAnimationFrame(step);
      } else {
        this.fadeRafId = null;
        onDone?.();
      }
    };
    this.fadeRafId = requestAnimationFrame(step);
  }

  private handleAutoplayUnlock = () => {
    this.detachGestureUnlock();
    if (this.shouldPlay()) {
      this.reconcilePlayback();
    }
  };

  private attachGestureUnlock() {
    if (this.gestureListenerAttached || typeof window === "undefined") return;
    this.gestureListenerAttached = true;
    window.addEventListener("pointerdown", this.handleAutoplayUnlock, {
      capture: true,
      passive: true,
    });
    window.addEventListener("keydown", this.handleAutoplayUnlock, {
      capture: true,
      passive: true,
    });
    window.addEventListener("touchstart", this.handleAutoplayUnlock, {
      capture: true,
      passive: true,
    });
  }

  private detachGestureUnlock() {
    if (!this.gestureListenerAttached || typeof window === "undefined") return;
    this.gestureListenerAttached = false;
    window.removeEventListener("pointerdown", this.handleAutoplayUnlock, true);
    window.removeEventListener("keydown", this.handleAutoplayUnlock, true);
    window.removeEventListener("touchstart", this.handleAutoplayUnlock, true);
  }

  public reconcilePlayback() {
    this.ensureClientInit();
    if (typeof window === "undefined") return;

    if (this.shouldPlay()) {
      const audio = this.ensureAudio();
      if (!audio) return;
      audio.loop = true;

      if (audio.paused) {
        this.cancelFade();
        audio.volume = 0;
        const playPromise = audio.play();
        if (playPromise && typeof playPromise.then === "function") {
          playPromise
            .then(() => {
              if (!this.shouldPlay()) {
                audio.pause();
                audio.volume = this.volume;
                return;
              }
              this.blockedByAutoplay = false;
              this.isPlaying = true;
              this.detachGestureUnlock();
              this.emit();
              this.fadeVolumeTo(audio, this.volume, 260);
            })
            .catch((err: any) => {
              if (err?.name === "AbortError") return;
              // Browser autoplay policy blocked playback until a user gesture occurs
              audio.volume = this.volume;
              this.isPlaying = false;
              this.blockedByAutoplay = true;
              this.attachGestureUnlock();
              this.emit();
            });
        } else {
          this.fadeVolumeTo(audio, this.volume, 260);
        }
      } else {
        this.fadeVolumeTo(audio, this.volume, 160);
      }
    } else {
      this.detachGestureUnlock();
      if (this.blockedByAutoplay) {
        this.blockedByAutoplay = false;
        this.emit();
      }
      const audio = this.audio;
      if (audio && !audio.paused) {
        const epochBefore = this.fadeEpoch + 1;
        this.fadeVolumeTo(audio, 0, 180, () => {
          if (this.fadeEpoch !== epochBefore || this.shouldPlay()) return;
          audio.pause();
          audio.volume = this.volume;
          if (this.isPlaying) {
            this.isPlaying = false;
            this.emit();
          }
        });
      }
    }
  }

  public setTaskRunning(running: boolean) {
    this.ensureClientInit();
    const next = Boolean(running);
    if (this.isTaskRunning === next) {
      // Still reconcile in case audio needs to start (e.g. initial mount in "always" mode)
      this.reconcilePlayback();
      return;
    }
    this.isTaskRunning = next;
    this.emit();
    this.reconcilePlayback();
  }

  public setEnabled(enabled: boolean) {
    this.ensureClientInit();
    const next = Boolean(enabled);
    if (next && this.volume <= 0) {
      this.volume =
        this.lastNonZeroVolume > 0.02
          ? this.lastNonZeroVolume
          : DEFAULT_BG_MUSIC_VOLUME;
    }
    this.enabled = next;
    this.persistToStorage();
    this.emit();
    this.reconcilePlayback();
  }

  public toggleMute() {
    this.ensureClientInit();
    // If music is enabled and should be playing but was blocked by browser autoplay,
    // treat this user click as resuming playback instead of muting it.
    if (this.enabled && this.volume > 0 && this.blockedByAutoplay) {
      this.reconcilePlayback();
      return;
    }
    if (!this.enabled || this.volume <= 0) {
      this.setEnabled(true);
    } else {
      this.setEnabled(false);
    }
  }

  public setMode(mode: BackgroundMusicMode) {
    this.ensureClientInit();
    const normalized = normalizeBackgroundMusicMode(mode);
    if (this.mode === normalized) {
      this.reconcilePlayback();
      return;
    }
    this.mode = normalized;
    this.persistToStorage();
    this.emit();
    this.reconcilePlayback();
  }

  public setVolume(volume: number) {
    this.ensureClientInit();
    const nextVol = clampVolume(volume, this.volume);
    if (nextVol > 0.02) {
      this.lastNonZeroVolume = nextVol;
      if (!this.enabled) {
        this.enabled = true;
      }
    }
    this.volume = nextVol;
    this.persistToStorage();

    // Apply volume immediately with zero lag while dragging
    if (this.audio && !this.audio.paused && nextVol > 0) {
      this.cancelFade();
      this.audio.volume = nextVol;
    }

    this.emit();
    this.reconcilePlayback();
  }

  public syncFromPreferences(prefs: BackgroundMusicPrefsPatch | null | undefined) {
    this.ensureClientInit();
    if (!prefs || typeof prefs !== "object") return;

    let changed = false;

    if (
      prefs.backgroundMusicEnabled !== undefined &&
      Boolean(prefs.backgroundMusicEnabled) !== this.enabled
    ) {
      this.enabled = Boolean(prefs.backgroundMusicEnabled);
      changed = true;
    }

    if (prefs.backgroundMusicMode !== undefined) {
      const normalizedMode = normalizeBackgroundMusicMode(
        prefs.backgroundMusicMode,
        this.mode,
      );
      if (normalizedMode !== this.mode) {
        this.mode = normalizedMode;
        changed = true;
      }
    }

    if (prefs.backgroundMusicVolume !== undefined) {
      const normalizedVol = clampVolume(prefs.backgroundMusicVolume, this.volume);
      if (Math.abs(normalizedVol - this.volume) >= 0.005) {
        this.volume = normalizedVol;
        if (normalizedVol > 0.02) {
          this.lastNonZeroVolume = normalizedVol;
        }
        if (this.audio && !this.audio.paused && normalizedVol > 0) {
          this.cancelFade();
          this.audio.volume = normalizedVol;
        }
        changed = true;
      }
    }

    if (changed) {
      this.persistToStorage();
      this.emit();
    }
    this.reconcilePlayback();
  }

  public subscribe = (listener: Listener): (() => void) => {
    this.ensureClientInit();
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  public getSnapshot = (): BackgroundMusicSnapshot => {
    this.ensureClientInit();
    return this.snapshot;
  };

  public getServerSnapshot = (): BackgroundMusicSnapshot => {
    return SERVER_SNAPSHOT;
  };
}

export const backgroundMusicEngine = new BackgroundMusicEngine();
