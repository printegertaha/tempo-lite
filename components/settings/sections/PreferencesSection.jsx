"use client";

import { useId } from "react";
import {
  Sliders,
  Bell,
  Volume2,
  VolumeX,
  Music,
  Timer,
  Globe,
  Sparkles,
  Save,
  Loader2,
} from "lucide-react";
import { useBackgroundMusic } from "@/hooks/useBackgroundMusic";

/**
 * UI notifications, sound effects, background Jazz music, and daily quote preferences section.
 */
export default function PreferencesSection({
  profile,
  setProfile,
  isPending,
  onSave,
}) {
  const volumeSliderId = useId();
  const {
    enabled: musicEnabled,
    mode: musicMode,
    volumePercent,
    isMuted,
    setEnabled: setMusicEnabled,
    setMode: setMusicMode,
    setVolume: setMusicVolume,
    commitVolume,
  } = useBackgroundMusic();

  const handleMusicEnabledChange = (checked) => {
    setMusicEnabled(checked);
    setProfile((prev) => ({
      ...prev,
      backgroundMusicEnabled: checked,
    }));
  };

  const handleMusicModeChange = (mode) => {
    setMusicMode(mode);
    setProfile((prev) => ({
      ...prev,
      backgroundMusicMode: mode,
    }));
  };

  const handleMusicVolumeChange = (percent) => {
    const nextVol = Math.max(0, Math.min(1, Number(percent) / 100));
    setMusicVolume(nextVol);
    setProfile((prev) => ({
      ...prev,
      backgroundMusicEnabled: nextVol > 0.02 ? true : prev.backgroundMusicEnabled,
      backgroundMusicVolume: nextVol,
    }));
  };

  return (
    <form
      onSubmit={onSave}
      className="p-6 sm:p-8 rounded-3xl bg-[#0c0e17]/90 border border-zinc-800/80 shadow-xl space-y-6"
    >
      <div className="flex items-center gap-2.5 pb-4 border-b border-zinc-800">
        <Sliders className="w-5 h-5 text-cyan-400" />
        <div>
          <h2 className="text-base font-bold text-zinc-100">
            تفضيلات الواجهة والتنبيهات
          </h2>
          <p className="text-xs text-zinc-400 mt-0.5">
            تخصيص التذكيرات اليومية، موسيقى الخلفية، الأصوات، ومحتوى اليوميات
          </p>
        </div>
      </div>

      <div className="space-y-3">
        <label className="flex items-center justify-between gap-4 p-4 rounded-2xl bg-zinc-900/60 border border-zinc-800 cursor-pointer hover:border-zinc-700 transition-colors">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex items-center justify-center w-9 h-9 rounded-xl bg-violet-500/15 border border-violet-500/25 text-violet-400 shrink-0">
              <Bell className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <span className="block text-xs font-bold text-zinc-200">
                التذكيرات اليومية الذكية
              </span>
              <span className="block text-[11px] text-zinc-400 mt-0.5">
                إظهار تنبيهات ذكية لمتابعة مهامك وعاداتك
              </span>
            </div>
          </div>
          <input
            type="checkbox"
            checked={profile.reminders}
            onChange={(e) =>
              setProfile({ ...profile, reminders: e.target.checked })
            }
            className="w-4 h-4 accent-violet-600 rounded cursor-pointer shrink-0"
          />
        </label>

        <label className="flex items-center justify-between gap-4 p-4 rounded-2xl bg-zinc-900/60 border border-zinc-800 cursor-pointer hover:border-zinc-700 transition-colors">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex items-center justify-center w-9 h-9 rounded-xl bg-cyan-500/15 border border-cyan-500/25 text-cyan-400 shrink-0">
              <Volume2 className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <span className="block text-xs font-bold text-zinc-200">
                المؤثرات الصوتية عند الإنجاز
              </span>
              <span className="block text-[11px] text-zinc-400 mt-0.5">
                تشغيل صوت خفيف عند إتمام مهمة أو جلسة تركيز
              </span>
            </div>
          </div>
          <input
            type="checkbox"
            checked={profile.soundEffects}
            onChange={(e) =>
              setProfile({ ...profile, soundEffects: e.target.checked })
            }
            className="w-4 h-4 accent-violet-600 rounded cursor-pointer shrink-0"
          />
        </label>

        {/* Background Music (Jazz) Preferences */}
        <div className="p-4 sm:p-5 rounded-2xl bg-zinc-900/60 border border-zinc-800 space-y-4">
          <label className="flex items-center justify-between gap-4 cursor-pointer">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex items-center justify-center w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/25 text-emerald-400 shrink-0">
                <Music className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <span className="block text-xs font-bold text-zinc-200">
                  موسيقى الخلفية (Jazz)
                </span>
                <span className="block text-[11px] text-zinc-400 mt-0.5">
                  تعمل بتكرار لا نهائي هادئ في الخلفية مع تحكم سريع من الشريط العلوي
                </span>
              </div>
            </div>
            <input
              type="checkbox"
              checked={musicEnabled}
              onChange={(e) => handleMusicEnabledChange(e.target.checked)}
              className="w-4 h-4 accent-violet-600 rounded cursor-pointer shrink-0"
            />
          </label>

          {/* Playback Mode Selector */}
          <div className="space-y-2 pt-3 border-t border-zinc-800/80">
            <span className="block text-[11px] font-bold text-zinc-300">
              متى تعمل الموسيقى؟
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => handleMusicModeChange("task")}
                aria-pressed={musicMode === "task"}
                className={`flex items-start gap-2.5 p-3 rounded-xl border text-right transition-all cursor-pointer ${
                  musicMode === "task"
                    ? "bg-violet-600/15 border-violet-500/50 text-zinc-100 shadow-sm shadow-violet-950/30"
                    : "bg-zinc-950/60 border-zinc-800 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200"
                }`}
              >
                <div
                  className={`flex items-center justify-center w-8 h-8 rounded-lg border shrink-0 mt-0.5 ${
                    musicMode === "task"
                      ? "bg-violet-500/20 border-violet-500/35 text-violet-300"
                      : "bg-zinc-900 border-zinc-800 text-zinc-500"
                  }`}
                >
                  <Timer className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <span className="block text-xs font-bold">
                    أثناء المهمة فقط
                  </span>
                  <span className="block text-[11px] text-zinc-400 mt-0.5 leading-relaxed">
                    تبدأ تلقائياً عند تشغيل مؤقت المهمة وتتوقف عند إيقافها
                  </span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => handleMusicModeChange("always")}
                aria-pressed={musicMode === "always"}
                className={`flex items-start gap-2.5 p-3 rounded-xl border text-right transition-all cursor-pointer ${
                  musicMode === "always"
                    ? "bg-violet-600/15 border-violet-500/50 text-zinc-100 shadow-sm shadow-violet-950/30"
                    : "bg-zinc-950/60 border-zinc-800 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200"
                }`}
              >
                <div
                  className={`flex items-center justify-center w-8 h-8 rounded-lg border shrink-0 mt-0.5 ${
                    musicMode === "always"
                      ? "bg-violet-500/20 border-violet-500/35 text-violet-300"
                      : "bg-zinc-900 border-zinc-800 text-zinc-500"
                  }`}
                >
                  <Globe className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <span className="block text-xs font-bold">
                    طول ما الموقع مفتوح
                  </span>
                  <span className="block text-[11px] text-zinc-400 mt-0.5 leading-relaxed">
                    تعمل باستمرار بتكرار لا نهائي في جميع صفحات الموقع
                  </span>
                </div>
              </button>
            </div>
          </div>

          {/* Volume Slider */}
          <div className="space-y-1.5 pt-2">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor={volumeSliderId}
                className="text-[11px] font-bold text-zinc-300"
              >
                مستوى الصوت
              </label>
              <span className="text-[11px] font-mono tabular-nums text-zinc-400">
                {isMuted ? "مكتوم (0%)" : `${volumePercent}%`}
              </span>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => handleMusicEnabledChange(isMuted)}
                aria-label={isMuted ? "تشغيل الموسيقى" : "كتم الموسيقى"}
                title={isMuted ? "تشغيل الموسيقى" : "كتم الموسيقى"}
                className="p-2 rounded-xl bg-zinc-950/80 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 hover:text-white transition-colors cursor-pointer shrink-0"
              >
                {isMuted ? (
                  <VolumeX className="w-4 h-4 text-zinc-500" />
                ) : (
                  <Volume2 className="w-4 h-4 text-violet-400" />
                )}
              </button>
              <input
                id={volumeSliderId}
                type="range"
                min={0}
                max={100}
                step={1}
                value={musicEnabled ? volumePercent : 0}
                aria-valuetext={`${musicEnabled ? volumePercent : 0}%`}
                onChange={(e) => handleMusicVolumeChange(e.target.value)}
                onPointerUp={commitVolume}
                onKeyUp={commitVolume}
                className="tempo-volume-slider flex-1"
                style={{
                  "--attr-min": 0,
                  "--attr-max": 100,
                  "--control-value": musicEnabled ? volumePercent : 0,
                }}
              />
            </div>
          </div>
        </div>

        <label className="flex items-center justify-between gap-4 p-4 rounded-2xl bg-zinc-900/60 border border-zinc-800 cursor-pointer hover:border-zinc-700 transition-colors">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex items-center justify-center w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/25 text-amber-400 shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <span className="block text-xs font-bold text-zinc-200">
                عرض الحكمة اليومية في اليوميات
              </span>
              <span className="block text-[11px] text-zinc-400 mt-0.5">
                إظهار اقتباس ملهم يومياً داخل مساحة التدوين
              </span>
            </div>
          </div>
          <input
            type="checkbox"
            checked={profile.dailyQuote}
            onChange={(e) =>
              setProfile({ ...profile, dailyQuote: e.target.checked })
            }
            className="w-4 h-4 accent-violet-600 rounded cursor-pointer shrink-0"
          />
        </label>
      </div>

      <div className="flex justify-end pt-2 border-t border-zinc-800/80">
        <button
          type="submit"
          disabled={isPending}
          className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 text-white text-xs font-bold shadow-lg shadow-violet-600/25 transition-all cursor-pointer disabled:opacity-50"
        >
          {isPending ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Save className="w-4 h-4" />
          )}
          <span>{isPending ? "جارٍ الحفظ..." : "حفظ التفضيلات"}</span>
        </button>
      </div>
    </form>
  );
}
