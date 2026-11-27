/**
 * Per-game properties modal: left sub-navigation over focused pages,
 * wired to the real backend where commands exist.
 */
import React from "react";
import { api } from "../ipc/client";
import type { GameDetails_Serialize } from "../bindings";
import { useMaxBoxStore } from "../store/useMaxBoxStore";
import { BpButton, BpToggle, Modal, SettingsRow, cx, relativeTime } from "../components/kit";
import { Icon } from "../components/icons";

type PropsPage =
  | "general"
  | "updates"
  | "installed-files"
  | "versions"
  | "controller"
  | "recording"
  | "privacy"
  | "customization";

const PAGES: Array<{ id: PropsPage; label: string }> = [
  { id: "general", label: "General" },
  { id: "updates", label: "Updates" },
  { id: "installed-files", label: "Installed Files" },
  { id: "versions", label: "Game Versions & Betas" },
  { id: "controller", label: "Controller" },
  { id: "recording", label: "Game Recording" },
  { id: "privacy", label: "Privacy" },
  { id: "customization", label: "Customization" },
];

export function GamePropertiesModal({
  details,
  onDetailsChanged,
  onClose,
}: {
  details: GameDetails_Serialize;
  /** Receives freshly fetched details so in-place edits never go stale. */
  onDetailsChanged?: (next: GameDetails_Serialize) => void;
  onClose: () => void;
}) {
  const showToast = useMaxBoxStore((s) => s.showToast);
  const [page, setPage] = React.useState<PropsPage>("general");
  const [busy, setBusy] = React.useState(false);
  const { game, targets } = details;

  const refetch = React.useCallback(async () => {
    const next = await api.getGameDetails(game.id);
    if (next) {
      // Push fresh details up so a remount of any child editor (favorite/
      // hidden toggles, hooks fields) re-seeds from current truth instead of
      // the stale snapshot this modal was opened with.
      onDetailsChanged?.(next);
      showToast("Saved", "success");
    }
  }, [game.id, onDetailsChanged, showToast]);

  const withBusy = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await fn();
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), "error");
    } finally {
      setBusy(false);
    }
  };

  const setFavorite = (favorite: boolean) =>
    withBusy(async () => {
      await api.setGameFavorite(game.id, favorite);
      await refetch();
    });

  const setHidden = (hidden: boolean) =>
    withBusy(async () => {
      await api.setGameHidden(game.id, hidden);
      await refetch();
    });

  const scrapeNow = () =>
    withBusy(async () => {
      const report = await api.scrapeGame(game.id);
      const summary = `Scrape complete: ${report.media_linked} artwork asset${report.media_linked === 1 ? "" : "s"}, ${
        report.metadata_updated ? "metadata updated" : "no metadata changes"
      }`;
      const shown = report.warnings.slice(0, 2).join(" · ");
      if (report.warnings.length > 2) {
        // Honesty doctrine: never silently drop the rest of the provider warnings.
        console.warn("Scrape warnings:", report.warnings);
      }
      showToast(
        shown ? `${summary} · ${shown}` : summary,
        // No provider answered: report the pass honestly as a failure.
        report.providers_used.length === 0 ? "error" : "success",
      );
    });

  const setTarget = (targetId: string) =>
    withBusy(async () => {
      await api.setDefaultTarget(game.id, targetId);
      showToast("Default launch version updated", "success");
    });

  const checkUpdate = () =>
    withBusy(async () => {
      const result = await api.checkForUpdate();
      showToast(
        result.update_available
          ? `Update available: v${result.latest_version}`
          : `Up to date (v${result.current_version})`,
        result.update_available ? "success" : "info",
      );
    });

  return (
    <Modal testId="properties-modal" widthClass="w-[1060px]" onClose={onClose}>
      <div className="flex gap-8" style={{ minHeight: 520 }}>
        <nav className="w-[300px] shrink-0">
          <h2 className="px-2 pb-4 text-[20px] font-bold text-bp-text">{game.title}</h2>
          {PAGES.map((entry) => (
            <button
              key={entry.id}
              type="button"
              data-testid={`props-nav-${entry.id}`}
              onClick={() => setPage(entry.id)}
              className={cx(
                "bp-focusable bp-focus-square relative block w-full rounded-md px-4 py-3 text-left text-[16px] font-medium",
                page === entry.id
                  ? "bg-gradient-to-r from-bp-blue-deep/70 to-transparent text-white"
                  : "text-bp-dim hover:text-bp-text",
              )}
            >
              {entry.label}
            </button>
          ))}
        </nav>

        <div className="min-w-0 flex-1">
          {page === "general" ? (
            <PageBlock title="General">
              <SettingsRow
                title="Scrape metadata & artwork"
                description="Fetch metadata and artwork with your own API keys (SteamGridDB, IGDB, ScreenScraper, EmuMovies). Configure keys under System → Scraper Providers."
              >
                <BpButton
                  testId="props-scrape-btn"
                  tone="blue"
                  icon="refresh"
                  disabled={busy}
                  onClick={() => void scrapeNow()}
                >
                  SCRAPE NOW
                </BpButton>
              </SettingsRow>
              <SettingsRow title="Favorite" description="Pin the game to the Favorites shelf.">
                <BpToggle checked={game.favorite} disabled={busy} onChange={(v) => void setFavorite(v)} />
              </SettingsRow>
              <SettingsRow title="Display Name" description="The title shown across Home, Library and Details.">
                <span className="rounded-md bg-[#2c3540] px-4 py-3 text-[15px] font-semibold text-bp-text">
                  {game.title}
                </span>
              </SettingsRow>
            </PageBlock>
          ) : null}

          {page === "updates" ? (
            <PageBlock title="Updates">
              <SettingsRow title="Last Updated" description={relativeTime(game.updated_at)}>
                <BpButton disabled={busy} onClick={() => void checkUpdate()}>
                  CHECK FOR UPDATE
                </BpButton>
              </SettingsRow>
              <SettingsRow title="Added" description={relativeTime(game.created_at)} />
            </PageBlock>
          ) : null}

          {page === "installed-files" ? (
            <PageBlock title="Installed Files">
              {targets.map((target) => (
                <div key={target.id} className="mb-3 rounded-md bg-bp-panel px-6 py-4">
                  <div className="flex items-center justify-between">
                    <span className="text-[16px] font-semibold text-bp-text">{target.label}</span>
                    <span
                      className={cx(
                        "rounded px-2 py-0.5 text-[12px] font-bold bp-caps",
                        target.installed ? "bg-bp-green/20 text-bp-green" : "bg-bp-line text-bp-faint",
                      )}
                    >
                      {target.installed ? "Installed" : "Missing"}
                    </span>
                  </div>
                  <div className="mt-1 truncate font-mono text-[13px] text-bp-dim">{describeSource(target.source)}</div>
                </div>
              ))}
            </PageBlock>
          ) : null}

          {page === "versions" ? (
            <PageBlock title="Game Versions & Betas">
              <p className="mb-4 text-[14px] text-bp-faint">
                Pick which installed launch version boots when you press PLAY.
              </p>
              {targets.map((target) => (
                <div key={target.id}>
                  <button
                    type="button"
                    data-testid={`props-version-${target.id}`}
                    disabled={busy}
                    onClick={() => void setTarget(target.id)}
                    className={cx(
                      "bp-focusable bp-focus-square relative mb-2 flex w-full items-center gap-4 rounded-md bg-bp-panel px-5 py-3 text-left",
                      game.default_target_id === target.id && "ring-2 ring-bp-focus",
                    )}
                  >
                    {game.default_target_id === target.id ? (
                      <Icon name="check" size={18} className="text-bp-green" />
                    ) : (
                      <span className="h-[18px] w-[18px] rounded-full border-2 border-bp-faint" />
                    )}
                    <span>
                      <span className="block text-[15px] font-semibold text-bp-text">{target.label}</span>
                      <span className="block text-[13px] text-bp-faint">
                        {target.installed ? "Installed" : "Not installed"}
                        {target.region ? ` · ${target.region}` : ""}
                      </span>
                    </span>
                  </button>
                  <TargetHooksEditor
                    game={game}
                    target={target}
                    disabled={busy}
                    onDetailsChanged={onDetailsChanged}
                  />
                </div>
              ))}
            </PageBlock>
          ) : null}

          {page === "controller" ? (
            <PageBlock title="Controller">
              <SettingsRow
                title="Input Mapping"
                description={`Box profile ${details.box_profile}. Controllers are provided by the operating system and the native gamepad daemon.`}
              >
                <Icon name="gamepad" size={28} />
              </SettingsRow>
            </PageBlock>
          ) : null}

          {page === "recording" ? (
            <PageBlock title="Game Recording">
              <SettingsRow title="Game Recording" description="Game recording is not available in MaxBox yet.">
                <BpToggle checked={false} disabled onChange={() => undefined} />
              </SettingsRow>
            </PageBlock>
          ) : null}

          {page === "privacy" ? (
            <PageBlock title="Privacy">
              <SettingsRow title="Hidden Game" description="Keep this game out of every wall and shelf.">
                <BpToggle checked={game.hidden} disabled={busy} onChange={(v) => void setHidden(v)} />
              </SettingsRow>
            </PageBlock>
          ) : null}

          {page === "customization" ? (
            <PageBlock title="Customization">
              <SettingsRow
                title="Sorting"
                description="Sort order follows the Library toolbar (Title, Recently Played, Playtime, Recently Added)."
              />
            </PageBlock>
          ) : null}
        </div>
      </div>
    </Modal>
  );
}

/** Per-target pre-launch / post-exit command editor on the versions page. */
function TargetHooksEditor({
  game,
  target,
  disabled,
  onDetailsChanged,
}: {
  game: GameDetails_Serialize["game"];
  target: GameDetails_Serialize["targets"][number];
  disabled?: boolean;
  onDetailsChanged?: (next: GameDetails_Serialize) => void;
}) {
  const showToast = useMaxBoxStore((s) => s.showToast);
  const [pre, setPre] = React.useState(target.pre_launch_cmd ?? "");
  const [post, setPost] = React.useState(target.post_exit_cmd ?? "");
  const [busy, setBusy] = React.useState(false);

  const save = async () => {
    setBusy(true);
    try {
      // Server normalizes (trim; empty clears the hook). Pull fresh details
      // into the parent so a page-switch remount of this editor re-seeds from
      // current truth — re-seeding stale values would silently clear saved
      // hooks on a second save.
      await api.setLaunchTargetHooks(game.id, target.id, pre.trim() || null, post.trim() || null);
      const next = await api.getGameDetails(game.id);
      if (next) onDetailsChanged?.(next);
      showToast("Launch hooks updated", "success");
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mb-2 rounded-md bg-bp-panel px-5 py-4">
      <h4 className="pb-3 text-[12px] font-bold bp-caps text-bp-faint">LAUNCH HOOKS</h4>
      <div className="grid gap-3 md:grid-cols-2">
        <label className="block">
          <span className="mb-1.5 block text-[12px] font-bold bp-caps text-bp-faint">PRE-LAUNCH COMMAND</span>
          <input
            data-testid={`hooks-pre-${target.id}`}
            value={pre}
            disabled={disabled || busy}
            onChange={(e) => setPre(e.target.value)}
            placeholder="Optional command run before the game starts"
            className="bp-focusable bp-focus-square w-full rounded-md bg-[#2c3540] px-4 py-2.5 text-[14px] text-bp-text placeholder:text-bp-faint disabled:opacity-40"
          />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-[12px] font-bold bp-caps text-bp-faint">POST-EXIT COMMAND</span>
          <input
            data-testid={`hooks-post-${target.id}`}
            value={post}
            disabled={disabled || busy}
            onChange={(e) => setPost(e.target.value)}
            placeholder="Optional command run after the game exits"
            className="bp-focusable bp-focus-square w-full rounded-md bg-[#2c3540] px-4 py-2.5 text-[14px] text-bp-text placeholder:text-bp-faint disabled:opacity-40"
          />
        </label>
      </div>
      <div className="pt-3">
        <BpButton
          testId={`hooks-save-${target.id}`}
          disabled={disabled || busy}
          tone="dark"
          onClick={() => void save()}
        >
          SAVE HOOKS
        </BpButton>
      </div>
    </div>
  );
}

function PageBlock({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h3 className="pb-4 text-[24px] font-bold text-bp-text">{title}</h3>
      {children}
    </section>
  );
}

function describeSource(source: GameDetails_Serialize["targets"][number]["source"]): string {
  switch (source.kind) {
    case "steam":
      return `Steam app ${source.app_id}${source.install_dir ? ` — ${source.install_dir}` : ""}`;
    case "epic":
      return `Epic ${source.app_name}${source.install_dir ? ` — ${source.install_dir}` : ""}`;
    case "gog":
      return `GOG ${source.product_id}${source.install_dir ? ` — ${source.install_dir}` : ""}`;
    case "xbox":
      return `Xbox ${source.aumid}`;
    case "emulator":
      return `${source.rom_path}${source.disc_paths.length ? ` + ${source.disc_paths.length} disc(s)` : ""}`;
    case "standalone":
      return `${source.exe_path}${source.args.length ? ` ${source.args.join(" ")}` : ""}`;
  }
}
