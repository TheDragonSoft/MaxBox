import { useRef } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { LayoutGrid, List, Play, RotateCcw, Star } from "lucide-react";
import { Box3DCanvas } from "../components/Box3DCanvas";
import { VideoSnapPlayer } from "../components/VideoSnapPlayer";
import { resolveMediaUrl } from "../ipc/client";
import { useMegaBoxStore } from "../store/useMegaBoxStore";

export function GameBrowserView() {
  const games = useMegaBoxStore((s) => s.games);
  const selectedIndex = useMegaBoxStore((s) => s.selectedIndex);
  const details = useMegaBoxStore((s) => s.selectedGameDetails);
  const viewMode = useMegaBoxStore((s) => s.viewMode);
  const bootstrap = useMegaBoxStore((s) => s.bootstrap);
  const sessionState = useMegaBoxStore((s) => s.sessionState);
  const selectedPlatformId = useMegaBoxStore((s) => s.selectedPlatformId);
  const selectedCollectionId = useMegaBoxStore((s) => s.selectedCollectionId);
  const searchQuery = useMegaBoxStore((s) => s.searchQuery);

  const setSelectedIndex = useMegaBoxStore((s) => s.setSelectedIndex);
  const setViewMode = useMegaBoxStore((s) => s.setViewMode);
  const openGameDetails = useMegaBoxStore((s) => s.openGameDetails);
  const launchGame = useMegaBoxStore((s) => s.launchGame);
  const jumpToLetter = useMegaBoxStore((s) => s.jumpToLetter);
  const setSearchQuery = useMegaBoxStore((s) => s.setSearchQuery);

  const listParentRef = useRef<HTMLDivElement | null>(null);
  const rowHeight = viewMode === "wheel" ? 76 : 62;
  const rowVirtualizer = useVirtualizer({
    count: games.length,
    getScrollElement: () => listParentRef.current,
    estimateSize: () => rowHeight,
    overscan: 6,
    initialRect: { width: 600, height: 720 },
  });
  const virtualItems =
    rowVirtualizer.getVirtualItems().length > 0
      ? rowVirtualizer.getVirtualItems()
      : games.slice(0, 30).map((_, index) => ({
          index,
          start: index * rowHeight,
          size: rowHeight,
        }));

  const suspended = sessionState.status === "running";
  const videoEnabled = bootstrap?.config.video_snaps_enabled ?? true;
  const box3dEnabled = bootstrap?.config.box_3d_enabled ?? true;
  const activeGame = games[selectedIndex] ?? null;

  const heading = selectedCollectionId
    ? bootstrap?.collections.find((c) => c.id === selectedCollectionId)?.name ?? "Collection"
    : selectedPlatformId
      ? bootstrap?.platforms.find((p) => p.id === selectedPlatformId)?.name ?? selectedPlatformId
      : "All Library";

  return (
    <div data-testid="game-browser-view" className="relative h-full flex flex-col overflow-hidden">
      {/* Ambient Video Snap / Hero Backdrop for Big Box Wheel */}
      {viewMode === "wheel" && (
        <div className="absolute inset-0 z-0 opacity-35 pointer-events-none">
          <VideoSnapPlayer
            videoPath={details?.media.video_snap?.path}
            heroPath={details?.media.hero?.path}
            enabled={videoEnabled}
            suspended={suspended}
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[var(--mb-bg)] via-[var(--mb-bg)]/80 to-[var(--mb-bg)]/90" />
        </div>
      )}

      {/* Sub-header toolbar */}
      <div className="relative z-10 flex items-center justify-between px-10 pt-4 pb-3 border-b border-[var(--mb-border)]">
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-black tracking-tight">{heading}</h1>
          <span className="text-xs px-2.5 py-0.5 rounded-full bg-white/8 text-[var(--mb-text-muted)]">
            {games.length} found
          </span>
          {searchQuery && (
            <button
              type="button"
              onClick={() => void setSearchQuery("")}
              className="text-xs px-2.5 py-0.5 rounded-full bg-[var(--mb-accent-soft)] text-[var(--mb-accent)] cursor-pointer"
            >
              Filter: &ldquo;{searchQuery}&rdquo; ×
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void jumpToLetter(-1)}
            className="px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-xs font-semibold cursor-pointer"
          >
            A–Z Prev
          </button>
          <button
            type="button"
            onClick={() => void jumpToLetter(1)}
            className="px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-xs font-semibold cursor-pointer"
          >
            A–Z Next
          </button>
          <div className="w-px h-5 bg-[var(--mb-border)] mx-1" />
          {(
            [
              { id: "wheel", label: "Wheel", icon: RotateCcw },
              { id: "cover_wall", label: "Cover Wall", icon: LayoutGrid },
              { id: "split_list", label: "Split List", icon: List },
            ] as const
          ).map((mode) => {
            const Icon = mode.icon;
            const active = viewMode === mode.id;
            return (
              <button
                key={mode.id}
                type="button"
                data-testid={`view-switch-${mode.id}`}
                onClick={() => setViewMode(mode.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                  active
                    ? "bg-[var(--mb-accent-soft)] border-[var(--mb-accent)] text-[var(--mb-accent)]"
                    : "bg-white/5 border-transparent hover:bg-white/10"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{mode.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {games.length === 0 ? (
        <div className="relative z-10 flex-1 flex items-center justify-center p-10 text-center">
          <div className="mb-panel p-8 max-w-md space-y-2">
            <div className="text-xl font-bold">0 games found</div>
            <p className="text-sm text-[var(--mb-text-muted)]">
              Try clearing your search filter or scanning your PC storefronts and ROM folders.
            </p>
          </div>
        </div>
      ) : viewMode === "cover_wall" ? (
        /* Cover Wall View */
        <div
          data-testid="view-mode-cover_wall"
          className="relative z-10 flex-1 overflow-y-auto mb-no-scrollbar px-10 py-6"
        >
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-5">
            {games.map((g, idx) => {
              const selected = idx === selectedIndex;
              return (
                <button
                  key={g.id}
                  type="button"
                  onMouseEnter={() => void setSelectedIndex(idx)}
                  onClick={() => void openGameDetails(g.id)}
                  className={`mb-panel p-4 aspect-[3/4] flex flex-col justify-between text-left transition-all cursor-pointer ${
                    selected ? "mb-focus-active" : "hover:border-white/30"
                  }`}
                >
                  <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-[var(--mb-accent)]">
                    <span>{g.platform_id}</span>
                    {g.favorite && <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />}
                  </div>
                  <div>
                    <div className="font-extrabold text-base leading-snug line-clamp-3">
                      {g.title}
                    </div>
                    <div className="text-xs text-[var(--mb-text-muted)] mt-2">
                      {g.release_year ?? "—"} · {g.developer ?? "—"}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        /* Big Box Wheel OR Split List View */
        <div
          data-testid={`view-mode-${viewMode}`}
          className="relative z-10 flex-1 grid grid-cols-12 gap-8 px-10 py-6 overflow-hidden"
        >
          {/* Left: Virtualized Wheel / List */}
          <div
            ref={listParentRef}
            className="col-span-5 h-full overflow-y-auto mb-no-scrollbar pr-2"
          >
            <div
              style={{
                height: `${Math.max(rowVirtualizer.getTotalSize(), games.length * rowHeight)}px`,
                position: "relative",
              }}
            >
              {virtualItems.map((vRow) => {
                const g = games[vRow.index];
                const selected = vRow.index === selectedIndex;
                const dist = Math.abs(vRow.index - selectedIndex);
                const curveOffset =
                  viewMode === "wheel" ? Math.min(dist * 10, 44) : 0;

                return (
                  <div
                    key={g.id}
                    style={{
                      position: "absolute",
                      top: 0,
                      left: 0,
                      width: "100%",
                      height: `${vRow.size}px`,
                      transform: `translateY(${vRow.start}px) translateX(${curveOffset}px)`,
                      transition: "transform 160ms ease",
                    }}
                    className="py-1"
                  >
                    <button
                      type="button"
                      data-testid={`game-row-${g.id}`}
                      onMouseEnter={() => void setSelectedIndex(vRow.index)}
                      onClick={() => void openGameDetails(g.id)}
                      className={`w-full h-full px-4 rounded-xl border flex items-center justify-between text-left transition-all cursor-pointer ${
                        selected
                          ? "mb-panel-elevated mb-focus-active"
                          : "bg-white/4 border-transparent hover:bg-white/8"
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-base truncate">{g.title}</div>
                        <div className="text-xs text-[var(--mb-text-muted)] truncate">
                          {g.platform_id.toUpperCase()} · {g.release_year ?? "—"} ·{" "}
                          {g.developer ?? "—"}
                        </div>
                      </div>
                      {g.favorite && (
                        <Star className="w-4 h-4 fill-amber-400 text-amber-400 shrink-0 ml-2" />
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right: Live Showcase (3D Box Art + Metadata + Play CTA) */}
          <div className="col-span-7 h-full flex flex-col justify-between mb-panel p-6 overflow-y-auto mb-no-scrollbar">
            {activeGame && (
              <>
                <div className="grid grid-cols-12 gap-6 items-center">
                  <div className="col-span-5">
                    {box3dEnabled ? (
                      <Box3DCanvas
                        title={activeGame.title}
                        platformName={details?.platform_name ?? activeGame.platform_id}
                        boxProfile={details?.box_profile ?? "dvd_case"}
                        frontUrl={resolveMediaUrl(details?.media.box_front?.path)}
                        backUrl={resolveMediaUrl(details?.media.box_back?.path)}
                        spineUrl={resolveMediaUrl(details?.media.box_spine?.path)}
                        paused={suspended}
                        className="w-full h-72"
                      />
                    ) : (
                      <div className="w-full h-72 mb-panel-elevated flex items-center justify-center p-4 text-center font-bold">
                        {activeGame.title}
                      </div>
                    )}
                  </div>

                  <div className="col-span-7 space-y-3">
                    <div className="text-xs uppercase tracking-widest font-bold text-[var(--mb-accent)]">
                      {details?.platform_name ?? activeGame.platform_id}
                    </div>
                    <h2 className="text-3xl font-black leading-tight">{activeGame.title}</h2>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div className="bg-white/5 rounded-lg px-3 py-2">
                        <div className="text-[var(--mb-text-muted)]">Release Year</div>
                        <div className="font-semibold" data-testid="showcase-year">
                          {activeGame.release_year ?? "—"}
                        </div>
                      </div>
                      <div className="bg-white/5 rounded-lg px-3 py-2">
                        <div className="text-[var(--mb-text-muted)]">Developer</div>
                        <div className="font-semibold truncate" data-testid="showcase-developer">
                          {activeGame.developer ?? "—"}
                        </div>
                      </div>
                      <div className="bg-white/5 rounded-lg px-3 py-2">
                        <div className="text-[var(--mb-text-muted)]">Players</div>
                        <div className="font-semibold">
                          {activeGame.max_players ? `${activeGame.max_players}P` : "—"}
                        </div>
                      </div>
                      <div className="bg-white/5 rounded-lg px-3 py-2">
                        <div className="text-[var(--mb-text-muted)]">Versions</div>
                        <div className="font-semibold">
                          {details ? `${details.targets.length} playable` : "—"}
                        </div>
                      </div>
                    </div>
                    <p className="text-sm text-[var(--mb-text-muted)] line-clamp-4">
                      {activeGame.description ?? "—"}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3 pt-5 border-t border-[var(--mb-border)]">
                  <button
                    type="button"
                    data-testid="showcase-play-btn"
                    onClick={() =>
                      void launchGame(activeGame.id, activeGame.default_target_id)
                    }
                    className="px-6 py-3 rounded-xl bg-[var(--mb-accent)] text-slate-950 font-extrabold inline-flex items-center gap-2 cursor-pointer"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    <span>Play</span>
                  </button>
                  <button
                    type="button"
                    data-testid="showcase-details-btn"
                    onClick={() => void openGameDetails(activeGame.id)}
                    className="px-5 py-3 rounded-xl bg-white/10 hover:bg-white/15 font-semibold cursor-pointer"
                  >
                    Details &amp; Versions
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
