import { create } from "zustand";
import { api } from "../ipc/client";
import { playError } from "../audio/sfx";
import { applyThemeTokens } from "../themes";
import type {
  AppConfig_Deserialize,
  AppConfig_Serialize,
  BootstrapSnapshot_Serialize,
  GameCard_Serialize,
  KioskStatus,
  PowerAction,
  SessionStateEvent_Serialize,
} from "../bindings";

export type ViewName = "home" | "library" | "details" | "settings" | "onboarding";

export interface Route {
  view: ViewName;
  gameId: string | null;
}

export interface KioskPinOverlay {
  purpose: "unlock" | "set";
  /** After a successful unlock, open Settings (kiosk gate). */
  thenSettings?: boolean;
}

export interface PowerOverlay {
  stage: "menu" | "confirm";
  action: PowerAction | null;
}

/** Overlays tracked as plain booleans (kioskPin/power carry payloads instead). */
export type BooleanOverlayKey = "mainMenu" | "search" | "profile" | "quickAccess" | "osk" | "addGame";

export interface Overlays {
  mainMenu: boolean;
  search: boolean;
  profile: boolean;
  quickAccess: boolean;
  osk: boolean;
  addGame: boolean;
  kioskPin: KioskPinOverlay | null;
  power: PowerOverlay | null;
}

export interface ToastMessage {
  message: string;
  tone: "info" | "success" | "error";
}

export type LibraryTab = "all" | "installed" | "favorites" | "collections" | "custom" | "emulated";

interface MaxBoxState {
  booted: boolean;
  bootError: string | null;
  boot: BootstrapSnapshot_Serialize | null;
  config: AppConfig_Serialize | null;
  kiosk: KioskStatus;

  route: Route;
  overlays: Overlays;

  oskQuery: string;
  searchQuery: string;
  libraryTab: LibraryTab;
  homeTab: "whats-new" | "friends" | "recommended";

  recentCards: GameCard_Serialize[];
  sessionMessage: string | null;
  /** True while a launched game session owns the screen (drives audio suspension). */
  session_running: boolean;
  toast: ToastMessage | null;

  bootApp(): Promise<void>;
  navigate(view: ViewName, gameId?: string | null): void;
  openOverlay(key: BooleanOverlayKey): void;
  closeOverlay(key: BooleanOverlayKey | "kioskPin"): void;
  setOskQuery(query: string): void;
  setSearchQuery(query: string): void;
  setLibraryTab(tab: LibraryTab): void;
  setHomeTab(tab: "whats-new" | "friends" | "recommended"): void;
  refreshRecentCards(): Promise<void>;
  refreshConfig(): Promise<void>;
  patchConfig(patch: AppConfig_Deserialize): Promise<void>;
  applyKioskStatus(status: KioskStatus): void;
  showToast(message: string, tone?: ToastMessage["tone"]): void;
  clearToast(): void;
  setSessionMessage(message: string | null): void;
}

let toastTimer: number | undefined;

export const useMaxBoxStore = create<MaxBoxState>((set, get) => ({
  booted: false,
  bootError: null,
  boot: null,
  config: null,
  kiosk: { pin_configured: false, locked: false },

  route: { view: "home", gameId: null },
  overlays: {
    mainMenu: false,
    search: false,
    profile: false,
    quickAccess: false,
    osk: false,
    addGame: false,
    kioskPin: null,
    power: null,
  },

  oskQuery: "",
  searchQuery: "",
  libraryTab: "all",
  homeTab: "whats-new",

  recentCards: [],
  sessionMessage: null,
  session_running: false,
  toast: null,

  async bootApp() {
    try {
      const snapshot = await api.getBootstrap();
      set({ boot: snapshot, config: snapshot.config, kiosk: snapshot.kiosk, booted: true, bootError: null });
      applyThemeTokens(snapshot.config.active_theme);
      if (!snapshot.config.onboarding_completed) {
        set({ route: { view: "onboarding", gameId: null } });
      }
      void get().refreshRecentCards();
      void api.onSessionState((ev: SessionStateEvent_Serialize) => {
        set({
          session_running: ev.status === "running",
          sessionMessage: ev.status === "idle" ? ev.message : ev.status,
        });
        if (ev.status === "idle") {
          window.setTimeout(() => set({ sessionMessage: null }), 2600);
        }
      });
      // Automatic zero-key artwork sync (Rust background pass): surface the
      // result honestly and refresh the shelves so new artwork appears live.
      void api.onScrapeProgress((ev) => {
        if (ev.phase === "complete") {
          if (ev.artwork_updated > 0) {
            get().showToast(
              `Artwork sync complete — ${ev.artwork_updated} game${ev.artwork_updated === 1 ? "" : "s"} updated`,
              "success",
            );
          }
          void get().refreshRecentCards();
        }
      });
    } catch (err) {
      set({ bootError: err instanceof Error ? err.message : String(err), booted: true });
    }
  },

  navigate(view, gameId = null) {
    // Kiosk gate: while Kiosk Mode is locked, opening Settings first requires
    // the PIN — the unlock modal then continues to Settings via `thenSettings`.
    if (view === "settings" && get().kiosk.locked) {
      set({
        overlays: { ...get().overlays, kioskPin: { purpose: "unlock", thenSettings: true } },
      });
      return;
    }
    set({ route: { view, gameId } });
  },

  openOverlay(key) {
    set({ overlays: { ...get().overlays, [key]: true } });
  },

  closeOverlay(key) {
    set({ overlays: { ...get().overlays, [key]: key === "kioskPin" ? null : false } });
  },

  setOskQuery(query) {
    set({ oskQuery: query });
  },

  setSearchQuery(query) {
    set({ searchQuery: query });
  },

  setLibraryTab(tab) {
    set({ libraryTab: tab });
  },

  setHomeTab(tab) {
    set({ homeTab: tab });
  },

  async refreshRecentCards() {
    try {
      const cards = await api.queryGames({
        platform_id: null,
        source_kind: null,
        favorites_only: false,
        include_hidden: false,
        installed_only: false,
        search: null,
        sort_by: "last_played_desc",
        limit: 12,
        offset: null,
      });
      set({ recentCards: cards });
    } catch {
      // Keep previous cards; the next refresh will retry.
    }
  },

  async refreshConfig() {
    const snapshot = await api.getBootstrap();
    set({ config: snapshot.config, kiosk: snapshot.kiosk, boot: snapshot });
    applyThemeTokens(snapshot.config.active_theme);
  },

  async patchConfig(patch) {
    const next = await api.saveSettings(patch);
    set({ config: next });
    applyThemeTokens(next.active_theme);
  },

  applyKioskStatus(status) {
    set({ kiosk: status });
  },

  showToast(message, tone = "info") {
    if (toastTimer) window.clearTimeout(toastTimer);
    set({ toast: { message, tone } });
    if (tone === "error") playError();
    toastTimer = window.setTimeout(() => set({ toast: null }), 3200);
  },

  clearToast() {
    if (toastTimer) window.clearTimeout(toastTimer);
    set({ toast: null });
  },

  setSessionMessage(message) {
    set({ sessionMessage: message });
  },
}));

/** Convenience selector: current game id from the route. */
export const selectRouteGameId = (state: MaxBoxState): string | null => state.route.gameId;
