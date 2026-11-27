import { create } from "zustand";
import type {
  AddCustomGameRequest_Deserialize,
  AppConfig_Serialize,
  BootstrapSnapshot_Serialize,
  Collection_Serialize,
  ControllerFamily,
  EmulatorProfile_Serialize,
  GameCard_Serialize,
  GameDetails_Serialize,
  GameMetadataPatch_Deserialize,
  GameSortBy,
  KioskStatus,
  MediaAssetKind,
  MonitorInfo,
  PowerAction,
  ScraperProviderInfo,
  SecretKey,
  SessionStateEvent_Serialize,
  UpdateCheckResult_Serialize,
  VolumeState,
} from "../bindings";
import { api, isTauriRuntime } from "../ipc/client";

export type MainTab = "home" | "library";
export type LibraryTab = "all" | "installed" | "favorites" | "custom" | "emulated" | "collections";

export const LIBRARY_TABS: ReadonlyArray<{ id: LibraryTab; label: string }> = [
  { id: "all", label: "All Games" },
  { id: "installed", label: "Installed" },
  { id: "favorites", label: "Favorites" },
  { id: "custom", label: "Non-Steam / Custom" },
  { id: "emulated", label: "Emulated" },
  { id: "collections", label: "Collections" },
];

export interface PinModalState {
  mode: "unlock" | "set";
  reason?: string;
  onSuccess?: () => void;
}

interface MegaBoxState {
  loading: boolean;
  scanning: boolean;
  bootstrap: BootstrapSnapshot_Serialize | null;
  games: GameCard_Serialize[];
  recentGames: GameCard_Serialize[];
  favoriteGames: GameCard_Serialize[];
  customGames: GameCard_Serialize[];
  emulatedGames: GameCard_Serialize[];
  collectionGamesMap: Record<string, GameCard_Serialize[]>;
  focusedCard: GameCard_Serialize | null;
  selectedGameId: string | null;
  selectedGameDetails: GameDetails_Serialize | null;
  activeTab: MainTab;
  libraryTab: LibraryTab;
  librarySort: GameSortBy;
  selectedCollectionId: string | null;
  searchQuery: string;
  showOsk: boolean;
  showAddGame: boolean;
  showLeftMenu: boolean;
  showQuickAccess: boolean;
  showSettings: boolean;
  showDetails: boolean;
  showOnboarding: boolean;
  pinModal: PinModalState | null;
  glyphFamily: ControllerFamily;
  connectedControllerName: string | null;
  sessionState: SessionStateEvent_Serialize;
  volume: VolumeState;
  monitors: MonitorInfo[];
  updateInfo: UpdateCheckResult_Serialize | null;
  scrapers: ScraperProviderInfo[];
  emulators: EmulatorProfile_Serialize[];
  toast: string | null;

  init(): Promise<void>;
  refreshGames(): Promise<void>;
  setTab(tab: MainTab): void;
  setLibraryTab(tab: LibraryTab): Promise<void>;
  cycleLibraryTab(dir: 1 | -1): Promise<void>;
  setLibrarySort(sort: GameSortBy): Promise<void>;
  openCollection(collectionId: string): Promise<void>;
  setFocusedCard(card: GameCard_Serialize | null): void;
  openGameDetails(gameId: string): Promise<void>;
  closeGameDetails(): void;
  setSearchQuery(query: string): Promise<void>;
  setShowOsk(open: boolean): void;
  setShowAddGame(open: boolean): void;
  setShowLeftMenu(open: boolean): void;
  setShowQuickAccess(open: boolean): void;
  openSettings(): void;
  closeSettings(): void;
  setShowOnboarding(open: boolean): void;
  openPinModal(modal: PinModalState | null): void;
  setGlyphFamily(family: ControllerFamily, controllerName?: string | null): void;
  setSessionState(ev: SessionStateEvent_Serialize): void;
  addCustomGame(req: AddCustomGameRequest_Deserialize): Promise<GameDetails_Serialize | null>;
  setGameArtwork(gameId: string, kind: MediaAssetKind, sourcePath: string): Promise<void>;
  removeGame(gameId: string): Promise<void>;
  toggleFavorite(gameId: string): Promise<void>;
  toggleHidden(gameId: string): Promise<void>;
  selectLaunchTarget(gameId: string, targetId: string): Promise<void>;
  updateMetadata(gameId: string, patch: GameMetadataPatch_Deserialize): Promise<void>;
  launchGame(gameId: string, targetId: string | null): Promise<void>;
  saveConfig(partial: Partial<AppConfig_Serialize>): Promise<void>;
  completeOnboarding(mediaRoot: string | null): Promise<void>;
  kioskSetPin(pin: string): Promise<void>;
  kioskUnlock(pin: string): Promise<void>;
  kioskLock(): Promise<void>;
  setVolume(level: number, muted: boolean): Promise<void>;
  setMonitorFullscreen(index: number, fullscreen: boolean): Promise<void>;
  runPowerAction(action: PowerAction): Promise<void>;
  scanLibrary(): Promise<void>;
  saveScraperSecret(key: SecretKey, value: string): Promise<void>;
  clearScraperSecret(key: SecretKey): Promise<void>;
  saveEmulator(emu: EmulatorProfile_Serialize): Promise<void>;
  notify(msg: string): void;
}

export const useMegaBoxStore = create<MegaBoxState>((set, get) => ({
  loading: true,
  scanning: false,
  bootstrap: null,
  games: [],
  recentGames: [],
  favoriteGames: [],
  customGames: [],
  emulatedGames: [],
  collectionGamesMap: {},
  focusedCard: null,
  selectedGameId: null,
  selectedGameDetails: null,
  activeTab: "home",
  libraryTab: "all",
  librarySort: "title_asc",
  selectedCollectionId: null,
  searchQuery: "",
  showOsk: false,
  showAddGame: false,
  showLeftMenu: false,
  showQuickAccess: false,
  showSettings: false,
  showDetails: false,
  showOnboarding: false,
  pinModal: null,
  glyphFamily: "xbox",
  connectedControllerName: null,
  sessionState: { status: "idle", game_id: null, target_id: null, tracked: true, message: null },
  volume: { level: 0.75, muted: false, supported: false },
  monitors: [],
  updateInfo: null,
  scrapers: [],
  emulators: [],
  toast: null,

  notify(msg) {
    set({ toast: msg });
    window.setTimeout(() => {
      if (get().toast === msg) set({ toast: null });
    }, 3400);
  },

  async init() {
    set({ loading: true });
    try {
      const [boot, vol, monitors, scrapers, emulators] = await Promise.all([
        api.getBootstrap(),
        api.getMasterVolume(),
        api.listMonitors(),
        api.getScraperStatuses(),
        api.listEmulators(),
      ]);

      set({
        bootstrap: boot,
        showOnboarding: !boot.config.onboarding_completed,
        volume: vol,
        monitors,
        scrapers,
        emulators,
        loading: false,
      });

      await get().refreshGames();

      // Auto-scan local storefronts on first run in desktop runtime if catalog is empty
      if (isTauriRuntime() && boot.total_games === 0 && boot.config.onboarding_completed) {
        void get().scanLibrary();
      }

      api
        .checkForUpdate()
        .then((u) => set({ updateInfo: u }))
        .catch(() => {});
    } catch (err) {
      set({ loading: false });
      get().notify(`Bootstrap error: ${String(err)}`);
    }
  },

  async refreshGames() {
    const state = get();
    const includeHidden = Boolean(
      state.bootstrap?.config.show_hidden_games && !state.bootstrap?.kiosk.locked,
    );
    const search = state.searchQuery.trim() ? state.searchQuery.trim() : null;

    const libraryPromise =
      state.libraryTab === "collections" && state.selectedCollectionId
        ? api.queryCollectionGames(state.selectedCollectionId, includeHidden)
        : api.queryGames({
            platform_id: null,
            source_kind:
              state.libraryTab === "custom"
                ? "standalone"
                : state.libraryTab === "emulated"
                  ? "emulator"
                  : null,
            favorites_only: state.libraryTab === "favorites",
            include_hidden: includeHidden,
            installed_only: state.libraryTab === "installed",
            search,
            sort_by: state.librarySort,
            limit: 2000,
            offset: 0,
          });

    const [filtered, recent, favorites, custom, emulated] = await Promise.all([
      libraryPromise,
      api.queryGames({
        platform_id: null,
        source_kind: null,
        favorites_only: false,
        include_hidden: includeHidden,
        installed_only: false,
        search: null,
        sort_by: "last_played_desc",
        limit: 16,
        offset: 0,
      }),
      api.queryGames({
        platform_id: null,
        source_kind: null,
        favorites_only: true,
        include_hidden: includeHidden,
        installed_only: false,
        search: null,
        sort_by: "title_asc",
        limit: 20,
        offset: 0,
      }),
      api.queryGames({
        platform_id: null,
        source_kind: "standalone",
        favorites_only: false,
        include_hidden: includeHidden,
        installed_only: false,
        search: null,
        sort_by: "recently_added_desc",
        limit: 20,
        offset: 0,
      }),
      api.queryGames({
        platform_id: null,
        source_kind: "emulator",
        favorites_only: false,
        include_hidden: includeHidden,
        installed_only: false,
        search: null,
        sort_by: "title_asc",
        limit: 20,
        offset: 0,
      }),
    ]);

    const collections = state.bootstrap?.collections ?? [];
    const colEntries = await Promise.all(
      collections.map(
        async (c: Collection_Serialize) =>
          [c.id, await api.queryCollectionGames(c.id, includeHidden)] as const,
      ),
    );
    const collectionGamesMap: Record<string, GameCard_Serialize[]> = {};
    for (const [id, list] of colEntries) {
      collectionGamesMap[id] = list;
    }

    const nextFocused =
      state.focusedCard &&
      (recent.find((c) => c.game.id === state.focusedCard?.game.id) ??
        filtered.find((c) => c.game.id === state.focusedCard?.game.id))
        ? (recent.find((c) => c.game.id === state.focusedCard?.game.id) ??
          filtered.find((c) => c.game.id === state.focusedCard?.game.id) ??
          recent[0] ??
          filtered[0] ??
          null)
        : (recent[0] ?? filtered[0] ?? null);

    set({
      games: filtered,
      recentGames: recent,
      favoriteGames: favorites,
      customGames: custom,
      emulatedGames: emulated,
      collectionGamesMap,
      focusedCard: nextFocused,
    });
  },

  setTab(tab) {
    set({
      activeTab: tab,
      showDetails: false,
      showLeftMenu: false,
      showQuickAccess: false,
    });
    void get().refreshGames();
  },

  async setLibraryTab(tab) {
    const defaultCol =
      tab === "collections"
        ? (get().selectedCollectionId ?? get().bootstrap?.collections[0]?.id ?? null)
        : null;
    set({
      activeTab: "library",
      libraryTab: tab,
      selectedCollectionId: defaultCol,
      showDetails: false,
    });
    await get().refreshGames();
  },

  async cycleLibraryTab(dir) {
    const cur = get().libraryTab;
    const idx = LIBRARY_TABS.findIndex((t) => t.id === cur);
    const next = LIBRARY_TABS[(idx + dir + LIBRARY_TABS.length) % LIBRARY_TABS.length].id;
    await get().setLibraryTab(next);
  },

  async setLibrarySort(sort) {
    set({ librarySort: sort });
    await get().refreshGames();
  },

  async openCollection(collectionId) {
    set({
      activeTab: "library",
      libraryTab: "collections",
      selectedCollectionId: collectionId,
      showDetails: false,
    });
    await get().refreshGames();
  },

  setFocusedCard: (card) => set({ focusedCard: card, selectedGameId: card?.game.id ?? get().selectedGameId }),

  async openGameDetails(gameId) {
    const details = await api.getGameDetails(gameId);
    if (details) {
      set({
        selectedGameId: gameId,
        selectedGameDetails: details,
        showDetails: true,
        showLeftMenu: false,
        showQuickAccess: false,
      });
    }
  },

  closeGameDetails() {
    set({ showDetails: false });
  },

  async setSearchQuery(query) {
    set({
      searchQuery: query,
      activeTab: query.trim() ? "library" : get().activeTab,
      libraryTab: query.trim() ? "all" : get().libraryTab,
    });
    await get().refreshGames();
  },

  setShowOsk: (open) => set({ showOsk: open }),
  setShowAddGame: (open) => {
    if (open && get().bootstrap?.kiosk.locked) {
      set({
        pinModal: {
          mode: "unlock",
          reason: "Unlock Kiosk Mode to add custom games",
          onSuccess: () => set({ showAddGame: true, showLeftMenu: false }),
        },
      });
      return;
    }
    set({ showAddGame: open, showLeftMenu: false, showQuickAccess: false });
  },
  setShowLeftMenu: (open) => set({ showLeftMenu: open, showQuickAccess: false }),
  setShowQuickAccess: (open) => set({ showQuickAccess: open, showLeftMenu: false }),

  openSettings() {
    if (get().bootstrap?.kiosk.locked) {
      set({
        pinModal: {
          mode: "unlock",
          reason: "Unlock Kiosk Mode to open Settings",
          onSuccess: () => set({ showSettings: true, showLeftMenu: false }),
        },
      });
      return;
    }
    set({ showSettings: true, showLeftMenu: false, showQuickAccess: false });
  },

  closeSettings: () => set({ showSettings: false }),
  setShowOnboarding: (open) => set({ showOnboarding: open }),
  openPinModal: (modal) => set({ pinModal: modal }),
  setGlyphFamily: (family, controllerName) =>
    set((s) => ({
      glyphFamily: family,
      connectedControllerName:
        controllerName !== undefined ? controllerName : s.connectedControllerName,
    })),

  setSessionState(ev) {
    set({ sessionState: ev });
    if (ev.status === "idle") {
      if (ev.message) get().notify(ev.message);
      void get().refreshGames();
    }
  },

  async addCustomGame(req) {
    try {
      const details = await api.addCustomGame(req);
      set({
        showAddGame: false,
        selectedGameId: details.game.id,
        selectedGameDetails: details,
        showDetails: true,
      });
      await get().refreshGames();
      get().notify(`Added "${details.game.title}" to Library`);
      return details;
    } catch (err) {
      get().notify(`Could not add game: ${String(err)}`);
      return null;
    }
  },

  async setGameArtwork(gameId, kind, sourcePath) {
    if (get().bootstrap?.kiosk.locked) {
      set({
        pinModal: {
          mode: "unlock",
          reason: "Unlock Kiosk Mode to change game artwork",
          onSuccess: () => void get().setGameArtwork(gameId, kind, sourcePath),
        },
      });
      return;
    }
    try {
      const updated = await api.setGameArtwork(gameId, kind, sourcePath);
      set({ selectedGameDetails: updated });
      await get().refreshGames();
      get().notify("Custom artwork updated");
    } catch (err) {
      get().notify(`Artwork update failed: ${String(err)}`);
    }
  },

  async removeGame(gameId) {
    if (get().bootstrap?.kiosk.locked) {
      set({
        pinModal: {
          mode: "unlock",
          reason: "Unlock Kiosk Mode to remove a game",
          onSuccess: () => void get().removeGame(gameId),
        },
      });
      return;
    }
    try {
      await api.removeGame(gameId);
      set({ showDetails: false, selectedGameDetails: null, selectedGameId: null });
      await get().refreshGames();
      get().notify("Game removed from library");
    } catch (err) {
      get().notify(`Remove failed: ${String(err)}`);
    }
  },

  async toggleFavorite(gameId) {
    const cur =
      get().selectedGameDetails?.game.id === gameId
        ? get().selectedGameDetails!.game.favorite
        : (get().games.find((c) => c.game.id === gameId)?.game.favorite ??
          get().recentGames.find((c) => c.game.id === gameId)?.game.favorite ??
          false);
    await api.setGameFavorite(gameId, !cur);
    await get().refreshGames();
    if (get().selectedGameId === gameId) {
      set({ selectedGameDetails: await api.getGameDetails(gameId) });
    }
    get().notify(!cur ? "Added to Favorites" : "Removed from Favorites");
  },

  async toggleHidden(gameId) {
    if (get().bootstrap?.kiosk.locked) {
      set({
        pinModal: {
          mode: "unlock",
          reason: "Unlock Kiosk Mode to hide or unhide games",
          onSuccess: () => void get().toggleHidden(gameId),
        },
      });
      return;
    }
    const cur = get().selectedGameDetails?.game.hidden ?? false;
    await api.setGameHidden(gameId, !cur);
    await get().refreshGames();
    set({ selectedGameDetails: await api.getGameDetails(gameId) });
    get().notify(!cur ? "Game hidden" : "Game restored");
  },

  async selectLaunchTarget(gameId, targetId) {
    await api.setDefaultTarget(gameId, targetId);
    set({ selectedGameDetails: await api.getGameDetails(gameId) });
    get().notify("Default launch version updated");
  },

  async updateMetadata(gameId, patch) {
    if (get().bootstrap?.kiosk.locked) {
      set({
        pinModal: {
          mode: "unlock",
          reason: "Unlock Kiosk Mode to edit game properties",
          onSuccess: () => void get().updateMetadata(gameId, patch),
        },
      });
      return;
    }
    await api.updateGameMetadata(gameId, patch);
    await get().refreshGames();
    set({ selectedGameDetails: await api.getGameDetails(gameId) });
    get().notify(
      patch.lock_edited_fields
        ? "Properties saved and locked against future scrapes"
        : "Properties saved",
    );
  },

  async launchGame(gameId, targetId) {
    try {
      await api.launchGame(gameId, targetId);
    } catch (err) {
      get().notify(`Launch failed: ${String(err)}`);
    }
  },

  async saveConfig(partial) {
    const boot = get().bootstrap;
    if (!boot) return;
    const updated = await api.saveSettings({ ...boot.config, ...partial });
    set({ bootstrap: { ...boot, config: updated } });
    await get().refreshGames();
    get().notify("Settings saved");
  },

  async completeOnboarding(mediaRoot) {
    const boot = get().bootstrap;
    if (!boot) return;
    const updated = await api.completeOnboarding("steam-dark", mediaRoot);
    set({ bootstrap: { ...boot, config: updated }, showOnboarding: false });
    await get().scanLibrary();
  },

  async kioskSetPin(pin) {
    const status: KioskStatus = await api.kioskSetPin(pin);
    const boot = get().bootstrap;
    if (boot) set({ bootstrap: { ...boot, kiosk: status }, showQuickAccess: false });
    get().notify("Kiosk PIN configured & locked");
  },

  async kioskUnlock(pin) {
    const status: KioskStatus = await api.kioskUnlock(pin);
    const boot = get().bootstrap;
    if (boot) set({ bootstrap: { ...boot, kiosk: status } });
    const cb = get().pinModal?.onSuccess;
    set({ pinModal: null });
    get().notify("Kiosk Mode unlocked");
    if (cb) cb();
  },

  async kioskLock() {
    const boot = get().bootstrap;
    if (!boot?.kiosk.pin_configured) {
      set({ pinModal: { mode: "set", reason: "Set a 4-symbol PIN to enable Kiosk Lock" } });
      return;
    }
    const status: KioskStatus = await api.kioskLock();
    set({
      bootstrap: { ...boot, kiosk: status, config: { ...boot.config, show_hidden_games: false } },
      showSettings: false,
      showQuickAccess: false,
    });
    await get().refreshGames();
    get().notify("Kiosk Mode locked");
  },

  async setVolume(level, muted) {
    const next = await api.setMasterVolume(level, muted);
    set({ volume: next });
  },

  async setMonitorFullscreen(index, fullscreen) {
    await api.setFullscreenOnMonitor(index, fullscreen);
    get().notify(`Moved MegaBox to display #${index + 1}`);
  },

  async runPowerAction(action) {
    if ((action === "restart" || action === "shutdown") && get().bootstrap?.kiosk.locked) {
      set({
        pinModal: {
          mode: "unlock",
          reason: `Unlock Kiosk Mode to ${action} PC`,
          onSuccess: () => void get().runPowerAction(action),
        },
      });
      return;
    }
    await api.powerAction(action);
    get().notify(`Power command dispatched: ${action}`);
  },

  async scanLibrary() {
    set({ scanning: true });
    try {
      const report = await api.scanLibrary();
      await get().refreshGames();
      get().notify(
        `Scan complete: ${report.games_added} added, ${report.targets_linked} targets, ${report.media_linked} art linked`,
      );
    } finally {
      set({ scanning: false });
    }
  },

  async saveScraperSecret(key, value) {
    await api.setScraperSecret(key, value);
    set({ scrapers: await api.getScraperStatuses() });
    get().notify("Credential saved securely to OS keyring");
  },

  async clearScraperSecret(key) {
    await api.clearScraperSecret(key);
    set({ scrapers: await api.getScraperStatuses() });
    get().notify("Credential removed from OS keyring");
  },

  async saveEmulator(emu) {
    await api.saveEmulator(emu);
    set({ emulators: await api.listEmulators() });
    get().notify(`Saved emulator profile: ${emu.name}`);
  },
}));
