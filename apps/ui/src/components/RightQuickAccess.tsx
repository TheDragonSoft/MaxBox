import { useState } from "react";
import {
  Box,
  Film,
  LayoutGrid,
  List,
  Lock,
  Monitor,
  Palette,
  Power,
  RotateCcw,
  Shield,
  Sliders,
  Unlock,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import type { DefaultLibraryView, PowerAction } from "../bindings";
import { useMegaBoxStore } from "../store/useMegaBoxStore";

export function RightQuickAccess() {
  const show = useMegaBoxStore((s) => s.showQuickAccess);
  const bootstrap = useMegaBoxStore((s) => s.bootstrap);
  const viewMode = useMegaBoxStore((s) => s.viewMode);
  const volume = useMegaBoxStore((s) => s.volume);
  const monitors = useMegaBoxStore((s) => s.monitors);
  const updateInfo = useMegaBoxStore((s) => s.updateInfo);
  const setShowQuickAccess = useMegaBoxStore((s) => s.setShowQuickAccess);
  const setViewMode = useMegaBoxStore((s) => s.setViewMode);
  const switchTheme = useMegaBoxStore((s) => s.switchTheme);
  const setVolume = useMegaBoxStore((s) => s.setVolume);
  const setMonitorFullscreen = useMegaBoxStore((s) => s.setMonitorFullscreen);
  const kioskLock = useMegaBoxStore((s) => s.kioskLock);
  const openPinModal = useMegaBoxStore((s) => s.openPinModal);
  const runPowerAction = useMegaBoxStore((s) => s.runPowerAction);
  const saveConfig = useMegaBoxStore((s) => s.saveConfig);

  const [pendingPower, setPendingPower] = useState<PowerAction | null>(null);

  if (!show || !bootstrap) return null;

  const volPercent = Math.round((volume.level ?? 0.75) * 100);

  return (
    <div
      data-testid="right-quick-access"
      className="fixed inset-0 z-40 flex justify-end bg-black/60 backdrop-blur-sm"
      onClick={() => {
        setPendingPower(null);
        setShowQuickAccess(false);
      }}
    >
      <aside
        className="w-96 h-full mb-panel-elevated rounded-none border-y-0 border-r-0 p-6 overflow-y-auto mb-no-scrollbar space-y-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-lg font-bold">
            <Sliders className="w-5 h-5 text-[var(--mb-accent)]" />
            <span>Quick Access</span>
          </div>
          <button
            type="button"
            onClick={() => setShowQuickAccess(false)}
            aria-label="Close Quick Access"
            className="p-2 rounded-lg hover:bg-white/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {updateInfo?.update_available && (
          <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-400/40 text-xs">
            <div className="font-bold text-emerald-300">
              Update Available: v{updateInfo.latest_version}
            </div>
            <div className="text-[var(--mb-text-muted)] mt-0.5">
              Passive check against GitHub Releases (no silent install).
            </div>
          </div>
        )}

        {/* View Mode */}
        <section className="space-y-2">
          <div className="text-xs uppercase tracking-wider text-[var(--mb-text-muted)] font-semibold">
            Showcase View Mode
          </div>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: "wheel", label: "Wheel", icon: RotateCcw },
                { id: "cover_wall", label: "Cover Wall", icon: LayoutGrid },
                { id: "split_list", label: "Split List", icon: List },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const active = viewMode === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  data-testid={`quick-view-${item.id}`}
                  onClick={() => setViewMode(item.id as DefaultLibraryView)}
                  className={`flex flex-col items-center gap-1.5 py-2.5 rounded-xl border text-xs font-semibold cursor-pointer ${
                    active
                      ? "bg-[var(--mb-accent-soft)] border-[var(--mb-accent)] text-[var(--mb-accent)]"
                      : "bg-white/5 border-transparent hover:bg-white/10"
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Themes */}
        <section className="space-y-2">
          <div className="flex items-center gap-2 text-xs uppercase tracking-wider text-[var(--mb-text-muted)] font-semibold">
            <Palette className="w-3.5 h-3.5" />
            <span>Theme</span>
          </div>
          <div className="grid grid-cols-1 gap-2">
            {bootstrap.themes.map((t) => {
              const active = bootstrap.config.active_theme === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  data-testid={`theme-btn-${t.id}`}
                  onClick={() => void switchTheme(t.id)}
                  className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl border text-left cursor-pointer ${
                    active
                      ? "bg-[var(--mb-accent-soft)] border-[var(--mb-accent)]"
                      : "bg-white/5 border-transparent hover:bg-white/10"
                  }`}
                >
                  <div>
                    <div className="text-sm font-semibold">{t.name}</div>
                    <div className="text-[11px] text-[var(--mb-text-muted)] line-clamp-1">
                      {t.description}
                    </div>
                  </div>
                  <span
                    className="w-4 h-4 rounded-full border border-white/30 shrink-0"
                    style={{ backgroundColor: t.tokens["--mb-accent"] ?? "#38bdf8" }}
                  />
                </button>
              );
            })}
          </div>
        </section>

        {/* Showcase toggles */}
        <section className="space-y-2">
          <div className="text-xs uppercase tracking-wider text-[var(--mb-text-muted)] font-semibold">
            Visual Showcase
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() =>
                void saveConfig({ video_snaps_enabled: !bootstrap.config.video_snaps_enabled })
              }
              className={`flex items-center justify-center gap-2 py-2.5 rounded-xl border text-xs font-semibold cursor-pointer ${
                bootstrap.config.video_snaps_enabled
                  ? "bg-[var(--mb-accent-soft)] border-[var(--mb-accent)]"
                  : "bg-white/5 border-transparent"
              }`}
            >
              <Film className="w-4 h-4" />
              <span>Video Snaps</span>
            </button>
            <button
              type="button"
              onClick={() => void saveConfig({ box_3d_enabled: !bootstrap.config.box_3d_enabled })}
              className={`flex items-center justify-center gap-2 py-2.5 rounded-xl border text-xs font-semibold cursor-pointer ${
                bootstrap.config.box_3d_enabled
                  ? "bg-[var(--mb-accent-soft)] border-[var(--mb-accent)]"
                  : "bg-white/5 border-transparent"
              }`}
            >
              <Box className="w-4 h-4" />
              <span>3D Box Art</span>
            </button>
          </div>
        </section>

        {/* Master Audio (WASAPI) */}
        <section className="space-y-2">
          <div className="flex items-center justify-between text-xs uppercase tracking-wider text-[var(--mb-text-muted)] font-semibold">
            <span>Master Volume {volume.supported ? "(WASAPI)" : "(Preview)"}</span>
            <span>{volume.muted ? "Muted" : `${volPercent}%`}</span>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => void setVolume(volume.level ?? 0.75, !volume.muted)}
              aria-label="Toggle mute"
              className="p-2 rounded-lg bg-white/8 hover:bg-white/15 cursor-pointer"
            >
              {volume.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <input
              type="range"
              min={0}
              max={100}
              value={volPercent}
              onChange={(e) => void setVolume(Number(e.target.value) / 100, false)}
              className="w-full accent-[var(--mb-accent)] cursor-pointer"
            />
          </div>
        </section>

        {/* Target Display */}
        {monitors.length > 0 && (
          <section className="space-y-2">
            <div className="flex items-center gap-2 text-xs uppercase tracking-wider text-[var(--mb-text-muted)] font-semibold">
              <Monitor className="w-3.5 h-3.5" />
              <span>Target Display</span>
            </div>
            <div className="space-y-1.5">
              {monitors.map((m, idx) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => void setMonitorFullscreen(idx, true)}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-xs cursor-pointer"
                >
                  <span className="font-medium truncate">{m.name}</span>
                  <span className="text-[var(--mb-text-muted)]">
                    {m.width}×{m.height}
                  </span>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* Kiosk PIN Lock */}
        <section className="space-y-2">
          <div className="flex items-center gap-2 text-xs uppercase tracking-wider text-[var(--mb-text-muted)] font-semibold">
            <Shield className="w-3.5 h-3.5" />
            <span>Kiosk Mode (PIN Lock)</span>
          </div>
          {bootstrap.kiosk.locked ? (
            <button
              type="button"
              data-testid="quick-kiosk-unlock"
              onClick={() =>
                openPinModal({ mode: "unlock", reason: "Enter 4-symbol PIN to unlock Kiosk Mode" })
              }
              className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-amber-500/20 border border-amber-400/50 text-amber-200 font-semibold text-sm cursor-pointer"
            >
              <Unlock className="w-4 h-4" />
              <span>Unlock Kiosk Mode</span>
            </button>
          ) : (
            <button
              type="button"
              data-testid="quick-kiosk-lock"
              onClick={() => void kioskLock()}
              className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-white/8 hover:bg-white/15 font-semibold text-sm cursor-pointer"
            >
              <Lock className="w-4 h-4 text-[var(--mb-accent)]" />
              <span>
                {bootstrap.kiosk.pin_configured ? "Lock Kiosk Mode" : "Set Kiosk PIN & Lock"}
              </span>
            </button>
          )}
        </section>

        {/* 2-Step Power Menu */}
        <section className="space-y-2 border-t border-[var(--mb-border)] pt-4">
          <div className="flex items-center gap-2 text-xs uppercase tracking-wider text-[var(--mb-text-muted)] font-semibold">
            <Power className="w-3.5 h-3.5" />
            <span>Power Menu (2-Step Confirm)</span>
          </div>

          {pendingPower ? (
            <div
              data-testid="power-confirm-box"
              className="p-3.5 rounded-xl bg-rose-500/15 border border-rose-400/40 space-y-3"
            >
              <div className="text-sm font-semibold text-rose-200">
                Confirm action: {pendingPower.replace("_", " ").toUpperCase()}?
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  data-testid="power-confirm-yes"
                  onClick={() => {
                    const act = pendingPower;
                    setPendingPower(null);
                    void runPowerAction(act);
                  }}
                  className="flex-1 py-2 rounded-lg bg-rose-500 text-white font-bold text-xs cursor-pointer"
                >
                  Confirm
                </button>
                <button
                  type="button"
                  onClick={() => setPendingPower(null)}
                  className="flex-1 py-2 rounded-lg bg-white/10 text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { id: "exit_app", label: "Exit MegaBox" },
                  { id: "sleep", label: "Sleep PC" },
                  { id: "restart", label: "Restart PC" },
                  { id: "shutdown", label: "Shut Down" },
                ] as const
              ).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  data-testid={`power-btn-${p.id}`}
                  onClick={() => setPendingPower(p.id)}
                  className="py-2.5 rounded-xl bg-white/5 hover:bg-rose-500/20 border border-transparent hover:border-rose-400/40 text-xs font-semibold cursor-pointer"
                >
                  {p.label}
                </button>
              ))}
            </div>
          )}
        </section>
      </aside>
    </div>
  );
}
