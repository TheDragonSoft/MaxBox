import { useEffect } from "react";
import { Gamepad2, Lock, Menu, Search, Sliders } from "lucide-react";
import { GlyphPrompt } from "./components/GlyphIcon";
import { KioskPinModal } from "./components/KioskPinModal";
import { LeftMainMenu } from "./components/LeftMainMenu";
import { OnScreenKeyboard } from "./components/OnScreenKeyboard";
import { RightQuickAccess } from "./components/RightQuickAccess";
import { api } from "./ipc/client";
import { useMegaBoxStore } from "./store/useMegaBoxStore";
import { GameBrowserView } from "./views/GameBrowserView";
import { GameDetailsView } from "./views/GameDetailsView";
import { HomeHub } from "./views/HomeHub";
import { OnboardingWizard } from "./views/OnboardingWizard";
import { PlatformWheelView } from "./views/PlatformWheelView";
import { SettingsView } from "./views/SettingsView";

export function App() {
  const init = useMegaBoxStore((s) => s.init);
  const loading = useMegaBoxStore((s) => s.loading);
  const bootstrap = useMegaBoxStore((s) => s.bootstrap);
  const activeTab = useMegaBoxStore((s) => s.activeTab);
  const showDetails = useMegaBoxStore((s) => s.showDetails);
  const showSettings = useMegaBoxStore((s) => s.showSettings);
  const showOsk = useMegaBoxStore((s) => s.showOsk);
  const showOnboarding = useMegaBoxStore((s) => s.showOnboarding);
  const pinModal = useMegaBoxStore((s) => s.pinModal);
  const searchQuery = useMegaBoxStore((s) => s.searchQuery);
  const sessionState = useMegaBoxStore((s) => s.sessionState);
  const toast = useMegaBoxStore((s) => s.toast);

  const setTab = useMegaBoxStore((s) => s.setTab);
  const setShowOsk = useMegaBoxStore((s) => s.setShowOsk);
  const setSearchQuery = useMegaBoxStore((s) => s.setSearchQuery);
  const setShowLeftMenu = useMegaBoxStore((s) => s.setShowLeftMenu);
  const setShowQuickAccess = useMegaBoxStore((s) => s.setShowQuickAccess);
  const openPinModal = useMegaBoxStore((s) => s.openPinModal);
  const kioskSetPin = useMegaBoxStore((s) => s.kioskSetPin);
  const kioskUnlock = useMegaBoxStore((s) => s.kioskUnlock);
  const cycleViewMode = useMegaBoxStore((s) => s.cycleViewMode);

  useEffect(() => {
    void init();
  }, [init]);

  // Subscribe to native Rust gamepad & launch session events
  useEffect(() => {
    let unlistenGamepad: (() => void) | null = null;
    let unlistenSession: (() => void) | null = null;

    void api.onGamepadEvent((ev) => {
      const store = useMegaBoxStore.getState();
      if (ev.kind === "controller_changed") {
        store.setGlyphFamily(ev.family);
        return;
      }
      if (ev.kind === "right_stick") {
        store.setGlyphFamily(ev.family);
        store.pushRightStick(ev.dx ?? 0, ev.dy ?? 0);
        return;
      }
      store.setGlyphFamily(ev.family);
      switch (ev.action) {
        case "up":
        case "left":
          void store.moveSelection(-1);
          break;
        case "down":
        case "right":
          void store.moveSelection(1);
          break;
        case "view_switch":
          store.cycleViewMode();
          break;
        case "favorite":
          if (store.selectedGameId) void store.toggleFavorite(store.selectedGameId);
          break;
        case "menu":
          store.setShowLeftMenu(!store.showLeftMenu);
          break;
        case "quick_access":
          store.setShowQuickAccess(!store.showQuickAccess);
          break;
        case "page_prev":
          void store.jumpToLetter(-1);
          break;
        case "page_next":
          void store.jumpToLetter(1);
          break;
        case "confirm":
          if (store.showDetails && store.selectedGameId) {
            void store.launchGame(
              store.selectedGameId,
              store.selectedGameDetails?.game.default_target_id ?? null,
            );
          } else if (store.selectedGameId) {
            void store.openGameDetails(store.selectedGameId);
          }
          break;
        case "back":
          if (store.pinModal) store.openPinModal(null);
          else if (store.showOsk) store.setShowOsk(false);
          else if (store.showQuickAccess) store.setShowQuickAccess(false);
          else if (store.showLeftMenu) store.setShowLeftMenu(false);
          else if (store.showSettings) store.closeSettings();
          else if (store.showDetails) store.closeGameDetails();
          break;
      }
    }).then((fn) => {
      unlistenGamepad = fn;
    });

    void api.onSessionState((ev) => {
      useMegaBoxStore.getState().setSessionState(ev);
    }).then((fn) => {
      unlistenSession = fn;
    });

    return () => {
      unlistenGamepad?.();
      unlistenSession?.();
    };
  }, []);

  // Global keyboard navigation + dynamic glyph fallback
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput = target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA");
      const store = useMegaBoxStore.getState();
      if (store.glyphFamily !== "keyboard_mouse") {
        store.setGlyphFamily("keyboard_mouse");
      }
      if (inInput) return;

      if (e.key === "ArrowDown" || e.key === "ArrowRight") {
        e.preventDefault();
        void store.moveSelection(1);
      } else if (e.key === "ArrowUp" || e.key === "ArrowLeft") {
        e.preventDefault();
        void store.moveSelection(-1);
      } else if (e.key === "v" || e.key === "V") {
        store.cycleViewMode();
      } else if (e.key === "f" || e.key === "F") {
        if (store.selectedGameId) void store.toggleFavorite(store.selectedGameId);
      } else if (e.key === "q" || e.key === "Q") {
        store.setShowQuickAccess(!store.showQuickAccess);
      } else if (e.key === "m" || e.key === "M") {
        store.setShowLeftMenu(!store.showLeftMenu);
      } else if (e.key === "/") {
        e.preventDefault();
        store.setShowOsk(true);
      } else if (e.key === "[") {
        void store.jumpToLetter(-1);
      } else if (e.key === "]") {
        void store.jumpToLetter(1);
      } else if (e.key === "Escape") {
        if (store.pinModal) store.openPinModal(null);
        else if (store.showOsk) store.setShowOsk(false);
        else if (store.showQuickAccess) store.setShowQuickAccess(false);
        else if (store.showLeftMenu) store.setShowLeftMenu(false);
        else if (store.showSettings) store.closeSettings();
        else if (store.showDetails) store.closeGameDetails();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  if (loading) {
    return (
      <div className="h-full flex items-center justify-center text-lg font-semibold text-[var(--mb-text-muted)]">
        Loading MegaBox...
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col bg-[var(--mb-bg)] text-[var(--mb-text)]">
      {/* Top 10-Foot Console Header */}
      <header className="h-16 px-8 border-b border-[var(--mb-border)] flex items-center justify-between bg-black/25 backdrop-blur-md z-20 shrink-0">
        <div className="flex items-center gap-6">
          <button
            type="button"
            data-testid="open-left-menu-btn"
            onClick={() => setShowLeftMenu(true)}
            className="inline-flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-white/10 font-black text-lg cursor-pointer"
          >
            <Menu className="w-5 h-5 text-[var(--mb-accent)]" />
            <Gamepad2 className="w-5 h-5 text-[var(--mb-accent)]" />
            <span>MegaBox</span>
          </button>

          <nav className="flex items-center gap-2" aria-label="Primary">
            {(
              [
                { id: "home", label: "Home" },
                { id: "platforms", label: "Platforms" },
                { id: "library", label: "Library" },
              ] as const
            ).map((tab) => {
              const active = activeTab === tab.id && !showDetails;
              return (
                <button
                  key={tab.id}
                  type="button"
                  data-testid={`nav-tab-${tab.id}`}
                  onClick={() => setTab(tab.id)}
                  className={`px-4 py-2 rounded-xl text-sm font-bold transition-all cursor-pointer ${
                    active
                      ? "bg-[var(--mb-accent-soft)] text-[var(--mb-accent)]"
                      : "text-[var(--mb-text-muted)] hover:text-[var(--mb-text)] hover:bg-white/5"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-3">
          {bootstrap?.kiosk.locked && (
            <button
              type="button"
              data-testid="kiosk-locked-badge"
              onClick={() =>
                openPinModal({ mode: "unlock", reason: "Unlock Kiosk Mode" })
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-200 text-xs font-bold cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>Kiosk Locked</span>
            </button>
          )}

          <button
            type="button"
            data-testid="open-osk-btn"
            onClick={() => setShowOsk(true)}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white/6 hover:bg-white/12 text-xs font-semibold text-[var(--mb-text-muted)] hover:text-[var(--mb-text)] cursor-pointer"
          >
            <Search className="w-4 h-4 text-[var(--mb-accent)]" />
            <span>{searchQuery || "Search Library..."}</span>
          </button>

          <button
            type="button"
            data-testid="open-quick-access-btn"
            onClick={() => setShowQuickAccess(true)}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white/8 hover:bg-white/15 text-xs font-semibold cursor-pointer"
          >
            <Sliders className="w-4 h-4 text-[var(--mb-accent)]" />
            <span>Quick Access</span>
          </button>
        </div>
      </header>

      {/* Active Game Session Suspend Banner */}
      {sessionState.status === "running" && (
        <div
          data-testid="session-running-banner"
          className="bg-emerald-500/20 border-b border-emerald-400/40 px-8 py-2 text-xs font-semibold text-emerald-200 flex items-center justify-between"
        >
          <span>
            Game running ({sessionState.game_id}) — Video Snaps, 3D Box rendering &amp; UI gamepad
            polling suspended.
          </span>
        </div>
      )}

      {/* Main Content Stage */}
      <main className="flex-1 min-h-0 overflow-hidden">
        {showDetails ? (
          <GameDetailsView />
        ) : activeTab === "home" ? (
          <HomeHub />
        ) : activeTab === "platforms" ? (
          <PlatformWheelView />
        ) : (
          <GameBrowserView />
        )}
      </main>

      {/* Bottom Controller Legend Bar */}
      <footer className="h-11 px-8 border-t border-[var(--mb-border)] bg-black/30 flex items-center justify-between z-20 shrink-0">
        <div className="flex items-center gap-2">
          <GlyphPrompt button="menu" label="Menu" onClick={() => setShowLeftMenu(true)} />
          <GlyphPrompt button="view_switch" label="Switch View" onClick={cycleViewMode} />
          <GlyphPrompt
            button="quick_access"
            label="Quick Access"
            onClick={() => setShowQuickAccess(true)}
          />
        </div>
        <div className="text-xs text-[var(--mb-text-muted)]">
          {toast ? (
            <span data-testid="toast-message" className="text-[var(--mb-accent)] font-semibold">
              {toast}
            </span>
          ) : (
            <span>MegaBox v{bootstrap?.version ?? "0.1.0"}</span>
          )}
        </div>
      </footer>

      {/* Slide-overs & Modals */}
      <LeftMainMenu />
      <RightQuickAccess />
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
