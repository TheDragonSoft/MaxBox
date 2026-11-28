/**
 * System Settings: left icon nav (mirroring console settings) with honest,
 * backend-backed pages on the right.
 */
import React from "react";
import { api } from "../ipc/client";
import type { DetectedStorefronts, EmulatorProfile_Serialize, MonitorInfo, ScraperProviderInfo } from "../bindings";
import { useMaxBoxStore } from "../store/useMaxBoxStore";
import { BpButton, BpToggle, SettingsRow, cx } from "../components/kit";
import { Icon, type IconName } from "../components/icons";
import { focusFirstIn } from "../input/focus";
import { BUILT_IN_THEME_IDS, resolveThemeId } from "../themes";

type SettingsPage =
  | "system"
  | "internet"
  | "storage"
  | "display"
  | "power"
  | "audio"
  | "controller"
  | "keyboard"
  | "customization"
  | "accessibility"
  | "notifications"
  | "friends"
  | "downloads"
  | "cloud"
  | "in-game";

const NAV: Array<{ id: SettingsPage; label: string; icon: IconName }> = [
  { id: "system", label: "System", icon: "settings" },
  { id: "internet", label: "Internet", icon: "wifi" },
  { id: "storage", label: "Storage", icon: "folder" },
  { id: "display", label: "Display", icon: "monitor" },
  { id: "power", label: "Power", icon: "power" },
  { id: "audio", label: "Audio", icon: "volume" },
  { id: "controller", label: "Controller", icon: "gamepad" },
  { id: "keyboard", label: "Keyboard", icon: "keyboard" },
  { id: "customization", label: "Customization", icon: "sliders" },
  { id: "accessibility", label: "Accessibility", icon: "accessibility" },
  { id: "notifications", label: "Notifications", icon: "bell" },
  { id: "friends", label: "Friends & Chat", icon: "users" },
  { id: "downloads", label: "Downloads", icon: "download" },
  { id: "cloud", label: "Cloud", icon: "cloud" },
  { id: "in-game", label: "In Game", icon: "film" },
];

export default function SettingsView() {
  const [page, setPage] = React.useState<SettingsPage>("system");
  const kioskLocked = useMaxBoxStore((s) => s.kiosk.locked);

  React.useEffect(() => {
    const raf = requestAnimationFrame(() => focusFirstIn());
    return () => cancelAnimationFrame(raf);
  }, [page]);

  return (
    <div data-testid="settings-view" data-focus-scope="true" className="flex h-full pb-14">
      {kioskLocked ? (
        <div className="absolute left-[320px] right-0 top-0 z-20 bg-bp-red/20 px-8 py-2 text-[14px] font-semibold text-bp-red">
          Kiosk Mode is active — this session is unlocked for now.
        </div>
      ) : null}

      <nav className="w-[320px] shrink-0 overflow-y-auto bp-scroll bg-bp-raised/80 py-8">
        {NAV.map((entry) => (
          <button
            key={entry.id}
            type="button"
            data-testid={`settings-nav-${entry.id}`}
            onClick={() => setPage(entry.id)}
            className={cx(
              "bp-focusable bp-focus-square relative flex w-full items-center gap-4 px-8 py-3 text-left text-[18px] font-medium",
              page === entry.id
                ? "bg-gradient-to-r from-bp-blue-deep/70 to-transparent text-white"
                : "text-bp-dim hover:text-bp-text",
            )}
          >
            <Icon name={entry.icon} size={20} />
            {entry.label}
          </button>
        ))}
      </nav>

      <div className="min-w-0 flex-1 overflow-y-auto bp-scroll px-12 py-8">
        {page === "system" ? <SystemPage /> : null}
        {page === "display" ? <DisplayPage /> : null}
        {page === "audio" ? <AudioPage /> : null}
        {page === "power" ? <PowerPage /> : null}
        {page === "controller" ? <ControllerPage /> : null}
        {page === "storage" ? <StoragePage /> : null}
        {page === "internet" ? <HonestPage title="Internet" note="Network management is handled by the operating system." rows={[["Connection", typeof navigator !== "undefined" && navigator.onLine ? "Connected" : "Offline"]]} /> : null}
        {page === "keyboard" ? (
          <HonestPage title="Keyboard" note="The 10-foot on-screen keyboard opens with the search button in the Library toolbar." rows={[["On-screen keyboard", "Available"]]} />
        ) : null}
        {page === "customization" ? <CustomizationPage /> : null}
        {page === "accessibility" ? (
          <HonestPage title="Accessibility" note="Full-controller navigation is built into every screen; keyboard testing uses arrow keys + Enter + Escape." rows={[["Controller navigation", "Always on"]]} />
        ) : null}
        {page === "notifications" ? (
          <HonestPage title="Notifications" note="Session toasts appear while games launch and exit." rows={[["Session toasts", "Enabled"]]} />
        ) : null}
        {page === "friends" ? (
          <HonestPage title="Friends & Chat" note="Friends & Chat is not part of MaxBox yet." rows={[]} />
        ) : null}
        {page === "downloads" ? (
          <HonestPage title="Downloads" note="Library scans run from System → Rescan Library." rows={[]} />
        ) : null}
        {page === "cloud" ? (
          <HonestPage title="Cloud" note="Cloud sync is not part of MaxBox yet." rows={[]} />
        ) : null}
        {page === "in-game" ? (
          <HonestPage title="In Game" note="The in-game overlay is not available in MaxBox yet." rows={[]} />
        ) : null}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */

function PageTitle({ children }: { children: React.ReactNode }) {
  return <h1 className="pb-6 text-[28px] font-bold text-bp-text">{children}</h1>;
}

function SystemPage() {
  const boot = useMaxBoxStore((s) => s.boot);
  const showToast = useMaxBoxStore((s) => s.showToast);
  const refreshConfig = useMaxBoxStore((s) => s.refreshConfig);
  const config = useMaxBoxStore((s) => s.config);
  const patchConfig = useMaxBoxStore((s) => s.patchConfig);
  const [storefronts, setStorefronts] = React.useState<DetectedStorefronts | null>(null);
  const [scrapers, setScrapers] = React.useState<ScraperProviderInfo[]>([]);
  const [emulators, setEmulators] = React.useState<EmulatorProfile_Serialize[]>([]);
  const [raUsername, setRaUsername] = React.useState("");
  const [raApiKey, setRaApiKey] = React.useState("");

  const refetchScrapers = React.useCallback(() => {
    void api.getScraperStatuses().then(setScrapers).catch(() => undefined);
  }, []);

  React.useEffect(() => {
    void api.detectStorefronts().then(setStorefronts).catch(() => undefined);
    refetchScrapers();
    void api.listEmulators().then(setEmulators).catch(() => undefined);
  }, [refetchScrapers]);

  const saveRaCredentials = () => {
    const username = raUsername.trim();
    const apiKey = raApiKey.trim();
    if (!username || !apiKey) {
      showToast("Username and API key are required", "error");
      return;
    }
    void api
      .setScraperSecret("retro_achievements_user", username)
      .then(() => api.setScraperSecret("retro_achievements_api_key", apiKey))
      .then(() => {
        showToast("RetroAchievements credentials saved", "success");
        refetchScrapers();
      })
      .catch((err: unknown) => showToast(err instanceof Error ? err.message : String(err), "error"));
  };

  return (
    <div>
      <PageTitle>System</PageTitle>
      <SettingsRow
        title="MaxBox"
        description={`Version v${boot?.version ?? "?"} · target ${boot?.target_platform ?? "?"}`}
      >
        <CheckForUpdateButton />
      </SettingsRow>
      <SettingsRow title="Rescan Library" description="Re-import Steam, Epic, GOG, Xbox and ROM folders into the catalog.">
        <BpButton
          testId="settings-rescan-btn"
          icon="refresh"
          onClick={() => {
            void api
              .scanLibrary()
              .then((report) => {
                void refreshConfig();
                showToast(`Rescan complete: ${report.games_updated} games updated`, "success");
              })
              .catch((err: unknown) => showToast(err instanceof Error ? err.message : String(err), "error"));
          }}
        >
          RESCAN LIBRARY
        </BpButton>
      </SettingsRow>

      {storefronts ? (
        <SettingsRow
          title="Detected Storefronts"
          description={`${storefronts.steam_roots.length} Steam root${storefronts.steam_roots.length === 1 ? "" : "s"} · Epic ${storefronts.epic_detected ? "detected" : "not found"} · GOG ${storefronts.gog_detected ? "detected" : "not found"}`}
        />
      ) : null}

      <h3 className="pb-3 pt-6 text-[18px] font-bold text-bp-text">Scraper Providers</h3>
      <SettingsRow
        title="Scrape After Import"
        description="Run the artwork & metadata sync after library scans and at boot (uses your BYO-key providers when configured)."
      >
        <BpToggle
          testId="settings-scrape-after-import-toggle"
          checked={config?.scrape_after_import ?? true}
          onChange={(next) => void patchConfig({ scrape_after_import: next }).catch(() => undefined)}
        />
      </SettingsRow>
      <SettingsRow
        title="Attract Mode"
        description="Show the idle full-screen showcase when nothing is touched for 90 seconds."
      >
        <BpToggle
          testId="settings-attract-mode-toggle"
          checked={config?.attract_mode_enabled ?? true}
          onChange={(next) => void patchConfig({ attract_mode_enabled: next }).catch(() => undefined)}
        />
      </SettingsRow>
      {scrapers.map((provider) => (
        <SettingsRow
          key={provider.id}
          title={provider.name}
          description={
            provider.status.state === "ready"
              ? "Ready"
              : provider.status.state === "error"
                ? `Error: ${provider.status.message}`
                : provider.requires_credentials
                  ? "API key required"
                  : "Not configured"
          }
        >
          <span
            className={cx(
              "rounded px-2 py-1 text-[12px] font-bold bp-caps",
              provider.status.state === "ready" ? "bg-bp-green/20 text-bp-green" : "bg-bp-line text-bp-faint",
            )}
          >
            {provider.status.state === "ready" ? "Ready" : "Not configured"}
          </span>
        </SettingsRow>
      ))}

      <h3 className="pb-3 pt-6 text-[18px] font-bold text-bp-text">RetroAchievements</h3>
      <SettingsRow
        title="Username"
        description="Sign up at retroachievements.org and generate a Web API key under Settings → Keys."
      >
        <input
          data-testid="ra-username-input"
          value={raUsername}
          onChange={(e) => setRaUsername(e.target.value)}
          placeholder="Your RetroAchievements username"
          className="bp-focusable bp-focus-square w-full rounded-md bg-[#2c3540] px-4 py-2.5 text-[14px] text-bp-text placeholder:text-bp-faint disabled:opacity-40"
        />
      </SettingsRow>
      <SettingsRow title="Web API Key" description="Stored in the OS keyring — never in settings or git.">
        <input
          data-testid="ra-api-key-input"
          type="password"
          value={raApiKey}
          onChange={(e) => setRaApiKey(e.target.value)}
          placeholder="Your retroachievements.org Web API key"
          className="bp-focusable bp-focus-square w-full rounded-md bg-[#2c3540] px-4 py-2.5 text-[14px] text-bp-text placeholder:text-bp-faint disabled:opacity-40"
        />
      </SettingsRow>
      <SettingsRow title="Save" description="Writes both values to the OS keyring.">
        <BpButton testId="ra-save-credentials-btn" tone="blue" onClick={saveRaCredentials}>
          SAVE CREDENTIALS
        </BpButton>
      </SettingsRow>

      <h3 className="pb-3 pt-6 text-[18px] font-bold text-bp-text">Emulator Profiles</h3>
      {emulators.map((emu) => (
        <SettingsRow
          key={emu.id}
          title={emu.name}
          description={`${emu.kind}${emu.built_in ? " · built-in" : ""} · supports ${emu.supported_extensions.join(", ")}`}
        />
      ))}
    </div>
  );
}

function CheckForUpdateButton() {
  const showToast = useMaxBoxStore((s) => s.showToast);
  const [busy, setBusy] = React.useState(false);
  return (
    <BpButton
      testId="settings-update-btn"
      disabled={busy}
      onClick={() => {
        setBusy(true);
        void api
          .checkForUpdate()
          .then((result) => {
            showToast(
              result.update_available
                ? `Update available: v${result.latest_version}`
                : `Up to date (v${result.current_version})`,
              result.update_available ? "success" : "info",
            );
          })
          .catch((err: unknown) => showToast(err instanceof Error ? err.message : String(err), "error"))
          .finally(() => setBusy(false));
      }}
    >
      CHECK FOR UPDATE
    </BpButton>
  );
}

function DisplayPage() {
  const showToast = useMaxBoxStore((s) => s.showToast);
  const [monitors, setMonitors] = React.useState<MonitorInfo[]>([]);
  const [fullscreen, setFullscreen] = React.useState<Record<string, boolean>>({});

  React.useEffect(() => {
    void api
      .listMonitors()
      .then((list) => {
        setMonitors(list);
        setFullscreen(Object.fromEntries(list.map((m) => [m.id, m.primary])));
      })
      .catch((err: unknown) => showToast(err instanceof Error ? err.message : String(err), "error"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div>
      <PageTitle>Display</PageTitle>
      {monitors.map((monitor) => (
        <SettingsRow
          key={monitor.id}
          title={monitor.name}
          description={`${monitor.width}×${monitor.height}${monitor.primary ? " · primary" : ""}`}
        >
          <BpToggle
            checked={fullscreen[monitor.id] ?? false}
            onChange={(next) => {
              setFullscreen((cur) => ({ ...cur, [monitor.id]: next }));
              void api
                .setFullscreenOnMonitor(monitors.indexOf(monitor), next)
                .catch((err: unknown) => showToast(err instanceof Error ? err.message : String(err), "error"));
            }}
          />
        </SettingsRow>
      ))}
      {monitors.length === 0 ? <p className="text-[15px] text-bp-faint">No monitors detected.</p> : null}
    </div>
  );
}

function AudioPage() {
  const [volume, setVolume] = React.useState<{ level: number | null; muted: boolean; supported: boolean } | null>(null);

  React.useEffect(() => {
    void api.getMasterVolume().then(setVolume).catch(() => undefined);
  }, []);

  if (!volume) return <div><PageTitle>Audio</PageTitle><p className="text-[15px] text-bp-faint">Loading…</p></div>;
  if (!volume.supported) {
    return (
      <div>
        <PageTitle>Audio</PageTitle>
        <p className="text-[15px] text-bp-faint">Master volume control is unavailable on this system.</p>
      </div>
    );
  }

  return (
    <div>
      <PageTitle>Audio</PageTitle>
      <SettingsRow title="Master Volume" description="Applies to the whole console.">
        <input
          type="range"
          min={0}
          max={100}
          value={Math.round((volume.level ?? 0) * 100)}
          onChange={(e) => {
            const next = { ...volume, level: Number(e.target.value) / 100 };
            setVolume(next);
            void api.setMasterVolume(next.level ?? 0, next.muted).then(setVolume).catch(() => undefined);
          }}
          className="bp-focusable bp-focus-square h-1.5 w-[320px] cursor-pointer appearance-none rounded-full bg-bp-line accent-bp-blue"
          aria-label="Master volume"
        />
        <span className="w-12 text-right text-[15px] font-semibold text-bp-text">
          {Math.round((volume.level ?? 0) * 100)}
        </span>
      </SettingsRow>
      <SettingsRow title="Mute" description="Silence all output.">
        <BpToggle
          checked={volume.muted}
          onChange={(muted) => {
            const next = { ...volume, muted };
            setVolume(next);
            void api.setMasterVolume(next.level ?? 0.5, muted).then(setVolume).catch(() => undefined);
          }}
        />
      </SettingsRow>
    </div>
  );
}

function PowerPage() {
  const showToast = useMaxBoxStore((s) => s.showToast);
  const config = useMaxBoxStore((s) => s.config);
  const patchConfig = useMaxBoxStore((s) => s.patchConfig);
  const [armed, setArmed] = React.useState<"sleep" | "restart" | "shutdown" | "exit_app" | null>(null);

  const fire = (action: "sleep" | "restart" | "shutdown" | "exit_app") => {
    if (armed !== action) {
      setArmed(action);
      return;
    }
    setArmed(null);
    void api
      .powerAction(action)
      .then(() => showToast(`${action === "exit_app" ? "Exit" : action} sent`, "info"))
      .catch((err: unknown) => showToast(err instanceof Error ? err.message : String(err), "error"));
  };

  const rows: Array<{ action: "sleep" | "restart" | "shutdown" | "exit_app"; label: string; hint: string }> = [
    { action: "sleep", label: "Sleep", hint: "Suspend the machine." },
    { action: "restart", label: "Restart", hint: "Reboot the machine." },
    { action: "shutdown", label: "Shut Down", hint: "Power off the machine." },
    { action: "exit_app", label: "Exit MaxBox", hint: "Close the console UI." },
  ];

  return (
    <div>
      <PageTitle>Power</PageTitle>
      <SettingsRow
        title="Launch at Startup"
        description="Start MaxBox automatically when this PC boots (registers the app via the Windows Run key)."
      >
        <BpToggle
          testId="settings-launch-at-startup-toggle"
          checked={config?.launch_on_startup ?? false}
          onChange={(next) => void patchConfig({ launch_on_startup: next }).catch(() => undefined)}
        />
      </SettingsRow>
      {rows.map((row) => (
        <SettingsRow key={row.action} title={row.label} description={row.hint}>
          <BpButton tone={armed === row.action ? "danger" : "dark"} onClick={() => fire(row.action)}>
            {armed === row.action ? "CONFIRM" : row.label.toUpperCase()}
          </BpButton>
        </SettingsRow>
      ))}
    </div>
  );
}

function ControllerPage() {
  const config = useMaxBoxStore((s) => s.config);
  const patchConfig = useMaxBoxStore((s) => s.patchConfig);
  const [pads, setPads] = React.useState<Array<{ index: number; id: string; mapping: string }>>([]);

  React.useEffect(() => {
    const poll = () => {
      const list = typeof navigator.getGamepads === "function" ? navigator.getGamepads() : [];
      setPads(
        list
          .filter((p): p is NonNullable<typeof p> => Boolean(p))
          .map((p) => ({ index: p.index, id: p.id, mapping: p.mapping })),
      );
    };
    poll();
    const timer = window.setInterval(poll, 2000);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <div>
      <PageTitle>Controller</PageTitle>
      <SettingsRow
        title="Guide Chord"
        description="Enable the controller shortcut that refocuses the console UI."
      >
        <BpToggle
          checked={config?.guide_chord_enabled ?? false}
          onChange={(next) => void patchConfig({ guide_chord_enabled: next }).catch(() => undefined)}
        />
      </SettingsRow>
      <h3 className="pb-3 pt-6 text-[18px] font-bold text-bp-text">Connected Gamepads</h3>
      {pads.length === 0 ? (
        <p className="text-[15px] text-bp-faint">No gamepads connected — plug in a controller and press any button.</p>
      ) : (
        pads.map((pad) => (
          <SettingsRow key={pad.index} title={pad.id} description={`Player ${pad.index + 1} · ${pad.mapping || "standard mapping unknown"}`} />
        ))
      )}
    </div>
  );
}

function StoragePage() {
  const boot = useMaxBoxStore((s) => s.boot);
  const config = useMaxBoxStore((s) => s.config);
  const patchConfig = useMaxBoxStore((s) => s.patchConfig);
  if (!boot || !config) return null;
  return (
    <div>
      <PageTitle>Storage</PageTitle>
      <SettingsRow title="Media Root" description={config.media_root ?? boot.paths.default_media_root} />
      <SettingsRow title="Catalog Database" description={boot.paths.db_path} />
      <SettingsRow title="Portable Mode" description={boot.paths.portable ? "Enabled (portable.txt present)." : "Disabled — data lives in the system data dir."} />
      <SettingsRow title="Show Hidden Games" description="Include games flagged hidden anywhere in the UI.">
        <BpToggle
          checked={config.show_hidden_games}
          onChange={(next) => void patchConfig({ show_hidden_games: next }).catch(() => undefined)}
        />
      </SettingsRow>
      <SettingsRow title="Video Snaps" description="Play gameplay videos on cards and details.">
        <BpToggle
          checked={config.video_snaps_enabled}
          onChange={(next) => void patchConfig({ video_snaps_enabled: next }).catch(() => undefined)}
        />
      </SettingsRow>
      <SettingsRow title="Background Music" description="Play each platform's ambient music while browsing its games.">
        <BpToggle
          testId="settings-background-music-toggle"
          checked={config.background_music_enabled}
          onChange={(next) => void patchConfig({ background_music_enabled: next }).catch(() => undefined)}
        />
      </SettingsRow>
      <SettingsRow title="3D Box Art" description="Unused since the pure Big Picture rebuild — kept for theme compatibility.">
        <BpToggle
          checked={config.box_3d_enabled}
          onChange={(next) => void patchConfig({ box_3d_enabled: next }).catch(() => undefined)}
        />
      </SettingsRow>
    </div>
  );
}

function CustomizationPage() {
  const boot = useMaxBoxStore((s) => s.boot);
  const config = useMaxBoxStore((s) => s.config);
  const patchConfig = useMaxBoxStore((s) => s.patchConfig);
  // Only themes the token engine can render — user JSON packs load as
  // metadata but their colors apply once pack support is wired (honest UI).
  const themes = (boot?.themes ?? []).filter((theme) =>
    (BUILT_IN_THEME_IDS as readonly string[]).includes(theme.id),
  );
  const activeTheme = resolveThemeId(config?.active_theme);

  return (
    <div>
      <PageTitle>Customization</PageTitle>
      <h3 className="pb-3 pt-6 text-[18px] font-bold text-bp-text">Theme</h3>
      <p className="mb-4 text-[14px] text-bp-faint">Token-only themes — colors only, no layout surprises.</p>
      {themes.map((theme) => (
        <button
          key={theme.id}
          type="button"
          data-testid={`theme-option-${theme.id}`}
          onClick={() => void patchConfig({ active_theme: theme.id }).catch(() => undefined)}
          className={cx(
            "bp-focusable bp-focus-square mb-2 flex w-full items-center justify-between rounded-md bg-bp-panel px-5 py-4 text-left",
            activeTheme === theme.id && "ring-2 ring-bp-focus",
          )}
        >
          <span>
            <span className="block text-[15px] font-bold text-bp-text">{theme.name}</span>
            <span className="block text-[13px] text-bp-faint">{theme.description}</span>
          </span>
          {activeTheme === theme.id ? (
            <Icon name="check" size={18} className="text-bp-green" />
          ) : (
            <span className="h-[18px] w-[18px] rounded-full border-2 border-bp-faint" />
          )}
        </button>
      ))}
      <p className="mt-4 text-[13px] text-bp-faint">
        Custom theme packs load alongside the built-ins; pack color tokens apply once pack support is wired.
      </p>
    </div>
  );
}

function HonestPage({
  title,
  note,
  rows,
}: {
  title: string;
  note: string;
  rows: Array<[string, string]>;
}) {
  return (
    <div>
      <PageTitle>{title}</PageTitle>
      <div className="rounded-lg bg-bp-panel px-8 py-10 text-center">
        <div className="text-[16px] font-semibold text-bp-text">{note}</div>
      </div>
      {rows.map(([label, value]) => (
        <div className="mt-3">
          <SettingsRow key={label} title={label} description={value} />
        </div>
      ))}
    </div>
  );
}
