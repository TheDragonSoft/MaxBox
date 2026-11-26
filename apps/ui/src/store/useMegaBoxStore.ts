import { create } from "zustand";
import type {
  AppConfig_Serialize,
  BootstrapSnapshot_Serialize,
  Collection_Serialize,
  ControllerFamily,
  DefaultLibraryView,
  EmulatorProfile_Serialize,
  GameDetails_Serialize,
  GameMetadataPatch_Deserialize,
  Game_Serialize,
  KioskStatus,
  MonitorInfo,
  PowerAction,
  ScraperProviderInfo,
  SecretKey,
  SessionStateEvent_Serialize,
  ThemeManifest,
  UpdateCheckResult_Serialize,
  VolumeState,
} from "../bindings";
import { api } from "../ipc/client";
import { applyThemeManifest } from "../themes/applyTheme";

export type MainTab = "home" | "platforms" | "library";

export interface PinModalState {
  mode: "unlock" | "set";
  reason?: string;
  onSuccess?: () => void;
}

interface MegaBoxState {
  loading: boolean;
  bootstrap: BootstrapSnapshot_Serialize | null;
  games: Game_Serialize[];
  recentGames: Game_Serialize[];
  collectionGamesMap: Record<string, Game_Serialize[]>;
  selectedIndex: number;
  selectedGameId: string | null;
  selectedGameDetails: GameDetails_Serialize | null;
  activeTab: MainTab;
  selectedPlatformId: string | null;
  selectedCollectionId: string | null;
  viewMode: DefaultLibraryView;
  searchQuery: string;
  showOsk: boolean;
  showLeftMenu: boolean;
  showQuickAccess: boolean;
  showSettings: boolean;
  showDetails: boolean;
  showOnboarding: boolean;
  pinModal: PinModalState | null;
  glyphFamily: ControllerFamily;
  rightStickDelta: { dx: number; dy: number; seq: number };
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
  openPlatform(platformId: string): Promise<void>;
  openCollection(collectionId: string): Promise<void>;
  setViewMode(mode: DefaultLibraryView): void;
  cycleViewMode(): void;
  setSelectedIndex(index: number): Promise<void>;
  moveSelection(delta: number): Promise<void>;
  jumpToLetter(direction: 1 | -1): Promise<void>;
  openGameDetails(gameId: string): Promise<void>;
  closeGameDetails(): void;
  setSearchQuery(query: string): Promise<void>;
  setShowOsk(open: boolean): void;
  setShowLeftMenu(open: boolean): void;
  setShowQuickAccess(open: boolean): void;
  openSettings(): void;
  closeSettings(): void;
  setShowOnboarding(open: boolean): void;
  openPinModal(modal: PinModalState | null): void;
  setGlyphFamily(family: ControllerFamily): void;
  pushRightStick(dx: number, dy: number): void;
  setSessionState(ev: SessionStateEvent_Serialize): void;
  toggleFavorite(gameId: string): Promise<void>;
  toggleHidden(gameId: string): Promise<void>;
  selectLaunchTarget(gameId: string, targetId: string): Promise<void>;
  updateMetadata(gameId: string, patch: GameMetadataPatch_Deserialize): Promise<void>;
  launchGame(gameId: string, targetId: string | null): Promise<void>;
  switchTheme(themeId: string): Promise<void>;
  saveConfig(partial: Partial<AppConfig_Serialize>): Promise<void>;
  completeOnboarding(themeId: string, mediaRoot: string | null): Promise<void>;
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

const VIEW_CYCLE: DefaultLibraryView[] = ["wheel", "cover_wall", "split_list"];

export const useMegaBoxStore = create<MegaBoxState>((set, get) => ({
  loading: true,
  bootstrap: null,
  games: [],
  recentGames: [],
  collectionGamesMap: {},
  selectedIndex: 0,
  selectedGameId: null,
  selectedGameDetails: null,
  activeTab: "home",
  selectedPlatformId: null,
  selectedCollectionId: null,
  viewMode: "wheel",
  searchQuery: "",
  showOsk: false,
  showLeftMenu: false,
  showQuickAccess: false,
  showSettings: false,
  showDetails: false,
  showOnboarding: false,
  pinModal: null,
  glyphFamily: "xbox",
  rightStickDelta: { dx: 0, dy: 0, seq: 0 },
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

      const activeTheme: ThemeManifest | undefined =
        boot.themes.find((t) => t.id === boot.config.active_theme) ?? boot.themes[0];
      if (activeTheme) applyThemeManifest(activeTheme);

      set({
        bootstrap: boot,
        viewMode: boot.config.default_view,
        showOnboarding: !boot.config.onboarding_completed,
        volume: vol,
        monitors,
        scrapers,
        emulators,
        loading: false,
      });

      await get().refreshGames();

      // Passive background update check (never blocks startup)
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

    const [filtered, recent] = await Promise.all([
      state.selectedCollectionId
        ? api.queryCollectionGames(state.selectedCollectionId, includeHidden)
        : api.queryGames({
            platform_id: state.selectedPlatformId,
            source_kind: null,
            favorites_only: false,
            include_hidden: includeHidden,
            installed_only: false,
            search: state.searchQuery.trim() ? state.searchQuery.trim() : null,
            sort_by: "title_asc",
            limit: 2000,
            offset: 0,
          }),
      api.queryGames({
        platform_id: null,
        source_kind: null,
        favorites_only: false,
        include_hidden: includeHidden,
        installed_only: false,
        search: null,
        sort_by: "last_played_desc",
        limit: 12,
        offset: 0,
      }),
    ]);

    const collections = state.bootstrap?.collections ?? [];
    const colEntries = await Promise.all(
      collections
        .filter((c) => c.pinned)
        .map(async (c: Collection_Serialize) => [
          c.id,
          await api.queryCollectionGames(c.id, includeHidden),
        ] as const),
    );
    const collectionGamesMap: Record<string, Game_Serialize[]> = {};
    for (const [id, list] of colEntries) {
      collectionGamesMap[id] = list;
    }

    const clampedIdx = Math.min(state.selectedIndex, Math.max(0, filtered.length - 1));
    const activeGame = filtered[clampedIdx] ?? null;

    set({
      games: filtered,
      recentGames: recent,
      collectionGamesMap,
      selectedIndex: clampedIdx,
      selectedGameId: activeGame?.id ?? null,
    });

    if (activeGame) {
      const details = await api.getGameDetails(activeGame.id);
      set({ selectedGameDetails: details });
    } else {
      set({ selectedGameDetails: null });
    }
  },

  setTab(tab) {
    set({
      activeTab: tab,
      showDetails: false,
      showLeftMenu: false,
      selectedPlatformId: tab === "library" ? null : get().selectedPlatformId,
      selectedCollectionId: null,
      selectedIndex: 0,
    });
    if (tab === "library" || tab === "home") {
      void get().refreshGames();
    }
  },

  async openPlatform(platformId) {
    set({
      activeTab: "library",
      selectedPlatformId: platformId,
      selectedCollectionId: null,
      selectedIndex: 0,
      showDetails: false,
    });
    await get().refreshGames();
  },

  async openCollection(collectionId) {
    set({
      activeTab: "library",
      selectedPlatformId: null,
      selectedCollectionId: collectionId,
      selectedIndex: 0,
      showDetails: false,
    });
    await get().refreshGames();
  },

  setViewMode(mode) {
    set({ viewMode: mode });
  },

  cycleViewMode() {
    const cur = get().viewMode;
    const next = VIEW_CYCLE[(VIEW_CYCLE.indexOf(cur) + 1) % VIEW_CYCLE.length];
    set({ viewMode: next });
  },

  async setSelectedIndex(index) {
    const games = get().games;
    if (games.length === 0) return;
    const clamped = ((index % games.length) + games.length) % games.length;
    const game = games[clamped];
    set({ selectedIndex: clamped, selectedGameId: game.id });
    const details = await api.getGameDetails(game.id);
    if (get().selectedGameId === game.id) {
      set({ selectedGameDetails: details });
    }
  },

  async moveSelection(delta) {
    await get().setSelectedIndex(get().selectedIndex + delta);
  },

  async jumpToLetter(direction) {
    const { games, selectedIndex } = get();
    if (games.length < 2) return;
    const curLetter = (games[selectedIndex]?.sort_title[0] ?? "").toUpperCase();
    for (let step = 1; step < games.length; step++) {
      const idx = (selectedIndex + direction * step + games.length) % games.length;
      const letter = (games[idx]?.sort_title[0] ?? "").toUpperCase();
      if (letter !== curLetter) {
        await get().setSelectedIndex(idx);
        get().notify(`Jumped to "${letter}"`);
        return;
      }
    }
  },

  async openGameDetails(gameId) {
    const details = await api.getGameDetails(gameId);
    if (details) {
      set({ selectedGameId: gameId, selectedGameDetails: details, showDetails: true });
    }
  },

  closeGameDetails() {
    set({ showDetails: false });
  },

  async setSearchQuery(query) {
    set({ searchQuery: query, selectedCollectionId: null, selectedIndex: 0 });
    if (query.trim() && get().activeTab !== "library") {
      set({ activeTab: "library" });
    }
    await get().refreshGames();
  },

  setShowOsk: (open) => set({ showOsk: open }),
  setShowLeftMenu: (open) => set({ showLeftMenu: open, showQuickAccess: false }),
  setShowQuickAccess: (open) => set({ showQuickAccess: open, showLeftMenu: false }),

  openSettings() {
    const locked = get().bootstrap?.kiosk.locked;
    if (locked) {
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
  setGlyphFamily: (family) => set({ glyphFamily: family }),
  pushRightStick: (dx, dy) =>
    set((s) => ({ rightStickDelta: { dx, dy, seq: s.rightStickDelta.seq + 1 } })),

  setSessionState(ev) {
    set({ sessionState: ev });
    if (ev.status === "idle") {
      if (ev.message) get().notify(ev.message);
      void get().refreshGames();
    }
  },

  async toggleFavorite(gameId) {
    const cur =
      get().selectedGameDetails?.game.id === gameId
        ? get().selectedGameDetails!.game.favorite
        : get().games.find((g) => g.id === gameId)?.favorite ?? false;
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
    get().notify(!cur ? "Game hidden" : "Game restored");
  },

  async selectLaunchTarget(gameId, targetId) {
    await api.setDefaultTarget(gameId, targetId);
    set({ selectedGameDetails: await api.getGameDetails(gameId) });
    get().notify("Default playable version updated");
  },

  async updateMetadata(gameId, patch) {
    if (get().bootstrap?.kiosk.locked) {
      set({
        pinModal: {
          mode: "unlock",
          reason: "Unlock Kiosk Mode to edit game metadata",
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
        ? "Metadata saved and locked against future scrapes"
        : "Metadata saved",
    );
  },

  async launchGame(gameId, targetId) {
    try {
      await api.launchGame(gameId, targetId);
    } catch (err) {
      get().notify(`Launch failed: ${String(err)}`);
    }
  },

  async switchTheme(themeId) {
    const boot = get().bootstrap;
    if (!boot) return;
    const found = boot.themes.find((t) => t.id === themeId);
    if (!found) return;
    applyThemeManifest(found);
    if (!boot.kiosk.locked) {
      const updated = await api.saveSettings({ ...boot.config, active_theme: themeId });
      set({ bootstrap: { ...boot, config: updated } });
    }
    get().notify(`Theme: ${found.name}`);
  },

  async saveConfig(partial) {
    const boot = get().bootstrap;
    if (!boot) return;
    const updated = await api.saveSettings({ ...boot.config, ...partial });
    set({ bootstrap: { ...boot, config: updated }, viewMode: updated.default_view });
    await get().refreshGames();
    get().notify("Settings saved");
  },

  async completeOnboarding(themeId, mediaRoot) {
    const boot = get().bootstrap;
    if (!boot) return;
    const updated = await api.completeOnboarding(themeId, mediaRoot);
    const theme = boot.themes.find((t) => t.id === themeId);
    if (theme) applyThemeManifest(theme);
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
    const report = await api.scanLibrary();
    await get().refreshGames();
    get().notify(
      `Library scan complete: +${report.games_added} added, ${report.targets_linked} targets linked`,
    );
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
