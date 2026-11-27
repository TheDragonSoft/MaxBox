import { useState } from "react";
import {
  Lock,
  Monitor,
  Power,
  Shield,
  Sliders,
  Unlock,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import type { PowerAction } from "../bindings";
import { useMegaBoxStore } from "../store/useMegaBoxStore";

export function RightQuickAccess() {
  const show = useMegaBoxStore((s) => s.showQuickAccess);
  const bootstrap = useMegaBoxStore((s) => s.bootstrap);
  const volume = useMegaBoxStore((s) => s.volume);
  const monitors = useMegaBoxStore((s) => s.monitors);
  const updateInfo = useMegaBoxStore((s) => s.updateInfo);
  const setShowQuickAccess = useMegaBoxStore((s) => s.setShowQuickAccess);
  const setVolume = useMegaBoxStore((s) => s.setVolume);
  const setMonitorFullscreen = useMegaBoxStore((s) => s.setMonitorFullscreen);
  const kioskLock = useMegaBoxStore((s) => s.kioskLock);
  const openPinModal = useMegaBoxStore((s) => s.openPinModal);
  const runPowerAction = useMegaBoxStore((s) => s.runPowerAction);

  const [pendingPower, setPendingPower] = useState<PowerAction | null>(null);

  if (!show || !bootstrap) return null;

  const volPercent = Math.round((volume.level ?? 0.75) * 100);

  return (
    <div
      data-testid="right-quick-access"
      data-focus-scope="drawer"
      className="fixed inset-0 z-40 flex justify-end bg-black/65 backdrop-blur-sm"
      onClick={() => {
        setPendingPower(null);
        setShowQuickAccess(false);
      }}
    >
      <aside
        className="w-96 h-full sbp-drawer border-l border-white/10 p-6 overflow-y-auto mb-no-scrollbar space-y-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-4 border-b border-white/10">
          <div className="flex items-center gap-2.5 text-base font-extrabold text-white">
            <Sliders className="w-5 h-5 text-[#1a9fff]" />
            <span>Quick Access</span>
          </div>
          <button
            type="button"
            data-focusable="true"
            onClick={() => setShowQuickAccess(false)}
            aria-label="Close Quick Access"
            className="sbp-menu-item p-2 text-[#9aa3ae] hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {updateInfo?.update_available && (
          <div className="p-3.5 rounded-[3px] bg-emerald-500/15 border border-emerald-400/40 text-xs">
            <div className="font-bold text-emerald-300">
              Update Available: v{updateInfo.latest_version}
            </div>
            <div className="text-[#9aa3ae] mt-0.5">
              Download the latest release from GitHub when ready.
            </div>
          </div>
        )}

        {/* Master Audio (WASAPI) */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.16em] text-[#8e98a6] font-extrabold">
            <span>Audio {volume.supported ? "(Windows)" : "(Preview)"}</span>
            <span className="text-white">{volume.muted ? "Muted" : `${volPercent}%`}</span>
          </div>
          <div className="flex items-center gap-3 bg-[#1a2029] p-3 rounded-[3px]">
            <button
              type="button"
              data-focusable="true"
              data-focus-default="true"
              onClick={() => void setVolume(volume.level ?? 0.75, !volume.muted)}
              aria-label="Toggle mute"
              className="sbp-menu-item p-2 bg-white/8 text-white cursor-pointer"
            >
              {volume.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <input
              type="range"
              data-focusable="true"
              min={0}
              max={100}
              step={5}
              value={volPercent}
              onChange={(e) => void setVolume(Number(e.target.value) / 100, false)}
              className="w-full accent-[#1a9fff] cursor-pointer"
            />
          </div>
        </section>

        {/* Target Display */}
        {monitors.length > 0 && (
          <section className="space-y-2.5">
            <div className="flex items-center gap-2 text-[11px] uppercase tracking-[0.16em] text-[#8e98a6] font-extrabold">
              <Monitor className="w-3.5 h-3.5" />
              <span>Display Output</span>
            </div>
            <div className="space-y-1.5">
              {monitors.map((m, idx) => (
                <button
                  key={m.id}
                  type="button"
                  data-focusable="true"
                  onClick={() => void setMonitorFullscreen(idx, true)}
                  className="sbp-menu-item w-full flex items-center justify-between px-3.5 py-2.5 bg-[#1a2029] hover:bg-white/10 text-xs font-semibold text-white cursor-pointer"
                >
                  <span className="truncate">{m.name}</span>
                  <span className="text-[#8e98a6]">
                    {m.width}×{m.height}
                  </span>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* Kiosk PIN Lock */}
        <section className="space-y-2.5">
          <div className="flex items-center gap-2 text-[11px] uppercase tracking-[0.16em] text-[#8e98a6] font-extrabold">
            <Shield className="w-3.5 h-3.5" />
            <span>Kiosk Mode (PIN Lock)</span>
          </div>
          {bootstrap.kiosk.locked ? (
            <button
              type="button"
              data-focusable="true"
              data-testid="quick-kiosk-unlock"
              onClick={() =>
                openPinModal({ mode: "unlock", reason: "Enter 4-symbol PIN to unlock Kiosk Mode" })
              }
              className="sbp-menu-item w-full flex items-center justify-center gap-2 py-2.5 bg-amber-500/20 border border-amber-400/50 text-amber-200 font-bold text-xs cursor-pointer"
            >
              <Unlock className="w-4 h-4" />
              <span>Unlock Kiosk Mode</span>
            </button>
          ) : (
            <button
              type="button"
              data-focusable="true"
              data-testid="quick-kiosk-lock"
              onClick={() => void kioskLock()}
              className="sbp-menu-item w-full flex items-center justify-center gap-2 py-2.5 bg-[#1a2029] hover:bg-white/10 text-white font-bold text-xs cursor-pointer"
            >
              <Lock className="w-4 h-4 text-[#66c0f4]" />
              <span>
                {bootstrap.kiosk.pin_configured ? "Lock Kiosk Mode" : "Set Kiosk PIN & Lock"}
              </span>
            </button>
          )}
        </section>

        {/* 2-Step Power Menu */}
        <section className="space-y-2.5 border-t border-white/10 pt-5">
          <div className="flex items-center gap-2 text-[11px] uppercase tracking-[0.16em] text-[#8e98a6] font-extrabold">
            <Power className="w-3.5 h-3.5" />
            <span>Power (2-Step Confirm)</span>
          </div>

          {pendingPower ? (
            <div
              data-testid="power-confirm-box"
              className="p-4 rounded-[3px] bg-rose-500/15 border border-rose-400/40 space-y-3"
            >
              <div className="text-xs font-bold text-rose-100">
                Confirm action: {pendingPower.replace("_", " ").toUpperCase()}?
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  data-focusable="true"
                  data-testid="power-confirm-yes"
                  onClick={() => {
                    const act = pendingPower;
                    setPendingPower(null);
                    void runPowerAction(act);
                  }}
                  className="sbp-btn flex-1 py-2 bg-rose-600 hover:bg-rose-500 text-white font-extrabold text-xs cursor-pointer"
                >
                  Confirm
                </button>
                <button
                  type="button"
                  data-focusable="true"
                  onClick={() => setPendingPower(null)}
                  className="sbp-btn flex-1 py-2 bg-[#2a323e] text-white text-xs font-bold cursor-pointer"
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
                  data-focusable="true"
                  data-testid={`power-btn-${p.id}`}
                  onClick={() => setPendingPower(p.id)}
                  className="sbp-menu-item py-2.5 bg-[#1a2029] hover:bg-rose-500/20 text-white text-xs font-bold cursor-pointer"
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
