/**
 * Left slide-over main menu: primary navigation + honest placeholders for
 * features MegaBox does not ship yet.
 */
import React from "react";
import { useMegaBoxStore } from "../store/useMegaBoxStore";
import { cx } from "./kit";
import { Icon, type IconName } from "./icons";
import { focusFirstIn } from "../input/focus";

interface MenuEntry {
  key: string;
  label: string;
  icon: IconName;
  disabled?: boolean;
  disabledNote?: string;
  onClick?: () => void;
  testId: string;
}

export default function MainMenu() {
  const open = useMegaBoxStore((s) => s.overlays.mainMenu);
  const kioskLocked = useMegaBoxStore((s) => s.kiosk.locked);
  const navigate = useMegaBoxStore((s) => s.navigate);
  const openOverlay = useMegaBoxStore((s) => s.openOverlay);
  const closeOverlay = useMegaBoxStore((s) => s.closeOverlay);
  const showToast = useMegaBoxStore((s) => s.showToast);

  const go = (view: "home" | "library" | "settings") => {
    closeOverlay("mainMenu");
    navigate(view);
  };

  const disabled = (note: string) => () => showToast(note, "info");

  const entries: MenuEntry[] = [
    { key: "home", label: "Home", icon: "home", testId: "menu-open-home", onClick: () => go("home") },
    { key: "library", label: "Library", icon: "library", testId: "menu-open-library", onClick: () => go("library") },
    { key: "store", label: "Store", icon: "store", testId: "menu-open-store", disabled: true, disabledNote: "The store is not part of MegaBox.", onClick: disabled("The store is not part of MegaBox.") },
    { key: "friends", label: "Friends & Chat", icon: "users", testId: "menu-open-friends", disabled: true, disabledNote: "Friends & Chat is not part of MegaBox yet.", onClick: disabled("Friends & Chat is not part of MegaBox yet.") },
    { key: "media", label: "Media", icon: "image", testId: "menu-open-media", disabled: true, disabledNote: "Media sharing is not part of MegaBox yet.", onClick: disabled("Media sharing is not part of MegaBox yet.") },
    { key: "downloads", label: "Downloads", icon: "download", testId: "menu-open-downloads", disabled: true, disabledNote: "Downloads live in Settings → System → Rescan Library.", onClick: disabled("Downloads live in Settings → System → Rescan Library.") },
    { key: "settings", label: "Settings", icon: "settings", testId: "menu-open-settings", onClick: () => go("settings") },
  ];

  React.useEffect(() => {
    if (!open) return;
    const raf = requestAnimationFrame(() => focusFirstIn());
    return () => cancelAnimationFrame(raf);
  }, [open]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-40 flex" data-testid="left-main-menu-root">
      <button
        type="button"
        aria-label="Close menu"
        onClick={() => closeOverlay("mainMenu")}
        className="bp-fadein absolute inset-0 cursor-default bg-black/50 backdrop-blur-[6px]"
      />
      <div
        data-testid="left-main-menu"
        data-focus-scope="true"
        className="bp-pop relative flex w-[340px] flex-col bg-bp-raised/95 shadow-2xl shadow-black/60 backdrop-blur-md"
      >
        <div className="flex items-center px-8 pt-16 pb-4">
          {kioskLocked ? (
            <span className="inline-flex items-center gap-2 rounded-md bg-bp-red/20 px-3 py-1 text-[13px] font-bold text-bp-red">
              <Icon name="lock" size={14} />
              Kiosk Mode
            </span>
          ) : null}
        </div>
        <nav className="flex flex-1 flex-col py-2">
          {entries.map((entry) => (
            <button
              key={entry.key}
              type="button"
              data-testid={entry.testId}
              onClick={entry.onClick}
              className={cx(
                "bp-focusable bp-focus-plain relative flex items-center gap-4 px-8 py-5 text-left text-[19px] font-medium focus:bg-bp-hover",
                entry.disabled ? "text-bp-faint" : "text-bp-text",
              )}
            >
              <Icon name={entry.icon} size={22} />
              <span className="flex flex-col">
                {entry.label}
                {entry.disabledNote ? (
                  <span className="text-[12px] text-bp-faint">{entry.disabledNote}</span>
                ) : null}
              </span>
            </button>
          ))}
          <button
            type="button"
            data-testid="power-menu-btn"
            onClick={() => {
              closeOverlay("mainMenu");
              openOverlay("quickAccess");
            }}
            className="bp-focusable bp-focus-plain relative flex items-center gap-4 px-8 py-5 text-left text-[19px] font-medium text-bp-text focus:bg-bp-hover"
          >
            <Icon name="power" size={22} />
            Power
          </button>
        </nav>
      </div>
    </div>
  );
}
