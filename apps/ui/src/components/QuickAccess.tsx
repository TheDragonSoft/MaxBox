/**
 * Right quick-access slide-over: notifications, volume, power (with
 * in-panel confirm) and Kiosk Mode controls.
 */
import React from "react";
import { api } from "../ipc/client";
import type { PowerAction, VolumeState } from "../bindings";
import { useMegaBoxStore } from "../store/useMegaBoxStore";
import { BpButton, BpToggle, cx } from "./kit";
import { getSfxSettings, setSfxEnabled, setSfxVolume } from "../audio/sfx";
import { Icon, type IconName } from "./icons";
import { focusFirstIn } from "../input/focus";

const POWER_ACTIONS: Array<{ action: PowerAction; label: string; testId: string; icon: IconName }> = [
  { action: "sleep", label: "Sleep", testId: "power-btn-sleep", icon: "power" },
  { action: "restart", label: "Restart", testId: "power-btn-restart", icon: "refresh" },
  { action: "shutdown", label: "Shut Down", testId: "power-btn-shutdown", icon: "power" },
  { action: "exit_app", label: "Exit MegaBox", testId: "power-btn-exit", icon: "close" },
];

export default function QuickAccess() {
  const open = useMegaBoxStore((s) => s.overlays.quickAccess);
  const kiosk = useMegaBoxStore((s) => s.kiosk);
  const sessionMessage = useMegaBoxStore((s) => s.sessionMessage);
  const applyKioskStatus = useMegaBoxStore((s) => s.applyKioskStatus);
  const showToast = useMegaBoxStore((s) => s.showToast);
  const closeOverlay = useMegaBoxStore((s) => s.closeOverlay);
  const navigate = useMegaBoxStore((s) => s.navigate);

  const [volume, setVolume] = React.useState<VolumeState | null>(null);
  const [confirmAction, setConfirmAction] = React.useState<PowerAction | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [sfx, setSfxState] = React.useState(getSfxSettings());

  React.useEffect(() => {
    if (!open) {
      setConfirmAction(null);
      return;
    }
    const raf = requestAnimationFrame(() => focusFirstIn());
    void api
      .getMasterVolume()
      .then(setVolume)
      .catch(() => setVolume({ level: null, muted: false, supported: false }));
    return () => cancelAnimationFrame(raf);
  }, [open]);

  if (!open) return null;

  const runPower = async (action: PowerAction) => {
    setBusy(true);
    try {
      await api.powerAction(action);
      showToast(`${labelFor(action)} sent`, "info");
      setConfirmAction(null);
      closeOverlay("quickAccess");
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), "error");
    } finally {
      setBusy(false);
    }
  };

  const setKioskPin = () => {
    // Sanctioned escape hatch: kioskPin carries a payload, not a boolean.
    useMegaBoxStore.setState((s) => ({
      overlays: { ...s.overlays, quickAccess: false, kioskPin: { purpose: "set" } },
    }));
  };

  const unlockKiosk = () => {
    useMegaBoxStore.setState((s) => ({
      overlays: { ...s.overlays, quickAccess: false, kioskPin: { purpose: "unlock" } },
    }));
  };

  const lockKiosk = async () => {
    setBusy(true);
    try {
      const status = await api.kioskLock();
      applyKioskStatus(status);
      showToast("Kiosk Mode locked", "success");
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-40" data-testid="quick-access-root">
      <button
        type="button"
        aria-label="Close quick access"
        onClick={() => closeOverlay("quickAccess")}
        className="bp-fadein absolute inset-0 cursor-default bg-black/50 backdrop-blur-[6px]"
      />
      <div
        data-testid="right-quick-access"
        data-focus-scope="true"
        className="bp-pop absolute inset-y-0 right-0 w-[420px] overflow-y-auto bp-scroll bg-bp-raised/95 px-6 py-8 shadow-2xl shadow-black/60 backdrop-blur-md"
      >
        {confirmAction ? (
          <div data-testid="power-confirm-box" className="rounded-lg bg-bp-panel p-6 text-center">
            <div className="text-[18px] font-bold text-bp-text">{labelFor(confirmAction)} MegaBox?</div>
            <div className="mt-1 text-[14px] text-bp-faint">
              {confirmAction === "exit_app"
                ? "The console UI will close."
                : "Make sure nothing important is running."}
            </div>
            <div className="mt-5 flex justify-center gap-3">
              <BpButton tone="danger" disabled={busy} onClick={() => void runPower(confirmAction)}>
                CONFIRM
              </BpButton>
              <BpButton tone="ghost" disabled={busy} onClick={() => setConfirmAction(null)}>
                Cancel
              </BpButton>
            </div>
          </div>
        ) : (
          <section aria-label="Power">
            <SectionTitle icon="power" title="Power" />
            <div className="mt-2 flex flex-col gap-2">
              {POWER_ACTIONS.map((entry) => (
                <button
                  key={entry.action}
                  type="button"
                  data-testid={entry.testId}
                  disabled={busy}
                  onClick={() => setConfirmAction(entry.action)}
                  className="bp-focusable bp-focus-square relative flex items-center gap-3 rounded-md px-4 py-3 text-left text-[16px] font-semibold text-bp-text hover:bg-white/5"
                >
                  <Icon name={entry.icon} size={18} />
                  {entry.label}
                </button>
              ))}
            </div>
          </section>
        )}

        <section aria-label="Volume" className="mt-8">
          <SectionTitle icon="volume" title="Volume" />
          {volume && volume.supported ? (
            <div className="mt-2 flex items-center gap-4 rounded-md bg-bp-panel px-4 py-3">
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round((volume.level ?? 0) * 100)}
                onChange={(e) => {
                  const level = Number(e.target.value) / 100;
                  setVolume({ ...volume, level });
                  void api.setMasterVolume(level, volume.muted).then(setVolume).catch(() => undefined);
                }}
                className="bp-focusable bp-focus-square h-1.5 flex-1 cursor-pointer appearance-none rounded-full bg-bp-line accent-bp-blue"
                aria-label="Master volume"
              />
              <BpToggle
                checked={volume.muted}
                testId="mute-toggle"
                onChange={(muted) => {
                  void api
                    .setMasterVolume(volume.level ?? 0.5, muted)
                    .then(setVolume)
                    .catch(() => undefined);
                }}
              />
            </div>
          ) : (
            <p className="mt-2 text-[14px] text-bp-faint">Master volume control is unavailable on this system.</p>
          )}
        </section>

        <section aria-label="Interface Sounds" className="mt-8">
          <SectionTitle icon="volume" title="Interface Sounds" />
          <div className="mt-2 rounded-md bg-bp-panel px-4 py-3">
            <div className="flex items-center justify-between gap-3">
              <span className="text-[14px] font-semibold text-bp-text">Navigation sounds</span>
              <BpToggle
                checked={sfx.enabled}
                testId="sfx-toggle"
                onChange={(enabled) => {
                  setSfxEnabled(enabled);
                  setSfxState(getSfxSettings());
                }}
              />
            </div>
            {sfx.enabled ? (
              <div className="mt-3 flex items-center gap-3">
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(sfx.volume * 100)}
                  aria-label="Interface sound volume"
                  onChange={(e) => {
                    setSfxVolume(Number(e.target.value) / 100);
                    setSfxState(getSfxSettings());
                  }}
                  className="bp-focusable bp-focus-square h-1.5 flex-1 cursor-pointer appearance-none rounded-full bg-bp-line accent-bp-blue"
                />
                <span className="w-10 text-right text-[13px] font-semibold text-bp-dim">
                  {Math.round(sfx.volume * 100)}
                </span>
              </div>
            ) : null}
          </div>
        </section>

        <section aria-label="Notifications" className="mt-8">
          <SectionTitle icon="bell" title="Notifications" />
          <div className="mt-2 rounded-md bg-bp-panel px-4 py-3 text-[14px] text-bp-dim">
            {sessionMessage ?? "No new notifications."}
          </div>
        </section>

        <section aria-label="Kiosk Mode" className="mt-8">
          <SectionTitle icon="shield" title="Kiosk Mode" />
          <div className="mt-2 rounded-md bg-bp-panel px-4 py-3">
            {kiosk.locked ? (
              <div className="flex items-center justify-between gap-3">
                <span
                  data-testid="kiosk-locked-badge"
                  className="inline-flex items-center gap-2 rounded-md bg-bp-red/20 px-3 py-1.5 text-[13px] font-bold text-bp-red"
                >
                  <Icon name="lock" size={14} />
                  KIOSK MODE ACTIVE
                </span>
                <BpButton testId="quick-kiosk-unlock" onClick={unlockKiosk} className="px-4 py-2 text-[14px]">
                  UNLOCK
                </BpButton>
              </div>
            ) : kiosk.pin_configured ? (
              <div className="flex items-center justify-between gap-3">
                <span className="text-[14px] text-bp-dim">PIN configured — lock the console for public use.</span>
                <BpButton
                  testId="quick-kiosk-lock"
                  disabled={busy}
                  onClick={() => void lockKiosk()}
                  className="px-4 py-2 text-[14px]"
                >
                  LOCK KIOSK MODE
                </BpButton>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-3">
                <span className="text-[14px] text-bp-dim">Set a 4-symbol PIN to lock the console.</span>
                <BpButton testId="quick-kiosk-set" onClick={setKioskPin} className="px-4 py-2 text-[14px]">
                  SET KIOSK PIN
                </BpButton>
              </div>
            )}
          </div>
        </section>

        <section aria-label="Shortcuts" className="mt-8 mb-6">
          <SectionTitle icon="settings" title="Shortcuts" />
          <button
            type="button"
            data-testid="quick-open-settings"
            onClick={() => {
              closeOverlay("quickAccess");
              navigate("settings");
            }}
            className={cx(
              "bp-focusable bp-focus-square relative mt-2 flex w-full items-center gap-3 rounded-md px-4 py-3 text-left text-[16px] font-semibold text-bp-text hover:bg-white/5",
            )}
          >
            <Icon name="settings" size={18} />
            Open Settings
          </button>
        </section>
      </div>
    </div>
  );
}

function SectionTitle({ icon, title }: { icon: IconName; title: string }) {
  return (
    <h3 className="flex items-center gap-2 text-[13px] font-bold bp-caps text-bp-faint">
      <Icon name={icon} size={16} />
      {title}
    </h3>
  );
}

function labelFor(action: PowerAction): string {
  switch (action) {
    case "sleep":
      return "Sleep";
    case "restart":
      return "Restart";
    case "shutdown":
      return "Shut down";
    case "exit_app":
      return "Exit";
  }
}
