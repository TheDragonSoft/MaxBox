import { useState } from "react";
import { ArrowLeft, Check, Edit3, EyeOff, Lock, Play, Star } from "lucide-react";
import { Box3DCanvas } from "../components/Box3DCanvas";
import { VideoSnapPlayer } from "../components/VideoSnapPlayer";
import { resolveMediaUrl } from "../ipc/client";
import { useMegaBoxStore } from "../store/useMegaBoxStore";

export function GameDetailsView() {
  const details = useMegaBoxStore((s) => s.selectedGameDetails);
  const bootstrap = useMegaBoxStore((s) => s.bootstrap);
  const sessionState = useMegaBoxStore((s) => s.sessionState);
  const closeGameDetails = useMegaBoxStore((s) => s.closeGameDetails);
  const launchGame = useMegaBoxStore((s) => s.launchGame);
  const selectLaunchTarget = useMegaBoxStore((s) => s.selectLaunchTarget);
  const toggleFavorite = useMegaBoxStore((s) => s.toggleFavorite);
  const toggleHidden = useMegaBoxStore((s) => s.toggleHidden);
  const updateMetadata = useMegaBoxStore((s) => s.updateMetadata);

  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState("");
  const [editDev, setEditDev] = useState("");
  const [editYear, setEditYear] = useState("");
  const [lockEdits, setLockEdits] = useState(true);

  if (!details) return null;

  const { game, platform_name, box_profile, targets, media } = details;
  const activeTargetId = game.default_target_id ?? targets[0]?.id ?? null;
  const suspended = sessionState.status === "running";

  const startEditing = () => {
    setEditTitle(game.title);
    setEditDev(game.developer ?? "");
    setEditYear(game.release_year ? String(game.release_year) : "");
    setEditing(true);
  };

  const submitEdit = async () => {
    const parsedYear = editYear.trim() ? Number.parseInt(editYear.trim(), 10) : null;
    await updateMetadata(game.id, {
      title: editTitle.trim() || null,
      developer: editDev.trim() || null,
      release_year: Number.isFinite(parsedYear) ? parsedYear : null,
      lock_edited_fields: lockEdits,
    });
    setEditing(false);
  };

  return (
    <div
      data-testid="game-details-view"
      className="relative h-full overflow-y-auto mb-no-scrollbar"
    >
      <div className="absolute inset-0 h-80 opacity-40 pointer-events-none">
        <VideoSnapPlayer
          videoPath={media.video_snap?.path}
          heroPath={media.hero?.path}
          enabled={bootstrap?.config.video_snaps_enabled ?? true}
          suspended={suspended}
        />
        <div className="absolute inset-0 bg-gradient-to-b from-transparent via-[var(--mb-bg)]/80 to-[var(--mb-bg)]" />
      </div>

      <div className="relative z-10 px-10 py-6 space-y-6 max-w-6xl mx-auto">
        <button
          type="button"
          onClick={closeGameDetails}
          className="inline-flex items-center gap-2 text-sm text-[var(--mb-text-muted)] hover:text-[var(--mb-text)] cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Library</span>
        </button>

        <div className="grid grid-cols-12 gap-8 items-start">
          {/* Interactive 3D Box */}
          <div className="col-span-4 mb-panel p-4">
            <Box3DCanvas
              title={game.title}
              platformName={platform_name}
              boxProfile={box_profile}
              frontUrl={resolveMediaUrl(media.box_front?.path)}
              backUrl={resolveMediaUrl(media.box_back?.path)}
              spineUrl={resolveMediaUrl(media.box_spine?.path)}
              paused={suspended}
              className="w-full h-80"
            />
            <div className="text-center text-[11px] text-[var(--mb-text-muted)] mt-2">
              Drag or tilt Right Stick to inspect 3D Box ({box_profile.replace(/_/g, " ")})
            </div>
          </div>

          {/* Core Details & Actions */}
          <div className="col-span-8 space-y-5">
            <div>
              <div className="text-xs uppercase tracking-widest font-bold text-[var(--mb-accent)]">
                {platform_name}
              </div>
              <h1 className="text-4xl font-black tracking-tight mt-1">{game.title}</h1>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                data-testid="details-play-btn"
                onClick={() => void launchGame(game.id, activeTargetId)}
                className="px-7 py-3.5 rounded-xl bg-[var(--mb-accent)] text-slate-950 font-extrabold inline-flex items-center gap-2 shadow-lg cursor-pointer"
              >
                <Play className="w-5 h-5 fill-current" />
                <span>Play</span>
              </button>

              <button
                type="button"
                data-testid="details-favorite-btn"
                onClick={() => void toggleFavorite(game.id)}
                className={`px-4 py-3.5 rounded-xl border inline-flex items-center gap-2 font-semibold text-sm cursor-pointer ${
                  game.favorite
                    ? "bg-amber-500/20 border-amber-400/50 text-amber-200"
                    : "bg-white/8 border-transparent hover:bg-white/12"
                }`}
              >
                <Star className={`w-4 h-4 ${game.favorite ? "fill-amber-400" : ""}`} />
                <span>{game.favorite ? "Favorited" : "Favorite"}</span>
              </button>

              <button
                type="button"
                data-testid="details-edit-btn"
                onClick={startEditing}
                className="px-4 py-3.5 rounded-xl bg-white/8 hover:bg-white/12 inline-flex items-center gap-2 font-semibold text-sm cursor-pointer"
              >
                <Edit3 className="w-4 h-4" />
                <span>Edit Metadata</span>
              </button>

              <button
                type="button"
                onClick={() => void toggleHidden(game.id)}
                className="px-4 py-3.5 rounded-xl bg-white/8 hover:bg-white/12 inline-flex items-center gap-2 font-semibold text-sm cursor-pointer"
              >
                <EyeOff className="w-4 h-4" />
                <span>{game.hidden ? "Unhide" : "Hide"}</span>
              </button>
            </div>

            {/* Playable Versions / Cross-Storefront & Multi-Disc Selector */}
            <div className="mb-panel p-4 space-y-2.5">
              <div className="text-xs uppercase tracking-wider font-bold text-[var(--mb-text-muted)]">
                Playable Versions / Sources ({targets.length})
              </div>
              <div className="flex flex-wrap gap-2">
                {targets.map((t) => {
                  const selected = t.id === activeTargetId;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      data-testid={`target-btn-${t.id}`}
                      onClick={() => void selectLaunchTarget(game.id, t.id)}
                      className={`px-3.5 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-2 cursor-pointer ${
                        selected
                          ? "bg-[var(--mb-accent-soft)] border-[var(--mb-accent)] text-[var(--mb-accent)]"
                          : "bg-white/5 border-transparent hover:bg-white/10"
                      }`}
                    >
                      {selected && <Check className="w-3.5 h-3.5" />}
                      <span>{t.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Honest Metadata Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="mb-panel p-3">
                <div className="text-[var(--mb-text-muted)]">Release Year</div>
                <div className="font-bold text-sm mt-0.5" data-testid="details-year">
                  {game.release_year ?? "—"}
                </div>
              </div>
              <div className="mb-panel p-3">
                <div className="text-[var(--mb-text-muted)]">Developer</div>
                <div className="font-bold text-sm mt-0.5 truncate" data-testid="details-developer">
                  {game.developer ?? "—"}
                </div>
              </div>
              <div className="mb-panel p-3">
                <div className="text-[var(--mb-text-muted)]">Publisher</div>
                <div className="font-bold text-sm mt-0.5 truncate">
                  {game.publisher ?? "—"}
                </div>
              </div>
              <div className="mb-panel p-3">
                <div className="text-[var(--mb-text-muted)]">Max Players</div>
                <div className="font-bold text-sm mt-0.5">
                  {game.max_players ?? "—"}
                </div>
              </div>
            </div>

            <p className="text-sm leading-relaxed text-[var(--mb-text-muted)]">
              {game.description ?? "—"}
            </p>

            {game.locked_fields > 0 && (
              <div className="inline-flex items-center gap-1.5 text-xs text-emerald-300">
                <Lock className="w-3.5 h-3.5" />
                <span>Manual edits locked against future scraper overwrites</span>
              </div>
            )}

            {/* Inline Field-Locked Metadata Editor */}
            {editing && (
              <div
                data-testid="metadata-editor"
                className="mb-panel-elevated p-5 space-y-3 border-[var(--mb-accent)]"
              >
                <div className="font-bold text-sm">Edit Game Metadata</div>
                <div className="grid grid-cols-3 gap-3">
                  <label className="text-xs space-y-1">
                    <span className="text-[var(--mb-text-muted)]">Title</span>
                    <input
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-black/40 border border-[var(--mb-border)] text-sm"
                    />
                  </label>
                  <label className="text-xs space-y-1">
                    <span className="text-[var(--mb-text-muted)]">Developer</span>
                    <input
                      value={editDev}
                      onChange={(e) => setEditDev(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-black/40 border border-[var(--mb-border)] text-sm"
                    />
                  </label>
                  <label className="text-xs space-y-1">
                    <span className="text-[var(--mb-text-muted)]">Release Year</span>
                    <input
                      value={editYear}
                      onChange={(e) => setEditYear(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-black/40 border border-[var(--mb-border)] text-sm"
                    />
                  </label>
                </div>
                <label className="flex items-center gap-2 text-xs text-[var(--mb-text-muted)]">
                  <input
                    type="checkbox"
                    checked={lockEdits}
                    onChange={(e) => setLockEdits(e.target.checked)}
                  />
                  <span>Lock edited fields so automated scrapers never overwrite them</span>
                </label>
                <div className="flex gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => void submitEdit()}
                    className="px-4 py-2 rounded-lg bg-[var(--mb-accent)] text-slate-950 font-bold text-xs cursor-pointer"
                  >
                    Save Changes
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditing(false)}
                    className="px-4 py-2 rounded-lg bg-white/10 text-xs font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
