import { Clock, Play, Sparkles, Star } from "lucide-react";
import { useMegaBoxStore } from "../store/useMegaBoxStore";

function formatPlaytime(secs: number | null | undefined): string {
  if (!secs || secs <= 0) return "—";
  const hrs = Math.floor(secs / 3600);
  const mins = Math.floor((secs % 3600) / 60);
  return hrs > 0 ? `${hrs}h ${mins}m` : `${mins}m`;
}

export function HomeHub() {
  const recentGames = useMegaBoxStore((s) => s.recentGames);
  const bootstrap = useMegaBoxStore((s) => s.bootstrap);
  const collectionGamesMap = useMegaBoxStore((s) => s.collectionGamesMap);
  const openGameDetails = useMegaBoxStore((s) => s.openGameDetails);
  const openCollection = useMegaBoxStore((s) => s.openCollection);
  const launchGame = useMegaBoxStore((s) => s.launchGame);

  const heroGame = recentGames[0] ?? null;
  const pinnedCollections = (bootstrap?.collections ?? []).filter((c) => c.pinned);

  return (
    <div
      data-testid="home-hub-view"
      className="h-full overflow-y-auto mb-no-scrollbar px-10 py-6 space-y-8"
    >
      {/* Continue Playing Spotlight */}
      {heroGame ? (
        <section className="mb-panel-elevated relative overflow-hidden p-8 flex items-end justify-between min-h-64">
          <div className="absolute inset-0 bg-gradient-to-r from-[var(--mb-bg)] via-[var(--mb-bg)]/85 to-transparent pointer-events-none" />
          <div className="relative z-10 max-w-2xl space-y-3">
            <div className="inline-flex items-center gap-2 text-xs uppercase tracking-widest font-bold text-[var(--mb-accent)]">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Continue Playing</span>
            </div>
            <h1 className="text-4xl font-black tracking-tight">{heroGame.title}</h1>
            <p className="text-sm text-[var(--mb-text-muted)] line-clamp-2">
              {heroGame.description ?? "—"}
            </p>
            <div className="flex items-center gap-4 text-xs text-[var(--mb-text-muted)]">
              <span>Year: {heroGame.release_year ?? "—"}</span>
              <span>Developer: {heroGame.developer ?? "—"}</span>
              <span className="inline-flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" />
                {formatPlaytime(heroGame.playtime_secs)}
              </span>
            </div>
            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => void launchGame(heroGame.id, heroGame.default_target_id)}
                className="px-6 py-3 rounded-xl bg-[var(--mb-accent)] text-slate-950 font-extrabold inline-flex items-center gap-2 shadow-lg hover:brightness-110 transition-all cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Play Now</span>
              </button>
              <button
                type="button"
                onClick={() => void openGameDetails(heroGame.id)}
                className="px-5 py-3 rounded-xl bg-white/10 hover:bg-white/15 font-semibold cursor-pointer"
              >
                Game Details
              </button>
            </div>
          </div>
        </section>
      ) : (
        <section className="mb-panel p-10 text-center space-y-2">
          <h2 className="text-2xl font-bold">Your Library Is Ready</h2>
          <p className="text-sm text-[var(--mb-text-muted)]">
            0 games indexed yet. Open the Main Menu to scan Steam, Epic, GOG, Xbox, Standalone
            folders, or Emulator ROM directories.
          </p>
        </section>
      )}

      {/* Recently Played Shelf */}
      {recentGames.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold tracking-tight">Recently Played</h2>
            <span className="text-xs text-[var(--mb-text-muted)]">{recentGames.length} titles</span>
          </div>
          <div className="flex gap-4 overflow-x-auto mb-no-scrollbar pb-2">
            {recentGames.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => void openGameDetails(g.id)}
                className="mb-panel shrink-0 w-56 p-4 text-left hover:border-[var(--mb-accent)] hover:-translate-y-1 transition-all cursor-pointer"
              >
                <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-[var(--mb-accent)] mb-2">
                  <span>{g.platform_id}</span>
                  {g.favorite && <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />}
                </div>
                <div className="font-bold text-base line-clamp-1">{g.title}</div>
                <div className="text-xs text-[var(--mb-text-muted)] mt-2 flex justify-between">
                  <span>{g.release_year ?? "—"}</span>
                  <span>{formatPlaytime(g.playtime_secs)}</span>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Pinned & Smart Collections */}
      {pinnedCollections.map((col) => {
        const items = collectionGamesMap[col.id] ?? [];
        return (
          <section key={col.id} className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold tracking-tight">{col.name}</h2>
                <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full bg-white/8 text-[var(--mb-text-muted)]">
                  {col.kind}
                </span>
              </div>
              <button
                type="button"
                onClick={() => void openCollection(col.id)}
                className="text-xs text-[var(--mb-accent)] hover:underline cursor-pointer"
              >
                Browse All ({items.length})
              </button>
            </div>
            {items.length === 0 ? (
              <div className="text-xs text-[var(--mb-text-muted)] mb-panel px-4 py-3">
                0 matching games in this collection.
              </div>
            ) : (
              <div className="flex gap-4 overflow-x-auto mb-no-scrollbar pb-2">
                {items.slice(0, 10).map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => void openGameDetails(g.id)}
                    className="mb-panel shrink-0 w-52 p-3.5 text-left hover:border-[var(--mb-accent)] transition-all cursor-pointer"
                  >
                    <div className="font-semibold text-sm line-clamp-1">{g.title}</div>
                    <div className="text-xs text-[var(--mb-text-muted)] mt-1">
                      {g.developer ?? "—"} · {g.release_year ?? "—"}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
