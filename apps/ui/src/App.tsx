import { useCallback, useEffect, useState } from "react";
import { Gamepad2, Lock, Menu, Plus, Search, Sliders } from "lucide-react";
import type { ControllerFamily, InputAction } from "./bindings";
import { AddCustomGameModal } from "./components/AddCustomGameModal";
import { GlyphPrompt } from "./components/GlyphIcon";
import { KioskPinModal } from "./components/KioskPinModal";
import { LeftMainMenu } from "./components/LeftMainMenu";
import { OnScreenKeyboard } from "./components/OnScreenKeyboard";
import { RightQuickAccess } from "./components/RightQuickAccess";
import {
  activateFocusedElement,
  ensureScopeFocus,
  moveSpatialFocus,
} from "./input/spatialNav";
import { claimInputAction, useHtml5GamepadPoller } from "./input/useGamepadPoller";
import { api } from "./ipc/client";
import { useMegaBoxStore } from "./store/useMegaBoxStore";
import { GameDetailsView } from "./views/GameDetailsView";
import { HomeHub } from "./views/HomeHub";
import { LibraryView } from "./views/LibraryView";
import { OnboardingWizard } from "./views/OnboardingWizard";
import { SettingsView } from "./views/SettingsView";

function formatClock(): string {
  return new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export function App() {
  const init = useMegaBoxStore((s) => s.init);
  const loading = useMegaBoxStore((s) => s.loading);
  const bootstrap = useMegaBoxStore((s) => s.bootstrap);
  const activeTab = useMegaBoxStore((s) => s.activeTab);
  const showDetails = useMegaBoxStore((s) => s.showDetails);
  const showSettings = useMegaBoxStore((s) => s.showSettings);
  const showAddGame = useMegaBoxStore((s) => s.showAddGame);
  const showOsk = useMegaBoxStore((s) => s.showOsk);
  const showOnboarding = useMegaBoxStore((s) => s.showOnboarding);
  const showLeftMenu = useMegaBoxStore((s) => s.showLeftMenu);
  const showQuickAccess = useMegaBoxStore((s) => s.showQuickAccess);
  const pinModal = useMegaBoxStore((s) => s.pinModal);
  const searchQuery = useMegaBoxStore((s) => s.searchQuery);
  const sessionState = useMegaBoxStore((s) => s.sessionState);
  const connectedControllerName = useMegaBoxStore((s) => s.connectedControllerName);
  const toast = useMegaBoxStore((s) => s.toast);

  const setTab = useMegaBoxStore((s) => s.setTab);
  const setShowOsk = useMegaBoxStore((s) => s.setShowOsk);
  const setShowAddGame = useMegaBoxStore((s) => s.setShowAddGame);
  const setSearchQuery = useMegaBoxStore((s) => s.setSearchQuery);
  const setShowLeftMenu = useMegaBoxStore((s) => s.setShowLeftMenu);
  const setShowQuickAccess = useMegaBoxStore((s) => s.setShowQuickAccess);
  const openPinModal = useMegaBoxStore((s) => s.openPinModal);
  const kioskSetPin = useMegaBoxStore((s) => s.kioskSetPin);
  const kioskUnlock = useMegaBoxStore((s) => s.kioskUnlock);

  const [clock, setClock] = useState(formatClock);

  useEffect(() => {
    void init();
    const timer = window.setInterval(() => setClock(formatClock()), 30_000);
    return () => window.clearInterval(timer);
  }, [init]);

  // Unified 10-foot action dispatcher shared by Rust XInput, HTML5 Gamepad API, and Keyboard
  const dispatchInputAction = useCallback((action: InputAction, family: ControllerFamily) => {
    const store = useMegaBoxStore.getState();
    store.setGlyphFamily(family);

    switch (action) {
      case "up":
      case "down":
      case "left":
      case "right":
        moveSpatialFocus(action);
        break;
      case "confirm":
        activateFocusedElement();
        break;
      case "back":
        if (store.pinModal) store.openPinModal(null);
        else if (store.showOsk) store.setShowOsk(false);
        else if (store.showAddGame) store.setShowAddGame(false);
        else if (store.showQuickAccess) store.setShowQuickAccess(false);
        else if (store.showLeftMenu) store.setShowLeftMenu(false);
        else if (store.showSettings) store.closeSettings();
        else if (store.showDetails) store.closeGameDetails();
        else if (store.activeTab !== "home") store.setTab("home");
        break;
      case "menu":
        store.setShowLeftMenu(!store.showLeftMenu);
        break;
      case "quick_access":
        store.setShowQuickAccess(!store.showQuickAccess);
        break;
      case "view_switch":
        store.setShowOsk(!store.showOsk);
        break;
      case "favorite":
        if (store.selectedGameId && !store.showAddGame && !store.showSettings) {
          void store.toggleFavorite(store.selectedGameId);
        }
        break;
      case "page_prev":
        if (store.showDetails || store.showAddGame || store.showSettings || store.showOsk) break;
        if (store.activeTab === "library") {
          void store.cycleLibraryTab(-1);
        } else {
          store.setTab("library");
        }
        break;
      case "page_next":
        if (store.showDetails || store.showAddGame || store.showSettings || store.showOsk) break;
        if (store.activeTab === "library") {
          void store.cycleLibraryTab(1);
        } else {
          store.setTab("library");
        }
        break;
      case "guide_chord":
        store.setShowLeftMenu(true);
        break;
    }
  }, []);

  // Layer 1: HTML5 Gamepad API 60fps poller (works natively in Windows WebView2 & browsers)
  useHtml5GamepadPoller(
    sessionState.status !== "running",
    dispatchInputAction,
    useCallback((family: ControllerFamily, name: string) => {
      useMegaBoxStore.getState().setGlyphFamily(family, name);
    }, []),
  );

  // Layer 2: Rust native XInput gamepad events + launch session state
  useEffect(() => {
    let unlistenGamepad: (() => void) | null = null;
    let unlistenSession: (() => void) | null = null;

    void api
      .onGamepadEvent((ev) => {
        const store = useMegaBoxStore.getState();
        if (ev.kind === "controller_changed") {
          store.setGlyphFamily(ev.family, ev.name);
          return;
        }
        if (ev.kind === "action") {
          if (claimInputAction(ev.action)) {
            dispatchInputAction(ev.action, ev.family);
          }
        }
      })
      .then((fn) => {
        unlistenGamepad = fn;
      });

    void api
      .onSessionState((ev) => {
        useMegaBoxStore.getState().setSessionState(ev);
      })
      .then((fn) => {
        unlistenSession = fn;
      });

    return () => {
      unlistenGamepad?.();
      unlistenSession?.();
    };
  }, [dispatchInputAction]);

  // Layer 3: Keyboard 10-foot navigation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inTextInput =
        target &&
        ((target.tagName === "INPUT" && (target as HTMLInputElement).type !== "range") ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT");

      const store = useMegaBoxStore.getState();
      if (store.glyphFamily !== "keyboard_mouse") {
        store.setGlyphFamily("keyboard_mouse");
      }

      if (e.key === "Escape") {
        e.preventDefault();
        dispatchInputAction("back", "keyboard_mouse");
        return;
      }
      if (inTextInput) return;

      if (e.key === "ArrowUp") {
        e.preventDefault();
        moveSpatialFocus("up");
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        moveSpatialFocus("down");
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        moveSpatialFocus("left");
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        moveSpatialFocus("right");
      } else if (e.key === "Enter" || e.key === " ") {
        const active = document.activeElement as HTMLElement | null;
        if (!active || active === document.body) {
          e.preventDefault();
          activateFocusedElement();
        }
      } else if (e.key === "f" || e.key === "F") {
        dispatchInputAction("favorite", "keyboard_mouse");
      } else if (e.key === "q" || e.key === "Q") {
        dispatchInputAction("quick_access", "keyboard_mouse");
      } else if (e.key === "m" || e.key === "M") {
        dispatchInputAction("menu", "keyboard_mouse");
      } else if (e.key === "/") {
        e.preventDefault();
        store.setShowOsk(true);
      } else if (e.key === "[") {
        dispatchInputAction("page_prev", "keyboard_mouse");
      } else if (e.key === "]") {
        dispatchInputAction("page_next", "keyboard_mouse");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [dispatchInputAction]);

  // Automatically restore crisp focus whenever the active screen, drawer, or modal changes
  useEffect(() => {
    if (loading) return;
    const raf = window.requestAnimationFrame(() => {
      ensureScopeFocus(true);
    });
    return () => window.cancelAnimationFrame(raf);
  }, [
    loading,
    activeTab,
    showDetails,
    showLeftMenu,
    showQuickAccess,
    showSettings,
    showAddGame,
    showOsk,
    showOnboarding,
    pinModal,
  ]);

  if (loading) {
    return (
      <div className="h-full flex items-center justify-center bg-[#0e141b] text-sm font-bold tracking-wider uppercase text-[#8e98a6]">
        Starting MegaBox...
      </div>
    );
  }

  return (
    <div
      data-focus-scope="main"
      className="h-full flex flex-col bg-[#0e141b] text-[#f3f5f8]"
    >
      {/* Slim Steam Big Picture Top Bar */}
      <header className="h-14 px-10 flex items-center justify-between bg-[#0e141b]/85 border-b border-white/8 backdrop-blur-md z-30 shrink-0">
        <div className="flex items-center gap-6">
          <button
            type="button"
            data-focusable="true"
            data-focus-row="topbar"
            data-testid="open-left-menu-btn"
            onClick={() => setShowLeftMenu(true)}
            className="sbp-btn inline-flex items-center gap-2 px-3 py-1.5 bg-[#1b232e] hover:bg-[#263140] text-sm font-extrabold text-white cursor-pointer"
          >
            <Menu className="w-4 h-4 text-[#1a9fff]" />
            <span>MegaBox</span>
          </button>

          <nav className="flex items-center gap-1" aria-label="Primary">
            {(
              [
                { id: "home", label: "Home" },
                { id: "library", label: "Library" },
              ] as const
            ).map((tab) => {
              const active = activeTab === tab.id && !showDetails;
              return (
                <button
                  key={tab.id}
                  type="button"
                  data-focusable="true"
                  data-focus-row="topbar"
                  data-testid={`nav-tab-${tab.id}`}
                  onClick={() => setTab(tab.id)}
                  className={`sbp-btn relative px-4 py-2 text-sm font-bold transition-colors cursor-pointer ${
                    active ? "text-white" : "text-[#8e98a6] hover:text-white"
                  }`}
                >
                  <span>{tab.label}</span>
                  {active && (
                    <span className="absolute inset-x-3 bottom-0 h-[2.5px] bg-[#1a9fff] rounded-t" />
                  )}
                </button>
              );
            })}
          </nav>

          <button
            type="button"
            data-focusable="true"
            data-focus-row="topbar"
            data-testid="topbar-add-game-btn"
            onClick={() => setShowAddGame(true)}
            className="sbp-btn inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#232b36] hover:bg-[#2e3847] text-xs font-bold text-[#d4dce6] hover:text-white cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 text-[#59bf40]" />
            <span>Add Game</span>
          </button>
        </div>

        <div className="flex items-center gap-3">
          {bootstrap?.kiosk.locked && (
            <button
              type="button"
              data-focusable="true"
              data-focus-row="topbar"
              data-testid="kiosk-locked-badge"
              onClick={() =>
                openPinModal({ mode: "unlock", reason: "Unlock Kiosk Mode" })
              }
              className="sbp-btn inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-500/20 border border-amber-400/40 text-amber-200 text-xs font-bold cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>Kiosk Locked</span>
            </button>
          )}

          <button
            type="button"
            data-focusable="true"
            data-focus-row="topbar"
            data-testid="open-osk-btn"
            onClick={() => setShowOsk(true)}
            className="sbp-btn inline-flex items-center gap-2 px-3.5 py-1.5 bg-[#1b232e] hover:bg-[#263140] text-xs font-semibold text-[#b8c2ce] hover:text-white min-w-[180px] cursor-pointer"
          >
            <Search className="w-3.5 h-3.5 text-[#66c0f4]" />
            <span className="truncate">{searchQuery || "Search..."}</span>
          </button>

          {connectedControllerName && (
            <span
              data-testid="controller-connected-badge"
              title={connectedControllerName}
              className="hidden xl:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[3px] bg-emerald-500/15 text-emerald-300 text-[11px] font-bold"
            >
              <Gamepad2 className="w-3.5 h-3.5" />
              <span>Controller Ready</span>
            </span>
          )}

          <span className="text-xs font-bold text-[#b8c2ce] tabular-nums px-1">{clock}</span>

          <button
            type="button"
            data-focusable="true"
            data-focus-row="topbar"
            data-testid="open-quick-access-btn"
            onClick={() => setShowQuickAccess(true)}
            className="sbp-btn inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#1b232e] hover:bg-[#263140] text-xs font-bold text-white cursor-pointer"
          >
            <Sliders className="w-3.5 h-3.5 text-[#66c0f4]" />
            <span>•••</span>
          </button>
        </div>
      </header>

      {/* Active Game Session Suspend Banner */}
      {sessionState.status === "running" && (
        <div
          data-testid="session-running-banner"
          className="bg-[#59bf40]/20 border-b border-[#59bf40]/40 px-10 py-1.5 text-xs font-bold text-[#c7f9bb] flex items-center justify-between shrink-0"
        >
          <span>
            Playing {sessionState.game_id} — MegaBox controller input paused while in-game.
          </span>
        </div>
      )}

      {/* Main Steam Big Picture Stage */}
      <main className="flex-1 min-h-0 overflow-hidden">
        {showDetails ? (
          <GameDetailsView />
        ) : activeTab === "home" ? (
          <HomeHub />
        ) : (
          <LibraryView />
        )}
      </main>

      {/* Authentic SteamOS Bottom Legend Bar */}
      <footer className="h-10 px-10 border-t border-white/8 bg-[#090d12]/95 flex items-center justify-between z-30 shrink-0">
        <div className="flex items-center gap-3">
          <GlyphPrompt button="menu" label="Menu" onClick={() => setShowLeftMenu(true)} />
          <GlyphPrompt button="confirm" label="Select" onClick={() => activateFocusedElement()} />
          <GlyphPrompt
            button="back"
            label="Back"
            onClick={() => dispatchInputAction("back", "keyboard_mouse")}
          />
          <GlyphPrompt
            button="view_switch"
            label="Search"
            onClick={() => setShowOsk(true)}
          />
          <GlyphPrompt
            button="quick_access"
            label="Quick Access"
            onClick={() => setShowQuickAccess(true)}
          />
        </div>
        <div className="text-xs text-[#7c8796]">
          {toast ? (
            <span data-testid="toast-message" className="text-[#66c0f4] font-bold">
              {toast}
            </span>
          ) : (
            <span>MegaBox v{bootstrap?.version ?? "0.3.0"}</span>
          )}
        </div>
      </footer>

      {/* SteamOS Slide-overs & Modals */}
      <LeftMainMenu />
      <RightQuickAccess />
      <AddCustomGameModal />
      {showSettings && <SettingsView />}
      {showOnboarding && <OnboardingWizard />}
      {showOsk && (
        <OnScreenKeyboard
          initialValue={searchQuery}
          onSubmit={(q) => void setSearchQuery(q)}
          onClose={() => setShowOsk(false)}
        />
      )}
      {pinModal && (
        <KioskPinModal
          modal={pinModal}
          onSubmitPin={async (pin) => {
            if (pinModal.mode === "set") await kioskSetPin(pin);
            else await kioskUnlock(pin);
          }}
          onClose={() => openPinModal(null)}
        />
      )}
    </div>
  );
}
