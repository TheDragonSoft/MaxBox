/**
 * Profile / device quick panel opened from the status-bar avatar.
 */
import React from "react";
import { api } from "../ipc/client";
import { useMegaBoxStore } from "../store/useMegaBoxStore";
import { Modal, cx } from "./kit";
import { Icon } from "./icons";

export default function ProfilePanel() {
  const open = useMegaBoxStore((s) => s.overlays.profile);
  const boot = useMegaBoxStore((s) => s.boot);
  const kiosk = useMegaBoxStore((s) => s.kiosk);
  const navigate = useMegaBoxStore((s) => s.navigate);
  const closeOverlay = useMegaBoxStore((s) => s.closeOverlay);
  const openOverlay = useMegaBoxStore((s) => s.openOverlay);
  const showToast = useMegaBoxStore((s) => s.showToast);

  const [checking, setChecking] = React.useState(false);

  if (!open) return null;

  const checkForUpdate = async () => {
    setChecking(true);
    try {
      const result = await api.checkForUpdate();
      showToast(
        result.update_available
          ? `Update available: v${result.latest_version}`
          : `You are on the latest version (v${result.current_version})`,
        result.update_available ? "success" : "info",
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), "error");
    } finally {
      setChecking(false);
    }
  };

  return (
    <Modal testId="profile-panel" widthClass="w-[1200px]" onClose={() => closeOverlay("profile")}>
      <div className="flex items-center gap-5 rounded-lg bg-bp-panel px-6 py-6">
        <span className="flex h-20 w-20 items-center justify-center overflow-hidden rounded-md border-2 border-bp-blue bg-bp-raised text-[30px] font-black">
          M
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-[26px] font-bold text-bp-blue">MegaBox Console</div>
          <div className="mt-0.5 flex items-center gap-2 text-[15px] text-bp-blue">
            <span className="h-2 w-2 rounded-full bg-bp-green" />
            Online
            <span className="ml-2 rounded bg-bp-raised px-2 py-0.5 text-[12px] font-semibold text-bp-dim">
              v{boot?.version ?? "?"}
            </span>
          </div>
        </div>
        {kiosk.locked ? (
          <span className="inline-flex items-center gap-2 rounded-md bg-bp-red/20 px-3 py-1.5 text-[13px] font-bold text-bp-red">
            <Icon name="lock" size={14} />
            Kiosk locked
          </span>
        ) : (
          <button
            type="button"
            data-testid="profile-open-settings"
            onClick={() => {
              closeOverlay("profile");
              navigate("settings");
            }}
            className="bp-focusable bp-focus-square relative min-w-[300px] rounded-md bg-bp-focus px-8 py-4 text-[16px] font-semibold text-[#10161c]"
          >
            Open Settings
          </button>
        )}
      </div>

      <div className="mt-5 flex flex-col gap-3">
        <PanelRow
          icon="bell"
          title="Notifications & Power"
          subtitle="Opens the right quick-access panel"
          testId="profile-open-quick-access"
          onClick={() => {
            closeOverlay("profile");
            openOverlay("quickAccess");
          }}
        />
        <PanelRow
          icon="refresh"
          title="Check for Update"
          subtitle={checking ? "Checking…" : "Compare this install against the latest release"}
          testId="profile-check-update"
          onClick={() => void checkForUpdate()}
        />
        <div className="rounded-md bg-bp-panel px-6 py-4 text-[14px] text-bp-faint">
          Sign-in is not part of MegaBox — everything runs locally against your own library.
        </div>
      </div>
    </Modal>
  );
}

function PanelRow({
  icon,
  title,
  subtitle,
  testId,
  onClick,
}: {
  icon: "settings" | "bell" | "refresh";
  title: string;
  subtitle: string;
  testId: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      data-testid={testId}
      onClick={onClick}
      className={cx(
        "bp-focusable bp-focus-square relative flex w-full items-center gap-4 rounded-md bg-bp-panel px-6 py-4 text-left hover:bg-bp-hover",
      )}
    >
      <Icon name={icon} size={20} />
      <span>
        <span className="block text-[16px] font-semibold text-bp-text">{title}</span>
        <span className="block text-[13px] text-bp-faint">{subtitle}</span>
      </span>
    </button>
  );
}
