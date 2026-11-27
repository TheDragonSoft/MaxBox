import React from "react";
import { useMegaBoxStore } from "./store/useMegaBoxStore";
import { api, isTauriRuntime } from "./ipc/client";
import { startInput, stopInput } from "./input/gamepad";
import { onInputAction, isTextEntryActive } from "./input/bus";
import { moveFocus, focusFirstIn } from "./input/focus";
import type { InputAction } from "./bindings";
import { TopStatusBar, BottomBar, Toast, cx } from "./components/kit";
import HomeView from "./views/HomeView";
import LibraryView from "./views/LibraryView";
import GameDetailsView from "./views/GameDetailsView";
import SettingsView from "./views/SettingsView";
import OnboardingWizard from "./views/OnboardingWizard";
import MainMenu from "./components/MainMenu";
import SearchOverlay from "./components/SearchOverlay";
import QuickAccess from "./components/QuickAccess";
import ProfilePanel from "./components/ProfilePanel";
import KioskPinModal from "./components/KioskPinModal";
import AddCustomGameModal from "./components/AddCustomGameModal";
import OnScreenKeyboard from "./components/OnScreenKeyboard";

/** Overlay back-stack order: last opened wins on BACK. */
const OVERLAY_STACK: Array<"kioskPin" | "addGame" | "osk" | "search" | "profile" | "quickAccess" | "mainMenu"> = [
  "kioskPin",
  "addGame",
  "osk",
  "search",
  "profile",
  "quickAccess",
  "mainMenu"];

function isOverlayOpen(value: unknown): boolean {
  return Boolean(value) && value !== null;
}

function closeAllOverlays(store: ReturnType<typeof useMegaBoxStore.getState>) {
  for (const key of OVERLAY_STACK) {
    if (isOverlayOpen(store.overlays[key])) store.closeOverlay(key);
  }
}

export default function App() {
  const booted = useMegaBoxStore((s) => s.booted);
  const bootError = useMegaBoxStore((s) => s.bootError);
  const route = useMegaBoxStore((s) => s.route);
  const overlays = useMegaBoxStore((s) => s.overlays);
  const toast = useMegaBoxStore((s) => s.toast);
  const sessionMessage = useMegaBoxStore((s) => s.sessionMessage);
  const bootApp = useMegaBoxStore((s) => s.bootApp);
  const openOverlay = useMegaBoxStore((s) => s.openOverlay);

  const topOverlay = React.useMemo(() => {
    for (const key of OVERLAY_STACK) {
      if (isOverlayOpen(overlays[key])) return key;
    }
    return null;
  }, [overlays]);

  // Boot once, then wire the dual-layer input engine.
  React.useEffect(() => {
    void bootApp();
    const rustBridge = isTauriRuntime()
      ? (cb: (action: InputAction) => void) => {
          // Rust daemon events arrive typed; the api layer wraps listen/unlisten.
          let unlisten: (() => void) | null = null;
          void api
            .onGamepadEvent((ev) => {
              if (ev.kind === "action") cb(ev.action);
            })
            .then((fn) => {
              unlisten = fn;
            });
          return () => {
            unlisten?.();
          };
        }
      : undefined;
    void startInput(rustBridge);
    return () => stopInput();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Central 10-foot action router: overlays first, then view navigation.
  React.useEffect(() => {
    return onInputAction((action) => {
      const store = useMegaBoxStore.getState();

      switch (action) {
        case "up":
        case "down":
        case "left":
        case "right": {
          if (isTextEntryActive()) return; // text inputs own arrows
          moveFocus(action);
          return;
        }
        case "confirm": {
          const el = document.activeElement;
          if (el instanceof HTMLElement && el.classList.contains("bp-focusable")) {
            el.click();
          }
          return;
        }
        case "back": {
          if (isTextEntryActive()) {
            (document.activeElement as HTMLElement).blur();
            return;
          }
          for (const key of OVERLAY_STACK) {
            if (isOverlayOpen(store.overlays[key])) {
              store.closeOverlay(key);
              return;
            }
          }
          if (store.route.view === "details" || store.route.view === "settings" || store.route.view === "library") {
            store.navigate("home");
          }
          return;
        }
        case "menu": {
          if (store.overlays.mainMenu) {
            store.closeOverlay("mainMenu");
          } else {
            closeAllOverlays(store);
            store.openOverlay("mainMenu");
          }
          return;
        }
        case "quick_access": {
          if (store.overlays.quickAccess) {
            store.closeOverlay("quickAccess");
          } else {
            closeAllOverlays(store);
            store.openOverlay("quickAccess");
          }
          return;
        }
        case "view_switch": {
          if (topOverlay) return;
          store.navigate(store.route.view === "library" ? "home" : "library");
          return;
        }
        case "page_prev":
        case "page_next": {
          if (topOverlay) return;
          const delta = action === "page_next" ? 1 : -1;
          if (store.route.view === "home") {
            const tabs = ["whats-new", "friends", "recommended"] as const;
            const idx = tabs.indexOf(store.homeTab);
            store.setHomeTab(tabs[(idx + delta + tabs.length) % tabs.length]);
          } else if (store.route.view === "library") {
            const tabs = ["all", "installed", "favorites", "collections", "custom", "emulated"] as const;
            const idx = tabs.indexOf(store.libraryTab);
            store.setLibraryTab(tabs[(idx + delta + tabs.length) % tabs.length]);
          }
          return;
        }
        default:
          return;
      }
    });
    // The router reads fresh state via getState(); topOverlay intentionally excluded.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // When the top overlay closes, hand focus back to the underlying view.
  const prevTop = React.useRef<string | null>(null);
  React.useEffect(() => {
    if (prevTop.current && !topOverlay) {
      const raf = requestAnimationFrame(() => focusFirstIn());
      prevTop.current = topOverlay;
      return () => cancelAnimationFrame(raf);
    }
    prevTop.current = topOverlay;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [topOverlay]);

  if (!booted) {
    return (
      <div className="bp-vignette flex h-full items-center justify-center">
        <div className="text-[18px] font-semibold text-bp-dim">Starting MegaBox…</div>
      </div>
    );
  }

  if (bootError) {
    return (
      <div className="bp-vignette flex h-full flex-col items-center justify-center gap-4">
        <div className="text-[20px] font-bold text-bp-red">MegaBox failed to start</div>
        <div className="max-w-[560px] text-center text-[15px] text-bp-dim">{bootError}</div>
      </div>
    );
  }

  const showView =
    route.view === "onboarding" ? (
      <OnboardingWizard />
    ) : route.view === "library" ? (
      <LibraryView />
    ) : route.view === "details" ? (
      <GameDetailsView />
    ) : route.view === "settings" ? (
      <SettingsView />
    ) : (
      <HomeView />
    );

  return (
    <div className="flex h-full flex-col">
      <TopStatusBar
        onOpenSearch={() => {
          closeAllOverlays(useMegaBoxStore.getState());
          openOverlay("search");
        }}
        onOpenQuickAccess={() => {
          closeAllOverlays(useMegaBoxStore.getState());
          openOverlay("quickAccess");
        }}
        onOpenProfile={() => {
          closeAllOverlays(useMegaBoxStore.getState());
          openOverlay("profile");
        }}
        userName="MegaBox"
        clock=""
      />
      <main className="relative min-h-0 flex-1">{showView}</main>
      <MainMenu />
      <SearchOverlay />
      <QuickAccess />
      <ProfilePanel />
      <OnScreenKeyboard />
      <AddCustomGameModal />
      <KioskPinModal />
      {toast ? <Toast message={toast.message} tone={toast.tone} /> : null}
      {sessionMessage ? (
        <div
          className={cx(
            "bp-pop fixed bottom-20 left-1/2 z-40 -translate-x-1/2 rounded-lg bg-bp-panel px-6 py-3 text-[14px] font-semibold text-bp-dim shadow-xl shadow-black/50",
          )}
        >
          {sessionMessage}
        </div>
      ) : null}
      {route.view !== "onboarding" ? (
        <BottomBar
          onMenu={() => {
            closeAllOverlays(useMegaBoxStore.getState());
            openOverlay("mainMenu");
          }}
        />
      ) : null}
    </div>
  );
}
