import { useState } from "react";
import { CheckCircle2, Gamepad2, Sparkles } from "lucide-react";
import { useMegaBoxStore } from "../store/useMegaBoxStore";

export function OnboardingWizard() {
  const bootstrap = useMegaBoxStore((s) => s.bootstrap);
  const completeOnboarding = useMegaBoxStore((s) => s.completeOnboarding);
  const switchTheme = useMegaBoxStore((s) => s.switchTheme);

  const [step, setStep] = useState(0);
  const [selectedTheme, setSelectedTheme] = useState(
    bootstrap?.config.active_theme ?? "steam-dark",
  );
  const [mediaRoot, setMediaRoot] = useState(bootstrap?.config.media_root ?? "");

  if (!bootstrap) return null;

  return (
    <div
      data-testid="onboarding-wizard"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-lg p-8"
    >
      <div className="mb-panel-elevated w-full max-w-2xl p-8 space-y-6 shadow-2xl">
        <div className="flex items-center gap-3">
          <Gamepad2 className="w-8 h-8 text-[var(--mb-accent)]" />
          <div>
            <h1 className="text-2xl font-black">Welcome to MegaBox</h1>
            <p className="text-xs text-[var(--mb-text-muted)]">
              Step {step + 1} of 3 · Zero-login 10-foot library setup
            </p>
          </div>
        </div>

        {step === 0 && (
          <div className="space-y-3">
            <h2 className="font-bold text-lg">1. Choose Your Visual Theme</h2>
            <div className="grid grid-cols-3 gap-3">
              {bootstrap.themes.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setSelectedTheme(t.id);
                    void switchTheme(t.id);
                  }}
                  className={`p-4 rounded-xl border text-left cursor-pointer ${
                    selectedTheme === t.id
                      ? "bg-[var(--mb-accent-soft)] border-[var(--mb-accent)]"
                      : "bg-white/5 border-transparent"
                  }`}
                >
                  <div className="font-bold text-sm">{t.name}</div>
                  <div className="text-[11px] text-[var(--mb-text-muted)] mt-1">
                    {t.description}
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-3">
            <h2 className="font-bold text-lg">2. Media Root (Artwork &amp; Video Snaps)</h2>
            <p className="text-xs text-[var(--mb-text-muted)]">
              Leave blank to use {bootstrap.paths.default_media_root}, or point to a secondary drive
              folder using predictable Platform / Asset subfolders.
            </p>
            <input
              value={mediaRoot}
              onChange={(e) => setMediaRoot(e.target.value)}
              placeholder={bootstrap.paths.default_media_root}
              className="w-full px-4 py-3 rounded-xl bg-black/40 border border-[var(--mb-border)] text-sm"
            />
          </div>
        )}

        {step === 2 && (
          <div className="space-y-3">
            <h2 className="font-bold text-lg">3. Ready to Scan Your Games</h2>
            <div className="space-y-2 text-sm text-[var(--mb-text-muted)]">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                <span>Steam, Epic Games, GOG Galaxy &amp; Xbox local manifests (zero login)</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                <span>RetroArch + standalone emulator profiles ready in Settings</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                <span>3D Box Art &amp; Video Snaps enabled with zero background overhead in-game</span>
              </div>
            </div>
          </div>
        )}

        <div className="flex justify-between pt-4 border-t border-[var(--mb-border)]">
          <button
            type="button"
            disabled={step === 0}
            onClick={() => setStep((s) => Math.max(0, s - 1))}
            className="px-4 py-2.5 rounded-xl bg-white/8 disabled:opacity-40 text-sm font-semibold cursor-pointer"
          >
            Back
          </button>
          {step < 2 ? (
            <button
              type="button"
              onClick={() => setStep((s) => s + 1)}
              className="px-6 py-2.5 rounded-xl bg-[var(--mb-accent)] text-slate-950 font-bold text-sm cursor-pointer"
            >
              Next
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void completeOnboarding(selectedTheme, mediaRoot.trim() || null)}
              className="px-6 py-2.5 rounded-xl bg-[var(--mb-accent)] text-slate-950 font-extrabold text-sm inline-flex items-center gap-2 cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              <span>Launch MegaBox</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
