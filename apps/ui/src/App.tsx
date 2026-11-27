import React from "react";
import { useMaxBoxStore } from "./store/useMaxBoxStore";
import { api, isTauriRuntime } from "./ipc/client";
import { startInput, stopInput } from "./input/gamepad";
import { onInputAction, isTextEntryActive } from "./input/bus";
import { attractJustDismissed } from "./input/useAttractMode";
import { moveFocus, focusFirstIn } from "./input/focus";
import { useAttractMode } from "./input/useAttractMode";
import { playBack, playBoot, playConfirm, playNav } from "./audio/sfx";
import type { InputAction } from "./bindings";
import { TopStatusBar, BottomBar, Toast, cx } from "./components/kit";
import AttractModeView from "./views/AttractModeView";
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

function closeAllOverlays(store: ReturnType<typeof useMaxBoxStore.getState>) {
  for (const key of OVERLAY_STACK) {
    if (isOverlayOpen(store.overlays[key])) store.closeOverlay(key);
  }
}

export default function App() {
  const booted = useMaxBoxStore((s) => s.booted);
  const bootError = useMaxBoxStore((s) => s.bootError);
  const route = useMaxBoxStore((s) => s.route);
  const overlays = useMaxBoxStore((s) => s.overlays);
  const toast = useMaxBoxStore((s) => s.toast);
  const sessionMessage = useMaxBoxStore((s) => s.sessionMessage);
  const bootApp = useMaxBoxStore((s) => s.bootApp);
  const openOverlay = useMaxBoxStore((s) => s.openOverlay);
  const config = useMaxBoxStore((s) => s.config);
  const attract = useAttractMode(config?.attract_mode_enabled ?? true);

  const topOverlay = React.useMemo(() => {
    for (const key of OVERLAY_STACK) {
      if (isOverlayOpen(overlays[key])) return key;
    }
    return null;
  }, [overlays]);

  // Boot sound once the shell is ready (plays only if a gesture unlocked audio).
  const bootSoundPlayed = React.useRef(false);
  React.useEffect(() => {
    if (booted && !bootSoundPlayed.current) {
      bootSoundPlayed.current = true;
      playBoot();
    }
  }, [booted]);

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
      // The input that just dismissed the attract showcase must not also act
      // (e.g. confirm on a focused PLAY button would launch a game).
      if (attractJustDismissed()) return;
      const store = useMaxBoxStore.getState();

      switch (action) {
        case "up":
        case "down":
        case "left":
        case "right": {
          if (isTextEntryActive()) return; // text inputs own arrows
          playNav();
          moveFocus(action);
          return;
        }
        case "confirm": {
          playConfirm();
          const el = document.activeElement;
          if (el instanceof HTMLElement && el.classList.contains("bp-focusable")) {
            el.click();
          }
          return;
        }
        case "back": {
          playBack();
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
      <div className="bp-vignette flex h-full flex-col items-center justify-center gap-6">
        <div className="flex items-center gap-4">
          <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-[#8fe000] to-[#3f8f00] text-[#0c1216]">
            <svg viewBox="0 0 24 24" width="34" height="34" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M7.2 7h9.6a4.8 4.8 0 0 1 4.7 5.7l-.7 3.4a2.4 2.4 0 0 1-4.3.9L14.6 15H9.4l-1.9 2a2.4 2.4 0 0 1-4.3-.9l-.7-3.4A4.8 4.8 0 0 1 7.2 7Z" />
              <path d="M8.2 10v2.6M6.9 11.3h2.6" />
              <circle cx="15.4" cy="10.4" r="0.9" fill="currentColor" stroke="none" />
              <circle cx="17.6" cy="12.4" r="0.9" fill="currentColor" stroke="none" />
            </svg>
          </span>
          <span className="text-[34px] font-black tracking-wide text-bp-text">
            MAX<span className="text-bp-green">BOX</span>
          </span>
        </div>
        <div className="h-1.5 w-56 overflow-hidden rounded-full bg-bp-line">
          <div className="bp-boot-bar h-full w-1/3 rounded-full bg-bp-green" />
        </div>
        <div className="text-[15px] font-semibold text-bp-dim">Starting MaxBox…</div>
      </div>
    );
  }

  if (bootError) {
    return (
      <div className="bp-vignette flex h-full flex-col items-center justify-center gap-4">
        <div className="text-[20px] font-bold text-bp-red">MaxBox failed to start</div>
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
          closeAllOverlays(useMaxBoxStore.getState());
          openOverlay("search");
        }}
        onOpenQuickAccess={() => {
          closeAllOverlays(useMaxBoxStore.getState());
          openOverlay("quickAccess");
        }}
        onOpenProfile={() => {
          closeAllOverlays(useMaxBoxStore.getState());
          openOverlay("profile");
        }}
        userName="MaxBox"
        clock=""
      />
      <main key={`${route.view}:${route.gameId ?? ""}`} className="bp-view-swap relative min-h-0 flex-1">
        {showView}
      </main>
      <MainMenu />
      <SearchOverlay />
      <QuickAccess />
      <ProfilePanel />
      <OnScreenKeyboard />
      <AddCustomGameModal />
      <KioskPinModal />
      {attract ? <AttractModeView /> : null}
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
            closeAllOverlays(useMaxBoxStore.getState());
            openOverlay("mainMenu");
          }}
        />
      ) : null}
    </div>
  );
}
