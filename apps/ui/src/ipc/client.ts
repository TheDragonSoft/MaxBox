import {
  commands,
  events,
  type AddCustomGameRequest_Deserialize,
  type AppConfig_Deserialize,
  type AppConfig_Serialize,
  type BootstrapSnapshot_Serialize,
  type Collection_Deserialize,
  type Collection_Serialize,
  type DetectedStorefronts,
  type EmulatorProfile_Deserialize,
  type EmulatorProfile_Serialize,
  type GameArtwork_Serialize,
  type GameCard_Serialize,
  type GameDetails_Serialize,
  type GameMetadataPatch_Deserialize,
  type GameQuery_Deserialize,
  type Game_Serialize,
  type GamepadEvent,
  type ImportReport,
  type KioskStatus,
  type MediaAssetKind,
  type MonitorInfo,
  type PowerAction,
  type RaAchievementChip,
  type RaGameProgress,
  type RaProgressResult,
  type RaProgressState,
  type ScrapeGameReport,
  type ScraperProviderId,
  type ScraperProviderInfo,
  type SecretKey,
  type ScrapeProgressEvent,
  type SessionStateEvent_Serialize,
  type ThemeManifest,
  type UpdateCheckResult_Serialize,
  type VolumeState,
} from "../bindings";
import { makeMockHeader, makeMockHero, makeMockLogo, makeMockPoster, type MockArtSpec } from "./mockArt";
import { MOCK_VIDEO_SNAP_DATA_URL } from "./mockVideo";
import { MOCK_MUSIC_DATA_URL } from "./mockAudio";

export function isTauriRuntime(): boolean {
  if (import.meta.env.VITE_MOCK_MODE === "1") return false;
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

/** Converts a local media asset path into a `maxbox-media://` Range-streamable URL inside Tauri. */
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
  const normalized = rawPath.replace(/\\/g, "/").replace(/^\/+/, "");
  const encoded = normalized
    .split("/")
    .map((seg) => encodeURIComponent(seg))
    .join("/");
  const isWin = typeof navigator !== "undefined" && /Windows/i.test(navigator.userAgent);
  return isWin
    ? `http://maxbox-media.localhost/${encoded}`
    : `maxbox-media://localhost/${encoded}`;
}

export interface MaxBoxApi {
  getBootstrap(): Promise<BootstrapSnapshot_Serialize>;
  saveSettings(next: AppConfig_Deserialize): Promise<AppConfig_Serialize>;
  completeOnboarding(activeTheme: string, mediaRoot: string | null): Promise<AppConfig_Serialize>;
  kioskSetPin(pin: string): Promise<KioskStatus>;
  kioskUnlock(pin: string): Promise<KioskStatus>;
  kioskLock(): Promise<KioskStatus>;
  queryGames(query: GameQuery_Deserialize): Promise<GameCard_Serialize[]>;
  addCustomGame(req: AddCustomGameRequest_Deserialize): Promise<GameDetails_Serialize>;
  setGameArtwork(gameId: string, kind: MediaAssetKind, sourcePath: string): Promise<GameDetails_Serialize>;
  removeGame(gameId: string): Promise<boolean>;
  pickFile(kind: "executable" | "image" | "rom" | "folder"): Promise<string | null>;
  getGameDetails(gameId: string): Promise<GameDetails_Serialize | null>;
  updateGameMetadata(gameId: string, patch: GameMetadataPatch_Deserialize): Promise<Game_Serialize>;
  setGameFavorite(gameId: string, favorite: boolean): Promise<void>;
  setGameHidden(gameId: string, hidden: boolean): Promise<void>;
  setDefaultTarget(gameId: string, targetId: string): Promise<void>;
  setLaunchTargetHooks(gameId: string, targetId: string, preLaunchCmd: string | null, postExitCmd: string | null): Promise<GameDetails_Serialize>;
  listCollections(): Promise<Collection_Serialize[]>;
  saveCollection(col: Collection_Deserialize): Promise<Collection_Serialize>;
  queryCollectionGames(collectionId: string, includeHidden: boolean): Promise<GameCard_Serialize[]>;
  detectStorefronts(): Promise<DetectedStorefronts>;
  scanLibrary(): Promise<ImportReport>;
  listEmulators(): Promise<EmulatorProfile_Serialize[]>;
  saveEmulator(emu: EmulatorProfile_Deserialize): Promise<EmulatorProfile_Serialize>;
  getScraperStatuses(): Promise<ScraperProviderInfo[]>;
  setScraperSecret(key: SecretKey, value: string): Promise<void>;
  clearScraperSecret(key: SecretKey): Promise<void>;
  scrapeGame(gameId: string): Promise<ScrapeGameReport>;
  getRaProgress(gameId: string): Promise<RaProgressResult>;
  setGameRaMatch(gameId: string, raGameId: number | null): Promise<void>;
  launchGame(gameId: string, targetId: string | null): Promise<void>;
  listMonitors(): Promise<MonitorInfo[]>;
  setFullscreenOnMonitor(monitorIndex: number, fullscreen: boolean): Promise<void>;
  getMasterVolume(): Promise<VolumeState>;
  setMasterVolume(level: number, muted: boolean): Promise<VolumeState>;
  powerAction(action: PowerAction): Promise<void>;
  checkForUpdate(): Promise<UpdateCheckResult_Serialize>;
  onGamepadEvent(cb: (ev: GamepadEvent) => void): Promise<() => void>;
  onSessionState(cb: (ev: SessionStateEvent_Serialize) => void): Promise<() => void>;
  onScrapeProgress(cb: (ev: ScrapeProgressEvent) => void): Promise<() => void>;
}

const MOCK_ART_SPECS: Record<string, MockArtSpec> = {
  "windows:the-witcher-3-wild-hunt": {
    title: "THE WITCHER 3",
    tagline: "WILD HUNT · RPG",
    c1: "#2a161b",
    c2: "#0f151d",
    accent: "#e25845",
  },
  "windows:hades": {
    title: "HADES",
    tagline: "SUPERGIANT · ROGUELIKE",
    c1: "#3b1318",
    c2: "#12101a",
    accent: "#f59e0b",
  },
  "windows:celeste": {
    title: "CELESTE",
    tagline: "CUSTOM · NON-STEAM",
    c1: "#1c2848",
    c2: "#141024",
    accent: "#60a5fa",
  },
  "snes:chrono-trigger": {
    title: "CHRONO TRIGGER",
    tagline: "SUPER NINTENDO · 1995",
    c1: "#142e47",
    c2: "#0d1624",
    accent: "#38bdf8",
  },
  "ps1:final-fantasy-vii": {
    title: "FINAL FANTASY VII",
    tagline: "PLAYSTATION · 3-DISC",
    c1: "#0f2e30",
    c2: "#0c141c",
    accent: "#2dd4bf",
  },
  "snes:super-mario-kart": {
    title: "SUPER MARIO KART",
    tagline: "SUPER NINTENDO · CO-OP",
    c1: "#3a2210",
    c2: "#161a24",
    accent: "#fbbf24",
  },
  "gamecube:metroid-prime": {
    title: "METROID PRIME",
    tagline: "GAMECUBE · DOLPHIN",
    c1: "#2b1636",
    c2: "#0e1520",
    accent: "#c084fc",
  },
};

function buildMockArtwork(gameId: string, overrides?: Partial<GameArtwork_Serialize>): GameArtwork_Serialize {
  const spec = MOCK_ART_SPECS[gameId];
  const base: GameArtwork_Serialize = spec
    ? {
        cover: makeMockPoster(spec),
        header: makeMockHeader(spec),
        hero: makeMockHero(spec),
        logo: makeMockLogo(spec),
        video: MOCK_VIDEO_SNAP_DATA_URL,
      }
    : { cover: null, header: null, hero: null, logo: null, video: null };
  return { ...base, ...overrides };
}

function slugifyMock(platform: string, title: string): string {
  const clean = (s: string) =>
    s
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
  return `${clean(platform)}:${clean(title)}`;
}

/* --- RetroAchievements mock data (procedural, clearly local — no real RA data) --- */

function raProgressResult(state: RaProgressState, progress: RaGameProgress | null): RaProgressResult {
  return { state, message: null, progress };
}

function mockRaChip(
  id: number,
  title: string,
  description: string,
  points: number,
  earned: boolean,
  dateEarned: string | null,
): RaAchievementChip {
  // badge_url stays null: the mock never fabricates badge assets.
  return { id, title, description, points, earned, date_earned: dateEarned, badge_url: null };
}

const MOCK_RA_PROGRESS: Record<string, RaGameProgress> = {
  "windows:the-witcher-3-wild-hunt": {
    game_id: 1001,
    title: "The Witcher 3: Wild Hunt",
    total_achievements: 46,
    earned_achievements: 30,
    chips: [
      mockRaChip(1, "Killed a Fiend", "Defeat a fiend in the wilds of Velen.", 10, true, "2026-11-20 14:02:11"),
      mockRaChip(2, "Ashes to Ashes", "Complete the Velen story arc.", 10, true, "2026-11-21 09:14:37"),
      mockRaChip(3, "Assassin of Kings", "Finish the second act of the main story.", 25, true, "2026-11-22 21:05:12"),
      mockRaChip(4, "Weatherman", "Cast each of the five witcher signs at least once.", 5, true, "2026-11-23 11:48:29"),
      mockRaChip(5, "Gwent Grandmaster", "Beat every gwent player in the Northern Kingdoms.", 50, true, "2026-11-24 16:30:00"),
      mockRaChip(6, "Monster Hunter", "Complete a contract from every notice board.", 25, true, "2026-11-25 08:19:54"),
      mockRaChip(7, "Card Collector", "Acquire every gwent card in the base game.", 50, false, null),
      mockRaChip(8, "Mutant", "Unlock every mutation slot.", 25, false, null),
      mockRaChip(9, "Walked the Path", "Reach experience level 50.", 100, false, null),
      mockRaChip(10, "The Witcher", "Complete the main story on any difficulty.", 100, false, null),
    ],
  },
  "snes:chrono-trigger": {
    game_id: 1002,
    title: "Chrono Trigger",
    total_achievements: 39,
    earned_achievements: 24,
    chips: [
      mockRaChip(1, "Millennial Fair Champion", "Win the soda-chugging contest at the fair.", 5, true, "2026-11-26 12:00:45"),
      mockRaChip(2, "Off to 600 AD", "Travel to the Middle Ages for the first time.", 10, true, "2026-11-26 13:22:10"),
      mockRaChip(3, "Knight of Guardia", "Recruit Frog to the party.", 10, true, "2026-11-26 18:41:33"),
      mockRaChip(4, "Robo Rebooted", "Repair Robo in the Proto Dome.", 10, true, "2026-11-27 09:15:02"),
      mockRaChip(5, "Strongest of the Braves", "Recruit Ayla after the Dactyl nest.", 10, true, "2026-11-27 14:07:19"),
      mockRaChip(6, "Jet Bike Veteran", "Beat Johnny's jet-bike race without crashing.", 15, true, "2026-11-27 19:52:40"),
      mockRaChip(7, "Dream Team", "Recruit every playable character.", 25, false, null),
      mockRaChip(8, "Rainbow Blade", "Forge the Rainbow sword from the Rainbow Shell.", 25, false, null),
      mockRaChip(9, "Time Courier", "Complete every optional side quest across the eras.", 50, false, null),
      mockRaChip(10, "Lavos Slayer", "Defeat Lavos and save the timeline.", 100, false, null),
    ],
  },
};

function createMockApi(): MaxBoxApi {
  let config: AppConfig_Serialize = {
    media_root: null,
    active_theme: "steam-dark",
    default_view: "cover_wall",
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
    scrape_after_import: true,
    attract_mode_enabled: true,
    box_3d_enabled: false,
    background_music_enabled: true,
  };
  let mockPinPlain: string | null = null;
  let volume: VolumeState = { level: 0.78, muted: false, supported: true };
  const secretSet = new Set<SecretKey>();
  const sessionListeners = new Set<(ev: SessionStateEvent_Serialize) => void>();
  const customArtworkOverrides: Record<string, Partial<GameArtwork_Serialize>> = {};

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
      ra_game_id: null,
      created_at: 1764000000,
      updated_at: 1764100000,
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
      ra_game_id: null,
      created_at: 1764000300,
      updated_at: 1764099000,
    },
    {
      id: "windows:celeste",
      title: "Celeste",
      sort_title: "Celeste",
      platform_id: "windows",
      release_year: 2018,
      developer: "Maddy Makes Games",
      publisher: "Maddy Makes Games",
      description: "Hand-crafted precision platformer scaling Celeste Mountain.",
      genres: ["Platformer", "Indie"],
      max_players: 1,
      favorite: true,
      hidden: false,
      playtime_secs: 18900,
      last_played_at: 1764097000,
      default_target_id: "custom:windows-celeste",
      locked_fields: 0,
      ra_game_id: null,
      created_at: 1764000350,
      updated_at: 1764097000,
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
      ra_game_id: null,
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
      ra_game_id: null,
      created_at: 1764000200,
      updated_at: 1764090000,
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
      ra_game_id: null,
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
      ra_game_id: null,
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
      ra_game_id: null,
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
    "windows:celeste": [
      {
        id: "custom:windows-celeste",
        game_id: "windows:celeste",
        source: { kind: "standalone", exe_path: "D:\\Games\\Celeste\\Celeste.exe", args: [], working_dir: "D:\\Games\\Celeste" },
        label: "Custom / Non-Steam",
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

  // Built-in theme manifests are metadata only (tokens {} + default layout);
  // the real palettes live in the UI token engine.
  const themes: ThemeManifest[] = [
    { id: "steam-dark", name: "Steam Dark", description: "Crisp Steam Big Picture slate with electric blue focus rings.", built_in: true, tokens: {}, layout: { wheel_curve: "subtle", card_radius_px: 12, blur_strength_px: 18, show_video_backdrop: true } },
    { id: "neon-arcade", name: "Neon Arcade", description: "Obsidian cabinet contrast with cyan & magenta Big Box wheel curvature.", built_in: true, tokens: {}, layout: { wheel_curve: "arcade", card_radius_px: 16, blur_strength_px: 12, show_video_backdrop: true } },
    { id: "clean-glass", name: "Clean Glass", description: "Minimal frosted glass panels letting game hero art & video snaps shine.", built_in: true, tokens: {}, layout: { wheel_curve: "flat", card_radius_px: 18, blur_strength_px: 26, show_video_backdrop: true } },
  ];

  const enforceUnlocked = () => {
    if (config.kiosk_locked && mockPinPlain) {
      throw new Error("Kiosk mode is locked; unlock with PIN before performing this action");
    }
  };

  const toCard = (g: Game_Serialize): GameCard_Serialize => {
    const plat = platforms.find((p) => p.id === g.platform_id) ?? platforms[0];
    const targets = targetsByGame[g.id] ?? [];
    const sourceKinds = Array.from(new Set(targets.map((t) => t.source.kind)));
    return {
      game: { ...g },
      platform_name: plat.name,
      artwork: buildMockArtwork(g.id, customArtworkOverrides[g.id]),
      source_kinds: sourceKinds,
      target_count: targets.length,
    };
  };

  return {
    async getBootstrap() {
      return {
        version: "0.3.0",
        target_platform: "browser-dev-mock",
        paths: {
          data_dir: "%LOCALAPPDATA%\\MaxBox",
          db_path: "%LOCALAPPDATA%\\MaxBox\\catalog.db",
          settings_path: "%LOCALAPPDATA%\\MaxBox\\settings.toml",
          themes_dir: "%LOCALAPPDATA%\\MaxBox\\themes",
          default_media_root: "%LOCALAPPDATA%\\MaxBox\\media",
          portable: false,
        },
        config: { ...config },
        kiosk: { pin_configured: mockPinPlain !== null, locked: config.kiosk_locked },
        themes,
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
          const targets = targetsByGame[g.id] ?? [];
          if (q.installed_only && !targets.some((t) => t.installed)) return false;
          if (q.source_kind && !targets.some((t) => t.source.kind === q.source_kind)) return false;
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
          if (q.sort_by === "recently_added_desc") {
            return (b.created_at ?? 0) - (a.created_at ?? 0);
          }
          return a.sort_title.localeCompare(b.sort_title);
        })
        .map(toCard);
    },
    async addCustomGame(req) {
      enforceUnlocked();
      const title = req.title.trim();
      if (!title) throw new Error("Game title cannot be blank");
      const exe = req.exe_or_rom_path.trim();
      if (!exe) throw new Error("Executable or ROM path cannot be blank");
      const platformId = req.platform_id.trim() || "windows";
      const id = slugifyMock(platformId, title);
      const now = Math.floor(Date.now() / 1000);
      const targetId = `custom:${id.replace(":", "-")}`;

      const newGame: Game_Serialize = {
        id,
        title,
        sort_title: title.replace(/^the\s+/i, ""),
        platform_id: platformId,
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
        default_target_id: targetId,
        locked_fields: 1,
        ra_game_id: null,
        created_at: now,
        updated_at: now,
      };
      const existingIdx = games.findIndex((g) => g.id === id);
      if (existingIdx >= 0) games[existingIdx] = newGame;
      else games.unshift(newGame);

      targetsByGame[id] = [
        {
          id: targetId,
          game_id: id,
          source: req.emulator_id
            ? {
                kind: "emulator",
                emulator_id: req.emulator_id,
                core_name: req.core_name ?? null,
                rom_path: exe,
                disc_paths: [],
              }
            : {
                kind: "standalone",
                exe_path: exe,
                args: req.args ?? [],
                working_dir: req.working_dir ?? null,
              },
          label: req.emulator_id ? `Emulator (${req.emulator_id})` : "Custom / Non-Steam",
          region: null,
          installed: true,
          pre_launch_cmd: null,
          post_exit_cmd: null,
        },
      ];

      if (req.cover_path || req.header_path || req.hero_path || req.logo_path) {
        customArtworkOverrides[id] = {
          ...(req.cover_path ? { cover: req.cover_path } : {}),
          ...(req.header_path ? { header: req.header_path } : {}),
          ...(req.hero_path ? { hero: req.hero_path } : {}),
          ...(req.logo_path ? { logo: req.logo_path } : {}),
        };
      }
      const details = await this.getGameDetails(id);
      if (!details) throw new Error("Failed to load added game");
      return details;
    },
    async setGameArtwork(gameId, kind, sourcePath) {
      enforceUnlocked();
      const cur = customArtworkOverrides[gameId] ?? {};
      if (kind === "box_front") cur.cover = sourcePath;
      else if (kind === "header") cur.header = sourcePath;
      else if (kind === "hero") cur.hero = sourcePath;
      else if (kind === "clear_logo") cur.logo = sourcePath;
      customArtworkOverrides[gameId] = cur;
      const details = await this.getGameDetails(gameId);
      if (!details) throw new Error("Game not found");
      return details;
    },
    async removeGame(gameId) {
      enforceUnlocked();
      const idx = games.findIndex((g) => g.id === gameId);
      if (idx < 0) return false;
      games.splice(idx, 1);
      delete targetsByGame[gameId];
      return true;
    },
    async pickFile(kind) {
      if (kind === "executable") return "D:\\Games\\HollowKnight\\hollow_knight.exe";
      if (kind === "rom") return "D:\\ROMs\\SNES\\Super Metroid (USA).sfc";
      if (kind === "image") return makeMockPoster({ title: "CUSTOM ART", tagline: "USER COVER", c1: "#1c334a", c2: "#0e141b", accent: "#59bf40" });
      return "D:\\Games";
    },
    async getGameDetails(gameId) {
      const game = games.find((g) => g.id === gameId);
      if (!game) return null;
      const plat = platforms.find((p) => p.id === game.platform_id) ?? platforms[0];
      return {
        game: { ...game },
        platform_name: plat.name,
        box_profile: plat.box_profile,
        artwork: buildMockArtwork(game.id, customArtworkOverrides[game.id]),
        targets: targetsByGame[game.id] ?? [],
        // Only the Witcher 3 mock carries a music asset so its details page
        // mounts the background-music <audio> element for E2E assertions.
        media: ({
          ...(game.id === "windows:the-witcher-3-wild-hunt"
            ? {
                music: {
                  game_id: "windows:the-witcher-3-wild-hunt",
                  kind: "music",
                  path: MOCK_MUSIC_DATA_URL,
                  source: "local_media",
                  locked: false,
                },
              }
            : {}),
        } as GameDetails_Serialize["media"]),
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
      enforceUnlocked();
      const g = games.find((x) => x.id === gameId);
      if (g) g.default_target_id = targetId;
    },
    async setLaunchTargetHooks(gameId, targetId, preLaunchCmd, postExitCmd) {
      enforceUnlocked();
      const targets = targetsByGame[gameId];
      if (!targets) throw new Error(`Game not found: ${gameId}`);
      const target = targets.find((t) => t.id === targetId);
      if (!target) throw new Error(`Launch target not found: ${targetId}`);
      const normalize = (v: string | null) => {
        const trimmed = v?.trim();
        return trimmed ? trimmed : null;
      };
      target.pre_launch_cmd = normalize(preLaunchCmd);
      target.post_exit_cmd = normalize(postExitCmd);
      const details = await this.getGameDetails(gameId);
      if (!details) throw new Error(`Game not found: ${gameId}`);
      return details;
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
      let list = visible;
      if (collectionId === "smart:favorites") list = visible.filter((g) => g.favorite);
      else if (collectionId === "smart:couch-coop") list = visible.filter((g) => (g.max_players ?? 0) >= 2);
      else if (collectionId === "smart:never-played") list = visible.filter((g) => (g.playtime_secs ?? 0) === 0 && !g.last_played_at);
      return list.map(toCard);
    },
    async detectStorefronts() {
      return { steam_roots: ["C:\\Program Files (x86)\\Steam"], epic_detected: true, gog_detected: true };
    },
    async scanLibrary() {
      return { games_added: 0, games_updated: games.length, targets_linked: 10, media_linked: 0, warnings: [] };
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
        { id: "retro_achievements", name: "RetroAchievements", requires_credentials: true, required_keys: ["retro_achievements_user", "retro_achievements_api_key"], status: has("retro_achievements_user", "retro_achievements_api_key") },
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
    async scrapeGame(gameId) {
      enforceUnlocked();
      const g = games.find((x) => x.id === gameId);
      if (!g) throw new Error(`Game not found: ${gameId}`);
      if (g.id === "switch:unscraped-indie-prototype") {
        g.release_year ??= 2024;
        g.developer ??= "Independent Studio";
        g.description ??= "Untested prototype build rescued by the BYO-key scraper pass.";
        g.genres = g.genres.length ? g.genres : ["Indie"];
        customArtworkOverrides[g.id] = {
          cover: makeMockPoster({ title: "PROTOTYPE", tagline: "SCRAPED · INDIE", c1: "#233a2e", c2: "#0e1512", accent: "#8bd450" }),
          hero: makeMockHero({ title: "PROTOTYPE", tagline: "SCRAPED · INDIE", c1: "#233a2e", c2: "#0e1512", accent: "#8bd450" }),
        };
        return { metadata_updated: true, media_linked: 2, providers_used: ["steam_grid_db", "igdb"] as ScraperProviderId[], warnings: [] };
      }
      return { metadata_updated: false, media_linked: 0, providers_used: [] as ScraperProviderId[], warnings: ["No new artwork or metadata found"] };
    },
    async getRaProgress(gameId) {
      if (!secretSet.has("retro_achievements_user") || !secretSet.has("retro_achievements_api_key")) {
        return raProgressResult("not_configured", null);
      }
      const progress = MOCK_RA_PROGRESS[gameId];
      if (!progress) return raProgressResult("no_match", null);
      return raProgressResult("progress", progress);
    },
    async setGameRaMatch() {
      enforceUnlocked();
      // No-op success: the mock catalog has no RA match column to persist.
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
      return { current_version: "0.3.0", latest_version: null, update_available: false, release_url: null };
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
    async onScrapeProgress() {
      // Mock mode has no background scraper; nothing to subscribe to.
      return () => {};
    },
  };
}

function createTauriApi(): MaxBoxApi {
  return {
    getBootstrap: () => commands.getBootstrap(),
    saveSettings: (next) => commands.saveSettings(next),
    completeOnboarding: (theme, mediaRoot) => commands.completeOnboarding(theme, mediaRoot),
    kioskSetPin: (pin) => commands.kioskSetPin(pin),
    kioskUnlock: (pin) => commands.kioskUnlock(pin),
    kioskLock: () => commands.kioskLock(),
    queryGames: (query) => commands.queryGames(query),
    addCustomGame: (req) => commands.addCustomGame(req),
    setGameArtwork: (gameId, kind, sourcePath) => commands.setGameArtwork(gameId, kind, sourcePath),
    removeGame: (gameId) => commands.removeGame(gameId),
    pickFile: (kind) => commands.pickFile(kind),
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
    setLaunchTargetHooks: (gameId, targetId, preLaunchCmd, postExitCmd) => commands.setLaunchTargetHooks(gameId, targetId, preLaunchCmd, postExitCmd),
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
    scrapeGame: (gameId) => commands.scrapeGame(gameId),
    getRaProgress: (gameId) => commands.getRaProgress(gameId),
    setGameRaMatch: async (gameId, raGameId) => {
      await commands.setGameRaMatch(gameId, raGameId);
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
    onScrapeProgress: async (cb) => {
      const unlisten = await events.scrapeProgressEvent.listen((e) => cb(e.payload));
      return unlisten;
    },
  };
}

export const api: MaxBoxApi = isTauriRuntime() ? createTauriApi() : createMockApi();
