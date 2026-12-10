"use client";

import { useState, useEffect, useRef, useId } from "react";
import { Music, Volume2, VolumeX, Timer, Globe } from "lucide-react";
import { useBackgroundMusic } from "@/hooks/useBackgroundMusic";

interface BackgroundMusicControlProps {
  /** "navbar" matches top header icon buttons; "overlay" matches fullscreen/zen buttons */
  variant?: "navbar" | "overlay";
}

/**
 * Minimal, non-intrusive background music controller:
 * A single quiet icon button that opens a compact popover with mute toggle,
 * smooth native volume slider, and quick mode switch ("with task" vs "always").
 */
export default function BackgroundMusicControl({
  variant = "navbar",
}: BackgroundMusicControlProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const sliderId = useId();
  const popoverId = useId();

  const {
    enabled,
    mode,
    volumePercent,
    isPlaying,
    isMuted,
    blockedByAutoplay,
    toggleMute,
    setMode,
    setVolume,
    commitVolume,
  } = useBackgroundMusic();

  // Light-dismiss on outside click and Escape
  useEffect(() => {
    if (!open) return;

    const handleOutside = (ev: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(ev.target as Node)
      ) {
        setOpen(false);
      }
    };

    const handleKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") {
        ev.stopPropagation();
        setOpen(false);
      }
    };

    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleKeyDown, true);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleKeyDown, true);
    };
  }, [open]);

  const effectiveSliderValue = enabled ? volumePercent : 0;

  const statusText = isPlaying
    ? "تعمل الآن · تكرار مستمر"
    : isMuted
      ? "متوقفة"
      : blockedByAutoplay
        ? "اضغط للتشغيل"
        : mode === "task"
          ? "تبدأ مع المهمة"
          : "جاهزة للتشغيل";

  const triggerClasses =
    variant === "overlay"
      ? `relative inline-flex items-center justify-center p-2.5 sm:p-3 rounded-2xl border transition-all cursor-pointer ${
          isPlaying
            ? "bg-violet-600/20 border-violet-500/45 text-violet-200 hover:bg-violet-600/30"
            : isMuted
              ? "bg-zinc-900/80 border-zinc-800 text-zinc-500 hover:text-zinc-200 hover:bg-zinc-800"
              : "bg-zinc-900/80 border-zinc-800 text-zinc-300 hover:text-white hover:bg-zinc-800"
        }`
      : `relative inline-flex items-center justify-center p-2 max-[400px]:p-1.5 rounded-xl border transition-all cursor-pointer shrink-0 ${
          isPlaying
            ? "bg-violet-600/15 border-violet-500/40 text-violet-300 hover:bg-violet-600/25"
            : isMuted
              ? "bg-zinc-900/80 border-zinc-800 text-zinc-500 hover:text-zinc-200 hover:border-zinc-700"
              : "bg-zinc-900/80 border-zinc-800 text-zinc-300 hover:text-white hover:border-zinc-700"
        }`;

  const iconSizeClass =
    variant === "overlay"
      ? "w-5 h-5"
      : "w-4 h-4 max-[400px]:w-3.5 max-[400px]:h-3.5";

  const panelPositionClass =
    variant === "navbar"
      ? "max-sm:fixed max-sm:inset-x-4 max-sm:top-[4.25rem] sm:absolute sm:left-0 sm:top-full sm:mt-2 sm:w-72"
      : "absolute left-0 top-full mt-2 w-64 sm:w-72";

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-controls={popoverId}
        aria-haspopup="dialog"
        aria-label={
          isMuted
            ? "التحكم في موسيقى الخلفية (مكتومة)"
            : isPlaying
              ? "التحكم في موسيقى الخلفية (تعمل الآن)"
              : "التحكم في موسيقى الخلفية"
        }
        title="موسيقى الخلفية (Jazz)"
        className={triggerClasses}
      >
        {isMuted ? (
          <VolumeX className={iconSizeClass} />
        ) : (
          <Music className={iconSizeClass} />
        )}

        {/* Tiny subtle equalizer bars only while music is actively playing */}
        {isPlaying && (
          <span
            aria-hidden="true"
            className="absolute -bottom-0.5 -left-0.5 flex items-end gap-[1.5px] px-1 py-0.5 rounded-full bg-[#090b11] border border-violet-500/45"
          >
            <span
              className="tempo-eq-bar w-[2px] h-2 rounded-full bg-violet-400"
              style={{ animationDelay: "0ms" }}
            />
            <span
              className="tempo-eq-bar w-[2px] h-2.5 rounded-full bg-emerald-400"
              style={{ animationDelay: "180ms" }}
            />
            <span
              className="tempo-eq-bar w-[2px] h-1.5 rounded-full bg-violet-300"
              style={{ animationDelay: "360ms" }}
            />
          </span>
        )}
      </button>

      {open && (
        <div
          id={popoverId}
          role="dialog"
          aria-label="التحكم في موسيقى الخلفية"
          className={`${panelPositionClass} z-50 p-3.5 rounded-2xl bg-[#0c0e17]/98 border border-zinc-800/90 shadow-2xl shadow-black/70 backdrop-blur-2xl text-right space-y-3 animate-in fade-in slide-in-from-top-2 duration-150`}
        >
          {/* Header + One-Click Mute/Unmute Toggle */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div
                className={`flex items-center justify-center w-8 h-8 rounded-xl border shrink-0 ${
                  isPlaying
                    ? "bg-violet-600/20 border-violet-500/40 text-violet-300"
                    : "bg-zinc-900 border-zinc-800 text-zinc-400"
                }`}
              >
                <Music className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-zinc-100 truncate">
                  موسيقى Jazz
                </p>
                <p
                  className={`text-[10px] truncate ${
                    isPlaying ? "text-emerald-400" : "text-zinc-400"
                  }`}
                >
                  {statusText}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={toggleMute}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] font-bold border transition-colors cursor-pointer shrink-0 ${
                isMuted
                  ? "bg-violet-600/20 hover:bg-violet-600/30 border-violet-500/40 text-violet-200"
                  : "bg-zinc-900 hover:bg-zinc-800 border-zinc-800 text-zinc-300 hover:text-white"
              }`}
            >
              {isMuted ? (
                <>
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>تشغيل</span>
                </>
              ) : (
                <>
                  <VolumeX className="w-3.5 h-3.5" />
                  <span>إيقاف</span>
                </>
              )}
            </button>
          </div>

          {/* Native Styled Volume Slider */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[10px] text-zinc-400">
              <label htmlFor={sliderId} className="font-semibold">
                مستوى الصوت
              </label>
              <span className="font-mono tabular-nums text-zinc-300">
                {effectiveSliderValue}%
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={toggleMute}
                aria-label={isMuted ? "إلغاء الكتم" : "كتم الصوت"}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800/70 transition-colors cursor-pointer shrink-0"
              >
                {isMuted ? (
                  <VolumeX className="w-3.5 h-3.5 text-zinc-500" />
                ) : (
                  <Volume2 className="w-3.5 h-3.5 text-violet-400" />
                )}
              </button>
              <input
                id={sliderId}
                type="range"
                min={0}
                max={100}
                step={1}
                value={effectiveSliderValue}
                aria-valuetext={`${effectiveSliderValue}%`}
                onChange={(e) => setVolume(Number(e.target.value) / 100)}
                onPointerUp={commitVolume}
                onKeyUp={commitVolume}
                className="tempo-volume-slider flex-1"
                style={
                  {
                    "--attr-min": 0,
                    "--attr-max": 100,
                    "--control-value": effectiveSliderValue,
                  } as React.CSSProperties
                }
              />
            </div>
          </div>

          {/* Quick 2-Option Playback Mode Switcher */}
          <div className="grid grid-cols-2 gap-1.5 pt-2 border-t border-zinc-800/80">
            <button
              type="button"
              onClick={() => setMode("task")}
              aria-pressed={mode === "task"}
              className={`flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl text-[11px] font-bold border transition-all cursor-pointer ${
                mode === "task"
                  ? "bg-violet-600/20 border-violet-500/45 text-violet-200"
                  : "bg-zinc-900/70 border-zinc-800 text-zinc-400 hover:text-zinc-200 hover:border-zinc-700"
              }`}
            >
              <Timer className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">مع المهمة فقط</span>
            </button>
            <button
              type="button"
              onClick={() => setMode("always")}
              aria-pressed={mode === "always"}
              className={`flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl text-[11px] font-bold border transition-all cursor-pointer ${
                mode === "always"
                  ? "bg-violet-600/20 border-violet-500/45 text-violet-200"
                  : "bg-zinc-900/70 border-zinc-800 text-zinc-400 hover:text-zinc-200 hover:border-zinc-700"
              }`}
            >
              <Globe className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">الموقع مفتوح</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
