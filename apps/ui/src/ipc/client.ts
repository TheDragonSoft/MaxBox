import {
  commands,
  events,
  type AppConfig_Deserialize,
  type AppConfig_Serialize,
  type BootstrapSnapshot_Serialize,
  type Collection_Deserialize,
  type Collection_Serialize,
  type DetectedStorefronts,
  type EmulatorProfile_Deserialize,
  type EmulatorProfile_Serialize,
  type GameDetails_Serialize,
  type GameMetadataPatch_Deserialize,
  type GameQuery_Deserialize,
  type Game_Serialize,
  type GamepadEvent,
  type ImportReport,
  type KioskStatus,
  type MonitorInfo,
  type PowerAction,
  type ScraperProviderInfo,
  type SecretKey,
  type SessionStateEvent_Serialize,
  type ThemeManifest,
  type UpdateCheckResult_Serialize,
  type VolumeState,
} from "../bindings";

export function isTauriRuntime(): boolean {
  if (import.meta.env.VITE_MOCK_MODE === "1") return false;
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

/** Converts a local media asset path into a `megabox-media://` Range-streamable URL inside Tauri. */
export function resolveMediaUrl(rawPath: string | null | undefined): string | null {
  if (!rawPath) return null;
  if (
    rawPath.startsWith("data:") ||
    rawPath.startsWith("http://") ||
    rawPath.startsWith("https://") ||
    rawPath.startsWith("blob:")
  ) {
    return rawPath;
  }
  const normalized = rawPath.replace(/\\/g, "/");
  const encoded = normalized
    .split("/")
    .map((seg) => encodeURIComponent(seg))
    .join("/");
  return `http://megabox-media.localhost/${encoded}`;
}

export interface MegaBoxApi {
  getBootstrap(): Promise<BootstrapSnapshot_Serialize>;
  saveSettings(next: AppConfig_Deserialize): Promise<AppConfig_Serialize>;
  completeOnboarding(activeTheme: string, mediaRoot: string | null): Promise<AppConfig_Serialize>;
  kioskSetPin(pin: string): Promise<KioskStatus>;
  kioskUnlock(pin: string): Promise<KioskStatus>;
  kioskLock(): Promise<KioskStatus>;
  queryGames(query: GameQuery_Deserialize): Promise<Game_Serialize[]>;
  getGameDetails(gameId: string): Promise<GameDetails_Serialize | null>;
  updateGameMetadata(gameId: string, patch: GameMetadataPatch_Deserialize): Promise<Game_Serialize>;
  setGameFavorite(gameId: string, favorite: boolean): Promise<void>;
  setGameHidden(gameId: string, hidden: boolean): Promise<void>;
  setDefaultTarget(gameId: string, targetId: string): Promise<void>;
  listCollections(): Promise<Collection_Serialize[]>;
  saveCollection(col: Collection_Deserialize): Promise<Collection_Serialize>;
  queryCollectionGames(collectionId: string, includeHidden: boolean): Promise<Game_Serialize[]>;
  detectStorefronts(): Promise<DetectedStorefronts>;
  scanLibrary(): Promise<ImportReport>;
  listEmulators(): Promise<EmulatorProfile_Serialize[]>;
  saveEmulator(emu: EmulatorProfile_Deserialize): Promise<EmulatorProfile_Serialize>;
  getScraperStatuses(): Promise<ScraperProviderInfo[]>;
  setScraperSecret(key: SecretKey, value: string): Promise<void>;
  clearScraperSecret(key: SecretKey): Promise<void>;
  launchGame(gameId: string, targetId: string | null): Promise<void>;
  listMonitors(): Promise<MonitorInfo[]>;
  setFullscreenOnMonitor(monitorIndex: number, fullscreen: boolean): Promise<void>;
  getMasterVolume(): Promise<VolumeState>;
  setMasterVolume(level: number, muted: boolean): Promise<VolumeState>;
  powerAction(action: PowerAction): Promise<void>;
  checkForUpdate(): Promise<UpdateCheckResult_Serialize>;
  onGamepadEvent(cb: (ev: GamepadEvent) => void): Promise<() => void>;
  onSessionState(cb: (ev: SessionStateEvent_Serialize) => void): Promise<() => void>;
}

const BUILT_IN_THEMES: ThemeManifest[] = [
  {
    id: "steam-dark",
    name: "Steam Dark",
    description: "Crisp Steam Big Picture slate with electric blue focus rings.",
    built_in: true,
    tokens: {
      "--mb-bg": "#0b111c",
      "--mb-surface": "#141d2e",
      "--mb-surface-elevated": "#1c283d",
      "--mb-accent": "#38bdf8",
      "--mb-accent-soft": "rgba(56, 189, 248, 0.22)",
      "--mb-text": "#f1f5f9",
      "--mb-text-muted": "#94a3b8",
      "--mb-border": "rgba(148, 163, 184, 0.18)",
      "--mb-glow": "0 0 28px rgba(56, 189, 248, 0.45)",
    },
    layout: {
      wheel_curve: "subtle",
      card_radius_px: 12,
      blur_strength_px: 18,
      show_video_backdrop: true,
    },
  },
  {
    id: "neon-arcade",
    name: "Neon Arcade",
    description: "Obsidian cabinet contrast with cyan & magenta Big Box wheel curvature.",
    built_in: true,
    tokens: {
      "--mb-bg": "#090612",
      "--mb-surface": "#150e26",
      "--mb-surface-elevated": "#21163a",
      "--mb-accent": "#f43f5e",
      "--mb-accent-soft": "rgba(244, 63, 94, 0.25)",
      "--mb-text": "#fafafa",
      "--mb-text-muted": "#c4b5fd",
      "--mb-border": "rgba(34, 211, 238, 0.28)",
      "--mb-glow": "0 0 32px rgba(244, 63, 94, 0.55)",
    },
    layout: {
      wheel_curve: "arcade",
      card_radius_px: 16,
      blur_strength_px: 12,
      show_video_backdrop: true,
    },
  },
  {
    id: "clean-glass",
    name: "Clean Glass",
    description: "Minimal frosted glass panels letting hero artwork & video snaps shine.",
    built_in: true,
    tokens: {
      "--mb-bg": "#0f1419",
      "--mb-surface": "rgba(22, 28, 36, 0.72)",
      "--mb-surface-elevated": "rgba(36, 46, 58, 0.82)",
      "--mb-accent": "#34d399",
      "--mb-accent-soft": "rgba(52, 211, 153, 0.22)",
      "--mb-text": "#f8fafc",
      "--mb-text-muted": "#cbd5e1",
      "--mb-border": "rgba(255, 255, 255, 0.14)",
      "--mb-glow": "0 0 24px rgba(52, 211, 153, 0.40)",
    },
    layout: {
      wheel_curve: "flat",
      card_radius_px: 18,
      blur_strength_px: 26,
      show_video_backdrop: true,
    },
  },
];

function createMockApi(): MegaBoxApi {
  let config: AppConfig_Serialize = {
    media_root: null,
    active_theme: "steam-dark",
    default_view: "wheel",
    target_monitor: "monitor-0",
    launch_on_startup: false,
    guide_chord_enabled: true,
    onboarding_completed: true,
    kiosk_pin_hash: null,
    kiosk_locked: false,
    show_hidden_games: false,
    standalone_scan_dirs: [],
    xbox_game_roots: [],
    steam_root_override: null,
    video_snaps_enabled: true,
    box_3d_enabled: true,
  };
  let mockPinPlain: string | null = null;
  let volume: VolumeState = { level: 0.78, muted: false, supported: true };
  const secretSet = new Set<SecretKey>();
  const sessionListeners = new Set<(ev: SessionStateEvent_Serialize) => void>();

  const platforms: BootstrapSnapshot_Serialize["platforms"] = [
    { id: "windows", name: "Windows PC", box_profile: "tall_pc_box", default_emulator_id: null, rom_dirs: [] },
    { id: "snes", name: "Super Nintendo", box_profile: "cartridge_box", default_emulator_id: "retroarch", rom_dirs: [] },
    { id: "ps1", name: "Sony PlayStation", box_profile: "jewel_case", default_emulator_id: "duckstation", rom_dirs: [] },
    { id: "gamecube", name: "Nintendo GameCube", box_profile: "dvd_case", default_emulator_id: "dolphin", rom_dirs: [] },
    { id: "switch", name: "Nintendo Switch", box_profile: "switch_case", default_emulator_id: "ryujinx", rom_dirs: [] },
  ];

  const collections: Collection_Serialize[] = [
    { id: "smart:favorites", name: "Favorites", kind: "smart", smart_rule: { op: "favorite", value: true }, pinned: true },
    { id: "smart:couch-coop", name: "Couch Co-op (2+ Players)", kind: "smart", smart_rule: { op: "min_players", min: 2 }, pinned: true },
    { id: "smart:never-played", name: "Backlog (Never Played)", kind: "smart", smart_rule: { op: "never_played" }, pinned: true },
  ];

  const games: Game_Serialize[] = [
    {
      id: "windows:the-witcher-3-wild-hunt",
      title: "The Witcher 3: Wild Hunt",
      sort_title: "Witcher 3: Wild Hunt",
      platform_id: "windows",
      release_year: 2015,
      developer: "CD PROJEKT RED",
      publisher: "CD PROJEKT RED",
      description: "Open-world dark fantasy RPG following Geralt of Rivia across the Northern Kingdoms.",
      genres: ["RPG", "Open World"],
      max_players: 1,
      favorite: true,
      hidden: false,
      playtime_secs: 48600,
      last_played_at: 1764100000,
      default_target_id: "steam:292030",
      locked_fields: 0,
      created_at: 1764000000,
      updated_at: 1764100000,
    },
    {
      id: "snes:chrono-trigger",
      title: "Chrono Trigger",
      sort_title: "Chrono Trigger",
      platform_id: "snes",
      release_year: 1995,
      developer: "Square",
      publisher: "Square",
      description: "Time-traveling 16-bit JRPG classic with active time battle combos and multiple endings.",
      genres: ["RPG", "Adventure"],
      max_players: 1,
      favorite: true,
      hidden: false,
      playtime_secs: 21400,
      last_played_at: 1764095000,
      default_target_id: "rom:snes-chrono-usa",
      locked_fields: 0,
      created_at: 1764000100,
      updated_at: 1764095000,
    },
    {
      id: "ps1:final-fantasy-vii",
      title: "Final Fantasy VII",
      sort_title: "Final Fantasy VII",
      platform_id: "ps1",
      release_year: 1997,
      developer: "Square",
      publisher: "Sony Computer Entertainment",
      description: "Three-disc PlayStation RPG spanning Midgar and the struggle against Shinra and Sephiroth.",
      genres: ["RPG"],
      max_players: 1,
      favorite: false,
      hidden: false,
      playtime_secs: 14200,
      last_played_at: 1764090000,
      default_target_id: "rom:ps1-ff7-m3u",
      locked_fields: 0,
      created_at: 1764000200,
      updated_at: 1764090000,
    },
    {
      id: "windows:hades",
      title: "Hades",
      sort_title: "Hades",
      platform_id: "windows",
      release_year: 2020,
      developer: "Supergiant Games",
      publisher: "Supergiant Games",
      description: "Fast-paced rogue-like dungeon crawler escaping the Underworld.",
      genres: ["Action", "Roguelike"],
      max_players: 1,
      favorite: true,
      hidden: false,
      playtime_secs: 32400,
      last_played_at: 1764099000,
      default_target_id: "epic:minos",
      locked_fields: 0,
      created_at: 1764000300,
      updated_at: 1764099000,
    },
    {
      id: "snes:super-mario-kart",
      title: "Super Mario Kart",
      sort_title: "Super Mario Kart",
      platform_id: "snes",
      release_year: 1992,
      developer: "Nintendo EAD",
      publisher: "Nintendo",
      description: "Mode 7 couch split-screen kart racing across Mushroom, Flower, Star, and Special cups.",
      genres: ["Racing"],
      max_players: 2,
      favorite: false,
      hidden: false,
      playtime_secs: 7200,
      last_played_at: 1764080000,
      default_target_id: "rom:snes-smk-usa",
      locked_fields: 0,
      created_at: 1764000400,
      updated_at: 1764080000,
    },
    {
      id: "gamecube:metroid-prime",
      title: "Metroid Prime",
      sort_title: "Metroid Prime",
      platform_id: "gamecube",
      release_year: 2002,
      developer: "Retro Studios",
      publisher: "Nintendo",
      description: "First-person sci-fi adventure across Tallon IV.",
      genres: ["Action", "Adventure"],
      max_players: 1,
      favorite: false,
      hidden: false,
      playtime_secs: 0,
      last_played_at: null,
      default_target_id: "rom:gc-mp-usa",
      locked_fields: 0,
      created_at: 1764000500,
      updated_at: 1764000500,
    },
    {
      id: "switch:unscraped-indie-prototype",
      title: "Unscraped Indie Prototype",
      sort_title: "Unscraped Indie Prototype",
      platform_id: "switch",
      release_year: null,
      developer: null,
      publisher: null,
      description: null,
      genres: [],
      max_players: null,
      favorite: false,
      hidden: false,
      playtime_secs: 0,
      last_played_at: null,
      default_target_id: "rom:switch-proto",
      locked_fields: 0,
      created_at: 1764000600,
      updated_at: 1764000600,
    },
  ];

  const targetsByGame: Record<string, GameDetails_Serialize["targets"]> = {
    "windows:the-witcher-3-wild-hunt": [
      {
        id: "steam:292030",
        game_id: "windows:the-witcher-3-wild-hunt",
        source: { kind: "steam", app_id: "292030", install_dir: "C:\\Steam\\The Witcher 3" },
        label: "Steam",
        region: null,
        installed: true,
        pre_launch_cmd: null,
        post_exit_cmd: null,
      },
      {
        id: "gog:1207664643",
        game_id: "windows:the-witcher-3-wild-hunt",
        source: { kind: "gog", product_id: "1207664643", install_dir: "D:\\GOG\\Witcher3", executable: "witcher3.exe" },
        label: "GOG (DRM-Free)",
        region: null,
        installed: true,
        pre_launch_cmd: null,
        post_exit_cmd: null,
      },
    ],
    "snes:chrono-trigger": [
      {
        id: "rom:snes-chrono-usa",
        game_id: "snes:chrono-trigger",
        source: { kind: "emulator", emulator_id: "retroarch", core_name: "snes9x_libretro", rom_path: "D:\\ROMs\\SNES\\Chrono Trigger (USA).sfc", disc_paths: [] },
        label: "USA",
        region: "USA",
        installed: true,
        pre_launch_cmd: null,
        post_exit_cmd: null,
      },
      {
        id: "rom:snes-chrono-jp",
        game_id: "snes:chrono-trigger",
        source: { kind: "emulator", emulator_id: "retroarch", core_name: "snes9x_libretro", rom_path: "D:\\ROMs\\SNES\\Chrono Trigger (Japan).sfc", disc_paths: [] },
        label: "Japan",
        region: "Japan",
        installed: true,
        pre_launch_cmd: null,
        post_exit_cmd: null,
      },
    ],
    "ps1:final-fantasy-vii": [
      {
        id: "rom:ps1-ff7-m3u",
        game_id: "ps1:final-fantasy-vii",
        source: {
          kind: "emulator",
          emulator_id: "duckstation",
          core_name: null,
          rom_path: "D:\\ROMs\\PS1\\Final Fantasy VII (USA).m3u",
          disc_paths: ["Disc 1.chd", "Disc 2.chd", "Disc 3.chd"],
        },
        label: "USA · 3-Disc (.m3u)",
        region: "USA",
        installed: true,
        pre_launch_cmd: null,
        post_exit_cmd: null,
      },
    ],
    "windows:hades": [
      {
        id: "epic:minos",
        game_id: "windows:hades",
        source: { kind: "epic", app_name: "Minos", catalog_namespace: "ns1", catalog_item_id: "id1", install_dir: "C:\\Games\\Hades", executable: "Hades.exe" },
        label: "Epic Games",
        region: null,
        installed: true,
        pre_launch_cmd: null,
        post_exit_cmd: null,
      },
    ],
    "snes:super-mario-kart": [
      {
        id: "rom:snes-smk-usa",
        game_id: "snes:super-mario-kart",
        source: { kind: "emulator", emulator_id: "retroarch", core_name: "snes9x_libretro", rom_path: "D:\\ROMs\\SNES\\Super Mario Kart (USA).sfc", disc_paths: [] },
        label: "USA",
        region: "USA",
        installed: true,
        pre_launch_cmd: null,
        post_exit_cmd: null,
      },
    ],
    "gamecube:metroid-prime": [
      {
        id: "rom:gc-mp-usa",
        game_id: "gamecube:metroid-prime",
        source: { kind: "emulator", emulator_id: "dolphin", core_name: null, rom_path: "D:\\ROMs\\GC\\Metroid Prime (USA).rvz", disc_paths: [] },
        label: "USA",
        region: "USA",
        installed: true,
        pre_launch_cmd: null,
        post_exit_cmd: null,
      },
    ],
    "switch:unscraped-indie-prototype": [
      {
        id: "rom:switch-proto",
        game_id: "switch:unscraped-indie-prototype",
        source: { kind: "emulator", emulator_id: "ryujinx", core_name: null, rom_path: "D:\\ROMs\\Switch\\Prototype.nsp", disc_paths: [] },
        label: "ROM",
        region: null,
        installed: true,
        pre_launch_cmd: null,
        post_exit_cmd: null,
      },
    ],
  };

  const emulators: EmulatorProfile_Serialize[] = [
    { id: "retroarch", name: "RetroArch", kind: "retro_arch", executable_path: "C:\\RetroArch\\retroarch.exe", default_args: "-f -L \"{core}\" \"{rom}\"", core_name: "snes9x_libretro", supported_platforms: ["nes", "snes", "n64", "ps1"], supported_extensions: ["sfc", "nes", "chd", "m3u"], built_in: true },
    { id: "dolphin", name: "Dolphin", kind: "standalone", executable_path: null, default_args: "-b -e \"{rom}\"", core_name: null, supported_platforms: ["gamecube", "wii"], supported_extensions: ["rvz", "iso"], built_in: true },
    { id: "duckstation", name: "DuckStation", kind: "standalone", executable_path: null, default_args: "-batch -fullscreen \"{rom}\"", core_name: null, supported_platforms: ["ps1"], supported_extensions: ["m3u", "chd", "cue"], built_in: true },
    { id: "pcsx2", name: "PCSX2", kind: "standalone", executable_path: null, default_args: "-batch -fullscreen \"{rom}\"", core_name: null, supported_platforms: ["ps2"], supported_extensions: ["chd", "iso"], built_in: true },
  ];

  const enforceUnlocked = () => {
    if (config.kiosk_locked && mockPinPlain) {
      throw new Error("Kiosk mode is locked; unlock with PIN before performing this action");
    }
  };

  return {
    async getBootstrap() {
      return {
        version: "0.1.0",
        target_platform: "browser-dev-mock",
        paths: {
          data_dir: "%LOCALAPPDATA%\\MegaBox",
          db_path: "%LOCALAPPDATA%\\MegaBox\\catalog.db",
          settings_path: "%LOCALAPPDATA%\\MegaBox\\settings.toml",
          themes_dir: "%LOCALAPPDATA%\\MegaBox\\themes",
          default_media_root: "%LOCALAPPDATA%\\MegaBox\\media",
          portable: false,
        },
        config: { ...config },
        kiosk: { pin_configured: mockPinPlain !== null, locked: config.kiosk_locked },
        themes: BUILT_IN_THEMES,
        platforms,
        collections,
        total_games: games.length,
      };
    },
    async saveSettings(next) {
      enforceUnlocked();
      config = { ...config, ...next, kiosk_pin_hash: config.kiosk_pin_hash, kiosk_locked: config.kiosk_locked };
      return { ...config };
    },
    async completeOnboarding(activeTheme, mediaRoot) {
      config = { ...config, active_theme: activeTheme, media_root: mediaRoot, onboarding_completed: true };
      return { ...config };
    },
    async kioskSetPin(pin) {
      enforceUnlocked();
      const norm = pin.trim().toUpperCase();
      if (!/^[0-9UDLRABXY]{4}$/.test(norm)) {
        throw new Error("PIN must be 4 valid digits or controller buttons");
      }
      mockPinPlain = norm;
      config = { ...config, kiosk_pin_hash: "$argon2id$mock", kiosk_locked: true };
      return { pin_configured: true, locked: true };
    },
    async kioskUnlock(pin) {
      if (!mockPinPlain) return { pin_configured: false, locked: false };
      if (pin.trim().toUpperCase() !== mockPinPlain) {
        throw new Error("Incorrect PIN");
      }
      config = { ...config, kiosk_locked: false };
      return { pin_configured: true, locked: false };
    },
    async kioskLock() {
      if (!mockPinPlain) throw new Error("Configure a 4-digit Kiosk PIN first");
      config = { ...config, kiosk_locked: true, show_hidden_games: false };
      return { pin_configured: true, locked: true };
    },
    async queryGames(q) {
      const search = q.search?.trim().toLowerCase() ?? "";
      return games
        .filter((g) => {
          if (!q.include_hidden && g.hidden) return false;
          if (q.platform_id && g.platform_id !== q.platform_id) return false;
          if (q.favorites_only && !g.favorite) return false;
          if (search && !`${g.title} ${g.developer ?? ""} ${g.genres.join(" ")}`.toLowerCase().includes(search)) {
            return false;
          }
          return true;
        })
        .sort((a, b) => {
          if (q.sort_by === "last_played_desc") {
            return (b.last_played_at ?? -1) - (a.last_played_at ?? -1);
          }
          if (q.sort_by === "playtime_desc") {
            return (b.playtime_secs ?? 0) - (a.playtime_secs ?? 0);
          }
          return a.sort_title.localeCompare(b.sort_title);
        });
    },
    async getGameDetails(gameId) {
      const game = games.find((g) => g.id === gameId);
      if (!game) return null;
      const plat = platforms.find((p) => p.id === game.platform_id) ?? platforms[0];
      return {
        game: { ...game },
        platform_name: plat.name,
        box_profile: plat.box_profile,
        targets: targetsByGame[game.id] ?? [],
        media: {},
        collection_ids: [],
      };
    },
    async updateGameMetadata(gameId, patch) {
      enforceUnlocked();
      const idx = games.findIndex((g) => g.id === gameId);
      if (idx < 0) throw new Error("Game not found");
      const g = games[idx];
      if (patch.title) g.title = patch.title.trim();
      if (patch.release_year !== undefined) g.release_year = patch.release_year;
      if (patch.developer !== undefined) g.developer = patch.developer;
      if (patch.publisher !== undefined) g.publisher = patch.publisher;
      if (patch.description !== undefined) g.description = patch.description;
      if (patch.genres) g.genres = patch.genres;
      if (patch.lock_edited_fields) g.locked_fields |= 1 | 2 | 4;
      return { ...g };
    },
    async setGameFavorite(gameId, favorite) {
      const g = games.find((x) => x.id === gameId);
      if (g) g.favorite = favorite;
    },
    async setGameHidden(gameId, hidden) {
      enforceUnlocked();
      const g = games.find((x) => x.id === gameId);
      if (g) g.hidden = hidden;
    },
    async setDefaultTarget(gameId, targetId) {
      const g = games.find((x) => x.id === gameId);
      if (g) g.default_target_id = targetId;
    },
    async listCollections() {
      return [...collections];
    },
    async saveCollection(col) {
      enforceUnlocked();
      const c: Collection_Serialize = {
        id: col.id,
        name: col.name,
        kind: col.kind,
        smart_rule: (col.smart_rule as Collection_Serialize["smart_rule"]) ?? null,
        pinned: col.pinned,
      };
      const idx = collections.findIndex((x) => x.id === c.id);
      if (idx >= 0) collections[idx] = c;
      else collections.push(c);
      return c;
    },
    async queryCollectionGames(collectionId, includeHidden) {
      const visible = games.filter((g) => includeHidden || !g.hidden);
      if (collectionId === "smart:favorites") return visible.filter((g) => g.favorite);
      if (collectionId === "smart:couch-coop") return visible.filter((g) => (g.max_players ?? 0) >= 2);
      if (collectionId === "smart:never-played") return visible.filter((g) => (g.playtime_secs ?? 0) === 0 && !g.last_played_at);
      return visible;
    },
    async detectStorefronts() {
      return { steam_roots: ["C:\\Program Files (x86)\\Steam"], epic_detected: true, gog_detected: true };
    },
    async scanLibrary() {
      return { games_added: 0, games_updated: games.length, targets_linked: 9, media_linked: 0, warnings: [] };
    },
    async listEmulators() {
      return [...emulators];
    },
    async saveEmulator(emu) {
      enforceUnlocked();
      const saved: EmulatorProfile_Serialize = {
        id: emu.id,
        name: emu.name,
        kind: emu.kind,
        executable_path: emu.executable_path ?? null,
        default_args: emu.default_args,
        core_name: emu.core_name ?? null,
        supported_platforms: emu.supported_platforms,
        supported_extensions: emu.supported_extensions,
        built_in: emu.built_in,
      };
      const idx = emulators.findIndex((e) => e.id === saved.id);
      if (idx >= 0) emulators[idx] = saved;
      else emulators.push(saved);
      return saved;
    },
    async getScraperStatuses() {
      const has = (...keys: SecretKey[]) =>
        keys.every((k) => secretSet.has(k)) ? ({ state: "ready" } as const) : ({ state: "not_configured" } as const);
      return [
        { id: "local_media", name: "Local Media & Steam Cache", requires_credentials: false, required_keys: [], status: { state: "ready" } },
        { id: "launch_box_db", name: "LaunchBox GamesDB (Public XML)", requires_credentials: false, required_keys: [], status: { state: "not_configured" } },
        { id: "steam_grid_db", name: "SteamGridDB", requires_credentials: true, required_keys: ["steam_grid_db_api_key"], status: has("steam_grid_db_api_key") },
        { id: "igdb", name: "IGDB (Twitch API)", requires_credentials: true, required_keys: ["igdb_client_id", "igdb_client_secret"], status: has("igdb_client_id", "igdb_client_secret") },
        { id: "screen_scraper", name: "ScreenScraper", requires_credentials: true, required_keys: ["screen_scraper_dev_id", "screen_scraper_dev_password", "screen_scraper_user", "screen_scraper_password"], status: has("screen_scraper_dev_id", "screen_scraper_dev_password", "screen_scraper_user", "screen_scraper_password") },
        { id: "emu_movies", name: "EmuMovies", requires_credentials: true, required_keys: ["emu_movies_user", "emu_movies_password"], status: has("emu_movies_user", "emu_movies_password") },
      ];
    },
    async setScraperSecret(key, value) {
      enforceUnlocked();
      if (value.trim()) secretSet.add(key);
    },
    async clearScraperSecret(key) {
      enforceUnlocked();
      secretSet.delete(key);
    },
    async launchGame(gameId, targetId) {
      for (const cb of sessionListeners) {
        cb({ status: "running", game_id: gameId, target_id: targetId, tracked: true, message: null });
      }
      setTimeout(() => {
        for (const cb of sessionListeners) {
          cb({ status: "idle", game_id: gameId, target_id: targetId, tracked: true, message: "Mock session finished" });
        }
      }, 900);
    },
    async listMonitors() {
      return [
        { id: "monitor-0", name: "Primary 4K TV (HDMI 1)", width: 3840, height: 2160, x: 0, y: 0, primary: true },
        { id: "monitor-1", name: "Desktop OLED (DP 1)", width: 2560, height: 1440, x: 3840, y: 0, primary: false },
      ];
    },
    async setFullscreenOnMonitor() {},
    async getMasterVolume() {
      return { ...volume };
    },
    async setMasterVolume(level, muted) {
      volume = { level: Math.max(0, Math.min(1, level)), muted, supported: true };
      return { ...volume };
    },
    async powerAction(action) {
      if (action === "restart" || action === "shutdown") enforceUnlocked();
    },
    async checkForUpdate() {
      return { current_version: "0.1.0", latest_version: null, update_available: false, release_url: null };
    },
    async onGamepadEvent() {
      return () => {};
    },
    async onSessionState(cb) {
      sessionListeners.add(cb);
      return () => {
        sessionListeners.delete(cb);
      };
    },
  };
}

function createTauriApi(): MegaBoxApi {
  return {
    getBootstrap: () => commands.getBootstrap(),
    saveSettings: (next) => commands.saveSettings(next),
    completeOnboarding: (theme, mediaRoot) => commands.completeOnboarding(theme, mediaRoot),
    kioskSetPin: (pin) => commands.kioskSetPin(pin),
    kioskUnlock: (pin) => commands.kioskUnlock(pin),
    kioskLock: () => commands.kioskLock(),
    queryGames: (query) => commands.queryGames(query),
    getGameDetails: (gameId) => commands.getGameDetails(gameId),
    updateGameMetadata: (gameId, patch) => commands.updateGameMetadata(gameId, patch),
    setGameFavorite: async (gameId, fav) => {
      await commands.setGameFavorite(gameId, fav);
    },
    setGameHidden: async (gameId, hidden) => {
      await commands.setGameHidden(gameId, hidden);
    },
    setDefaultTarget: async (gameId, targetId) => {
      await commands.setDefaultTarget(gameId, targetId);
    },
    listCollections: () => commands.listCollections(),
    saveCollection: (col) => commands.saveCollection(col),
    queryCollectionGames: (id, inc) => commands.queryCollectionGames(id, inc),
    detectStorefronts: () => commands.detectStorefronts(),
    scanLibrary: () => commands.scanLibrary(),
    listEmulators: () => commands.listEmulators(),
    saveEmulator: (emu) => commands.saveEmulator(emu),
    getScraperStatuses: () => commands.getScraperStatuses(),
    setScraperSecret: async (k, v) => {
      await commands.setScraperSecret(k, v);
    },
    clearScraperSecret: async (k) => {
      await commands.clearScraperSecret(k);
    },
    launchGame: async (gameId, targetId) => {
      await commands.launchGame(gameId, targetId);
    },
    listMonitors: () => commands.listMonitors(),
    setFullscreenOnMonitor: async (idx, fs) => {
      await commands.setFullscreenOnMonitor(idx, fs);
    },
    getMasterVolume: () => commands.getMasterVolume(),
    setMasterVolume: (level, muted) => commands.setMasterVolume(level, muted),
    powerAction: async (action) => {
      await commands.powerAction(action);
    },
    checkForUpdate: () => commands.checkForUpdate(),
    onGamepadEvent: async (cb) => {
      const unlisten = await events.gamepadEvent.listen((e) => cb(e.payload));
      return unlisten;
    },
    onSessionState: async (cb) => {
      const unlisten = await events.sessionStateEvent.listen((e) => cb(e.payload));
      return unlisten;
    },
  };
}

export const api: MegaBoxApi = isTauriRuntime() ? createTauriApi() : createMockApi();
