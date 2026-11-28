/**
 * Game Details: cinematic hero header, play/stats row, and the
 * ACTIVITY / YOUR STUFF / ACHIEVEMENTS / COMMUNITY / GAME INFO rails.
 */
import React from "react";
import { api } from "../ipc/client";
import type { GameDetails_Serialize, RaAchievementChip, RaProgressResult } from "../bindings";
import { useMaxBoxStore } from "../store/useMaxBoxStore";
import {
  BpButton,
  BpToggle,
  GameArt,
  IconButton,
  PillTabs,
  SectionHeading,
  cx,
  formatPlaytime,
  relativeTime,
} from "../components/kit";
import { Icon } from "../components/icons";
import { VideoSnap } from "../components/VideoSnap";
import { BackgroundMusicAudio } from "../components/BackgroundMusicAudio";
import { focusFirstIn } from "../input/focus";
import { GamePropertiesModal } from "./GamePropertiesModal";

type DetailsTab = "activity" | "your-stuff" | "achievements" | "community" | "game-info";

export default function GameDetailsView() {
  const gameId = useMaxBoxStore((s) => s.route.gameId);
  const navigate = useMaxBoxStore((s) => s.navigate);
  const showToast = useMaxBoxStore((s) => s.showToast);
  const refreshRecentCards = useMaxBoxStore((s) => s.refreshRecentCards);

  const [details, setDetails] = React.useState<GameDetails_Serialize | null>(null);
  const [tab, setTab] = React.useState<DetailsTab>("activity");
  const [showProps, setShowProps] = React.useState(false);
  const [missing, setMissing] = React.useState(false);

  const refetch = React.useCallback(async () => {
    if (!gameId) return;
    try {
      const next = await api.getGameDetails(gameId);
      if (next) setDetails(next);
      else setMissing(true);
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), "error");
    }
  }, [gameId, showToast]);

  React.useEffect(() => {
    setTab("activity");
    setShowProps(false);
    setMissing(false);
    setDetails(null);
    void refetch();
    const raf = requestAnimationFrame(() => focusFirstIn());
    return () => cancelAnimationFrame(raf);
  }, [gameId, refetch]);

  if (missing) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4" data-testid="game-details-view">
        <div className="text-[20px] font-bold text-bp-text">Game not found</div>
        <BpButton onClick={() => navigate("home")}>BACK TO HOME</BpButton>
      </div>
    );
  }

  if (!details) {
    return <div className="flex h-full items-center justify-center text-[16px] text-bp-faint">Loading details…</div>;
  }

  const { game } = details;
  const musicPath = details.media?.music?.path ?? null;

  const play = async () => {
    try {
      showToast(`Launching ${game.title}…`, "info");
      await api.launchGame(game.id, game.default_target_id);
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), "error");
    }
  };

  const toggleFavorite = async (favorite: boolean) => {
    await api.setGameFavorite(game.id, favorite);
    await refetch();
    void refreshRecentCards();
  };

  const toggleHidden = async (hidden: boolean) => {
    try {
      await api.setGameHidden(game.id, hidden);
      await refetch();
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), "error");
    }
  };

  const setTarget = async (targetId: string) => {
    try {
      await api.setDefaultTarget(game.id, targetId);
      await refetch();
      showToast("Default launch version updated", "success");
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), "error");
    }
  };

  const pickArtwork = async (kind: "box_front" | "header" | "hero" | "clear_logo") => {
    try {
      const path = await api.pickFile("image");
      if (!path) return;
      await api.setGameArtwork(game.id, kind, path);
      await refetch();
      showToast("Artwork updated", "success");
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), "error");
    }
  };

  return (
    <div
      data-testid="game-details-view"
      data-focus-scope="true"
      className="h-full overflow-y-auto bp-scroll pb-24"
    >
      {/* Hero header */}
      <section className="relative h-[430px]">
        <div className="absolute inset-0">
          <GameArt src={details.artwork.hero ?? details.artwork.header} alt={game.title} title={game.title} />
        </div>
        <VideoSnap src={details.artwork.video} active className="bp-hero-fade" />
        <div className="absolute inset-0 bg-gradient-to-t from-bp-canvas via-bp-canvas/25 to-transparent" />
        <div className="absolute inset-0 bg-gradient-to-r from-black/55 via-black/10 to-transparent" />
        {details.artwork.logo ? (
          <img
            src={details.artwork.logo}
            alt=""
            className="absolute bottom-10 left-12 h-[140px] w-auto max-w-[560px] object-contain"
          />
        ) : (
          <h1 className="absolute bottom-12 left-12 max-w-[640px] text-[52px] font-black leading-tight bp-shadow-text text-white">
            {game.title}
          </h1>
        )}
      </section>

      {/* Action + stats row */}
      <section className="px-12 pt-6">
        <div className="flex items-start gap-8">
          <BpButton
            tone="dark"
            testId="details-play-btn"
            icon="play"
            onClick={() => void play()}
            className="h-16 min-w-[300px] px-10 text-[18px]"
          >
            Play
          </BpButton>
          <Stat label="Last Played" value={relativeTime(game.last_played_at)} />
          <Stat label="Play Time" value={formatPlaytime(game.playtime_secs)} />
          <Stat
            label="Controller"
            value={
              <span className="flex items-center gap-1.5">
                <Icon name="gamepad" size={26} />
                <Icon name="gamepad" size={26} className="opacity-70" />
                <Icon name="gamepad" size={26} className="opacity-40" />
              </span>
            }
          />
          <div className="ml-auto flex items-center gap-2">
            <IconButton
              icon="gamepad"
              label="Controller layout"
              testId="details-controller-info-btn"
              onClick={() => showToast("Controller mapping follows your system defaults.", "info")}
            />
            <IconButton
              icon="settings"
              label="Properties"
              testId="details-properties-btn"
              onClick={() => setShowProps(true)}
            />
          </div>
        </div>

        <div className="mt-8">
          <PillTabs
            testIdPrefix="details-tab"
            shoulderHint
            tone="dim"
            tabs={[
              { id: "activity", label: "Activity" },
              { id: "your-stuff", label: "Your Stuff" },
              { id: "achievements", label: "Achievements" },
              { id: "community", label: "Community" },
              { id: "game-info", label: "Game Info" },
            ]}
            active={tab}
            onChange={(id) => setTab(id as DetailsTab)}
          />
        </div>

        <div className="mt-8">
          {tab === "activity" ? <ActivityFeed details={details} /> : null}
          {tab === "your-stuff" ? (
            <YourStuff
              details={details}
              onSetTarget={(id) => void setTarget(id)}
              onToggleFavorite={(fav) => void toggleFavorite(fav)}
              onToggleHidden={(hidden) => void toggleHidden(hidden)}
              onPickArtwork={(kind) => void pickArtwork(kind)}
            />
          ) : null}
          {tab === "achievements" ? <RaAchievements gameId={game.id} /> : null}
          {tab === "community" ? (
            <div className="rounded-lg bg-bp-panel px-8 py-12 text-center">
              <div className="text-[18px] font-semibold text-bp-text">Community features are not part of MaxBox yet.</div>
              <p className="mt-2 text-[14px] text-bp-faint">Screenshots, guides and discussions will arrive with a later release.</p>
            </div>
          ) : null}
          {tab === "game-info" ? <GameInfo details={details} /> : null}
        </div>
      </section>

      {showProps ? (
        <GamePropertiesModal
          details={details}
          onDetailsChanged={setDetails}
          onClose={() => setShowProps(false)}
        />
      ) : null}
      <BackgroundMusicAudio src={musicPath} />
    </div>
  );
}

function Stat({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="min-w-[120px]">
      <div className="text-[13px] font-bold bp-caps text-bp-faint">{label}</div>
      <div className="mt-1 text-[20px] font-semibold text-bp-text">{value}</div>
    </div>
  );
}

function ActivityFeed({ details }: { details: GameDetails_Serialize }) {
  const { game, artwork } = details;
  const events: Array<{ id: string; when: number | null; label: string }> = [
    { id: "added", when: game.created_at, label: "Added to library" },
  ];
  if (game.last_played_at) {
    events.unshift({ id: "played", when: game.last_played_at, label: "Last played" });
  }
  return (
    <div className="max-w-[1100px]">
      {events.map((event) => (
        <div key={event.id} className="mb-8">
          <div className="text-[14px] font-bold bp-caps text-bp-faint">{relativeTime(event.when)}</div>
          <div className="mt-2 flex gap-5 rounded-lg bg-bp-panel p-5">
            <div className="h-[110px] w-[196px] shrink-0 overflow-hidden rounded-md">
              <GameArt src={artwork.header ?? artwork.cover} alt={game.title} title={game.title} />
            </div>
            <div>
              <div className="text-[13px] bp-caps text-bp-faint">{event.id === "added" ? "Library" : "Session"}</div>
              <div className="mt-1 text-[19px] font-semibold text-bp-text">{event.label}</div>
              {event.id === "played" ? (
                <div className="mt-1 text-[14px] text-bp-dim">Total playtime: {formatPlaytime(game.playtime_secs)}</div>
              ) : (
                <div className="mt-1 text-[14px] text-bp-dim">
                  Scanned into MaxBox on {event.when ? new Date(event.when * 1000).toLocaleDateString() : "an unknown date"}.
                </div>
              )}
            </div>
          </div>
        </div>
      ))}
      {game.description ? (
        <div className="mb-8">
          <div className="text-[14px] font-bold bp-caps text-bp-faint">About</div>
          <div className="mt-2 rounded-lg bg-bp-panel p-5 text-[15px] leading-relaxed text-bp-dim">
            {game.description}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function YourStuff({
  details,
  onSetTarget,
  onToggleFavorite,
  onToggleHidden,
  onPickArtwork,
}: {
  details: GameDetails_Serialize;
  onSetTarget: (targetId: string) => void;
  onToggleFavorite: (favorite: boolean) => void;
  onToggleHidden: (hidden: boolean) => void;
  onPickArtwork: (kind: "box_front" | "header" | "hero" | "clear_logo") => void;
}) {
  const { game, targets } = details;
  return (
    <div className="max-w-[1100px]">
      <SectionHeading className="mb-3">Launch Versions</SectionHeading>
      {targets.map((target) => (
        <button
          key={target.id}
          type="button"
          data-testid={`target-btn-${target.id}`}
          onClick={() => onSetTarget(target.id)}
          className={cx(
            "bp-focusable bp-focus-square relative mb-2 flex w-full items-center gap-4 rounded-md bg-bp-panel px-5 py-3 text-left hover:bg-bp-hover",
            game.default_target_id === target.id && "ring-2 ring-bp-focus",
          )}
        >
          {game.default_target_id === target.id ? (
            <Icon name="check" size={18} className="text-bp-green" />
          ) : (
            <span className="h-[18px] w-[18px] rounded-full border-2 border-bp-faint" />
          )}
          <span className="text-[16px] font-semibold text-bp-text">{target.label}</span>
          {target.region ? <span className="text-[13px] text-bp-dim">{target.region}</span> : null}
          <span className="ml-auto text-[13px] text-bp-faint">
            {target.installed ? "Installed" : "Not installed"}
          </span>
        </button>
      ))}

      <SectionHeading className="mb-3 mt-8">Artwork</SectionHeading>
      <div className="flex flex-wrap gap-3">
        <BpButton testId="artwork-cover-btn" onClick={() => onPickArtwork("box_front")} className="px-4 py-2 text-[14px]">
          COVER
        </BpButton>
        <BpButton testId="artwork-header-btn" onClick={() => onPickArtwork("header")} className="px-4 py-2 text-[14px]">
          HEADER
        </BpButton>
        <BpButton testId="artwork-hero-btn" onClick={() => onPickArtwork("hero")} className="px-4 py-2 text-[14px]">
          HERO
        </BpButton>
        <BpButton testId="artwork-logo-btn" onClick={() => onPickArtwork("clear_logo")} className="px-4 py-2 text-[14px]">
          LOGO
        </BpButton>
      </div>

      <SectionHeading className="mb-3 mt-8">Preferences</SectionHeading>
      <div className="rounded-md bg-bp-panel px-5 py-3">
        <Row
          label="Favorite"
          hint="Shows in the Favorites shelf and smart collection"
          control={
            <BpToggle checked={game.favorite} testId="details-favorite-toggle" onChange={onToggleFavorite} />
          }
        />
        <Row
          label="Hidden"
          hint="Keeps the game out of every wall and shelf"
          control={<BpToggle checked={game.hidden} testId="details-hidden-toggle" onChange={onToggleHidden} />}
        />
      </div>
    </div>
  );
}

function GameInfo({ details }: { details: GameDetails_Serialize }) {
  const { game, platform_name, targets } = details;
  const rows: Array<[string, string]> = [
    ["Developer", game.developer ?? "—"],
    ["Publisher", game.publisher ?? "—"],
    ["Release Year", game.release_year ? String(game.release_year) : "—"],
    ["Genres", game.genres.length ? game.genres.join(", ") : "—"],
    ["Max Players", game.max_players ? String(game.max_players) : "—"],
    ["Platform", platform_name],
    ["Launch Versions", String(targets.length)],
    ["Box Profile", details.box_profile],
  ];
  return (
    <div className="grid max-w-[900px] grid-cols-2 gap-3">
      {rows.map(([label, value]) => (
        <div key={label} className="rounded-md bg-bp-panel px-5 py-4">
          <div className="text-[13px] font-bold bp-caps text-bp-faint">{label}</div>
          <div className="mt-1 text-[16px] font-semibold text-bp-text">{value}</div>
        </div>
      ))}
    </div>
  );
}

function Row({ label, hint, control }: { label: string; hint: string; control: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-6 border-b border-bp-line py-3 last:border-b-0">
      <div>
        <div className="text-[15px] font-semibold text-bp-text">{label}</div>
        <div className="text-[13px] text-bp-faint">{hint}</div>
      </div>
      {control}
    </div>
  );
}

function RaAchievements({ gameId }: { gameId: string }) {
  const showToast = useMaxBoxStore((s) => s.showToast);
  const [loading, setLoading] = React.useState(true);
  const [result, setResult] = React.useState<RaProgressResult | null>(null);
  const [matchId, setMatchId] = React.useState("");
  const [fetchTick, setFetchTick] = React.useState(0);

  // Fetched only while this tab is mounted (tab switch unmounts it), so
  // opening the Achievements tab is the only thing that pays for the lookup.
  React.useEffect(() => {
    let cancelled = false;
    setMatchId("");
    setLoading(true);
    void api
      .getRaProgress(gameId)
      .then((next) => {
        if (!cancelled) setResult(next);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setResult({
            state: "error",
            message: err instanceof Error ? err.message : String(err),
            progress: null,
          });
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [gameId, fetchTick]);

  const reload = React.useCallback(() => setFetchTick((tick) => tick + 1), []);

  const saveMatch = async () => {
    // Honesty: garbage input must never silently CLEAR the stored match while
    // reporting success — require a real, positive numeric game ID.
    const raw = matchId.trim();
    if (!/^\d+$/.test(raw) || Number(raw) === 0) {
      showToast("Enter a numeric RetroAchievements game ID", "error");
      return;
    }
    try {
      await api.setGameRaMatch(gameId, Number(raw));
      showToast("RetroAchievements match saved", "success");
      reload();
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), "error");
    }
  };

  // A wrong auto-match must stay correctable even in the progress state, so
  // the correction row is shared by the error/no-match and progress branches.
  const matchCorrection = (
    <div className="mt-4 flex max-w-[560px] items-center gap-3">
      <BpButton tone="dark" testId="ra-set-match-btn" onClick={() => void saveMatch()}>
        SET MATCH BY ID
      </BpButton>
      <input
        type="text"
        data-testid="ra-match-id-input"
        value={matchId}
        onChange={(e) => setMatchId(e.target.value)}
        placeholder="RetroAchievements game ID"
        aria-label="RetroAchievements game ID"
        className="bp-focusable bp-focus-square w-full rounded-md bg-[#2c3540] px-4 py-2.5 text-[14px] text-bp-text placeholder:text-bp-faint"
      />
    </div>
  );

  if (loading || result === null) {
    return (
      <div data-testid="ra-panel" className="text-[16px] text-bp-faint">
        Checking RetroAchievements…
      </div>
    );
  }

  if (result.state === "not_configured") {
    return (
      <div data-testid="ra-panel" className="rounded-lg bg-bp-panel px-8 py-12 text-center">
        <div className="text-[18px] font-semibold text-bp-text">RetroAchievements is not configured yet.</div>
        <p className="mt-2 text-[14px] text-bp-faint">
          Add your username and Web API key under System → RetroAchievements.
        </p>
      </div>
    );
  }

  if (result.state === "no_match" || result.state === "error") {
    const headline =
      result.state === "error"
        ? result.message
          ? `RetroAchievements lookup failed: ${result.message}`
          : "RetroAchievements lookup failed."
        : "No RetroAchievements match found for this game yet.";
    const subline =
      result.state === "error"
        ? "Set or clear the RetroAchievements game ID below, then try again."
        : "Achievements appear automatically once the game is matched.";
    return (
      <div data-testid="ra-panel">
        <div className="rounded-lg bg-bp-panel px-8 py-12 text-center">
          <div className="text-[18px] font-semibold text-bp-text">{headline}</div>
          <p className="mt-2 text-[14px] text-bp-faint">{subline}</p>
        </div>
        {matchCorrection}
      </div>
    );
  }

  const progress = result.progress;
  if (!progress) {
    return (
      <div data-testid="ra-panel" className="rounded-lg bg-bp-panel px-8 py-12 text-center">
        <div className="text-[18px] font-semibold text-bp-text">No achievement data is available for this game.</div>
      </div>
    );
  }

  const earnedPoints = progress.chips.reduce((sum, chip) => (chip.earned ? sum + chip.points : sum), 0);

  return (
    <div data-testid="ra-panel" className="max-w-[1100px]">
      <div className="text-[16px] font-semibold text-bp-text">
        Earned <span className="font-bold text-bp-green">{progress.earned_achievements}</span> of{" "}
        {progress.total_achievements} · <span className="font-bold text-bp-green">{earnedPoints}</span> points
      </div>
      <div className="mt-5 grid grid-cols-[repeat(auto-fill,minmax(96px,1fr))] gap-4">
        {progress.chips.map((chip) => (
          <RaChip key={chip.id} chip={chip} />
        ))}
      </div>
      {matchCorrection}
    </div>
  );
}

function RaChip({ chip }: { chip: RaAchievementChip }) {
  const [badgeFailed, setBadgeFailed] = React.useState(false);
  const showBadge = chip.badge_url !== null && !badgeFailed;
  return (
    <div data-testid={`ra-chip-${chip.id}`} title={chip.description} className="min-w-0">
      <div className="relative h-[64px] w-[64px]">
        {showBadge ? (
          <img
            src={chip.badge_url ?? undefined}
            alt=""
            onError={() => setBadgeFailed(true)}
            className={
              chip.earned
                ? "h-[64px] w-[64px] rounded-md object-cover"
                : "h-[64px] w-[64px] rounded-md object-cover opacity-40 grayscale"
            }
          />
        ) : (
          <div
            className={cx(
              "flex h-[64px] w-[64px] items-center justify-center rounded-md bg-[#2c3540]",
              chip.earned ? "text-bp-green" : "text-bp-faint opacity-40 grayscale",
            )}
          >
            <Icon name="gamepad" size={30} />
          </div>
        )}
        {chip.earned ? null : (
          <div className="pointer-events-none absolute bottom-1 right-1 flex h-[18px] w-[18px] items-center justify-center rounded-full bg-black/70 text-bp-faint">
            <Icon name="lock" size={11} />
          </div>
        )}
      </div>
      <div className="mt-1.5 truncate text-[12px] font-semibold text-bp-text">{chip.title}</div>
      <div className={cx("mt-0.5 text-[11px] bp-caps", chip.earned ? "text-bp-green" : "text-bp-faint")}>
        {chip.points} PTS
      </div>
    </div>
  );
}
