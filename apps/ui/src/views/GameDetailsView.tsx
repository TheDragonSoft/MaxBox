import { useState } from "react";
import {
  ArrowLeft,
  Eye,
  EyeOff,
  FolderOpen,
  Image as ImageIcon,
  Layers,
  Play,
  Save,
  Settings2,
  Star,
  Trash2,
} from "lucide-react";
import type { MediaAssetKind } from "../bindings";
import { ArtworkImg } from "../components/ArtworkImg";
import { api } from "../ipc/client";
import { useMegaBoxStore } from "../store/useMegaBoxStore";

function formatPlaytime(secs: number | null | undefined): string {
  if (!secs) return "—";
  const hrs = secs / 3600;
  return hrs >= 1 ? `${hrs.toFixed(1)} hrs` : `${Math.max(1, Math.round(secs / 60))} mins`;
}

function formatDate(unixSecs: number | null): string {
  if (!unixSecs) return "—";
  try {
    return new Date(unixSecs * 1000).toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  } catch {
    return "—";
  }
}

const ARTWORK_SLOTS: ReadonlyArray<{
  kind: MediaAssetKind;
  label: string;
  hint: string;
  field: "cover" | "header" | "hero" | "logo";
}> = [
  { kind: "box_front", label: "Vertical Poster Cover", hint: "600 × 900 (2:3)", field: "cover" },
  { kind: "header", label: "Wide Recent Capsule", hint: "460 × 215 (16:9)", field: "header" },
  { kind: "hero", label: "Hero Background Banner", hint: "1920 × 620 wide", field: "hero" },
  { kind: "clear_logo", label: "Clear Logo Overlay", hint: "Transparent PNG", field: "logo" },
];

export function GameDetailsView() {
  const details = useMegaBoxStore((s) => s.selectedGameDetails);
  const closeGameDetails = useMegaBoxStore((s) => s.closeGameDetails);
  const launchGame = useMegaBoxStore((s) => s.launchGame);
  const toggleFavorite = useMegaBoxStore((s) => s.toggleFavorite);
  const toggleHidden = useMegaBoxStore((s) => s.toggleHidden);
  const selectLaunchTarget = useMegaBoxStore((s) => s.selectLaunchTarget);
  const updateMetadata = useMegaBoxStore((s) => s.updateMetadata);
  const setGameArtwork = useMegaBoxStore((s) => s.setGameArtwork);
  const removeGame = useMegaBoxStore((s) => s.removeGame);

  const [showProperties, setShowProperties] = useState(false);
  const [propTab, setPropTab] = useState<"metadata" | "artwork">("artwork");
  const [confirmDelete, setConfirmDelete] = useState(false);

  const [title, setTitle] = useState(details?.game.title ?? "");
  const [year, setYear] = useState(details?.game.release_year?.toString() ?? "");
  const [developer, setDeveloper] = useState(details?.game.developer ?? "");
  const [publisher, setPublisher] = useState(details?.game.publisher ?? "");
  const [genres, setGenres] = useState(details?.game.genres.join(", ") ?? "");
  const [description, setDescription] = useState(details?.game.description ?? "");
  const [lockFields, setLockFields] = useState(true);
  const [manualArtPaths, setManualArtPaths] = useState<Partial<Record<MediaAssetKind, string>>>({});

  if (!details) return null;

  const { game, targets, platform_name, artwork } = details;
  const activeTarget =
    targets.find((t) => t.id === game.default_target_id) ?? targets[0] ?? null;

  const openProperties = (tab: "metadata" | "artwork") => {
    setTitle(game.title);
    setYear(game.release_year?.toString() ?? "");
    setDeveloper(game.developer ?? "");
    setPublisher(game.publisher ?? "");
    setGenres(game.genres.join(", "));
    setDescription(game.description ?? "");
    setPropTab(tab);
    setShowProperties(true);
  };

  const handleBrowseArtwork = async (kind: MediaAssetKind) => {
    const picked = await api.pickFile("image");
    if (picked) {
      await setGameArtwork(game.id, kind, picked);
    }
  };

  const saveMetadata = async () => {
    const parsedYear = year.trim() ? Number(year.trim()) : null;
    await updateMetadata(game.id, {
      title: title.trim() || null,
      release_year: parsedYear && Number.isFinite(parsedYear) ? parsedYear : null,
      developer: developer.trim() || null,
      publisher: publisher.trim() || null,
      description: description.trim() || null,
      genres: genres
        .split(",")
        .map((g) => g.trim())
        .filter(Boolean),
      lock_edited_fields: lockFields,
    });
    setShowProperties(false);
  };

  return (
    <div
      data-testid="game-details-view"
      className="h-full overflow-y-auto mb-no-scrollbar bg-[#0e141b]"
    >
      {/* 44vh Full-Bleed Steam Big Picture Hero Banner */}
      <div className="relative h-[44vh] min-h-[300px] max-h-[460px] w-full overflow-hidden">
        <ArtworkImg
          sources={[artwork.hero, artwork.header, artwork.cover]}
          alt={game.title}
          title={game.title}
          subtitle={platform_name}
          className="w-full h-full object-cover object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0e141b] via-[#0e141b]/45 to-black/45" />
        <div className="absolute inset-0 bg-gradient-to-r from-[#0e141b]/80 via-transparent to-transparent" />

        {/* Back Button */}
        <button
          type="button"
          data-focusable="true"
          data-focus-row="details-top"
          data-testid="details-back-btn"
          onClick={closeGameDetails}
          className="sbp-btn absolute top-5 left-10 px-4 py-2 bg-black/55 hover:bg-black/80 text-xs font-bold text-white inline-flex items-center gap-2 backdrop-blur-md cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back</span>
        </button>

        {/* Clear Logo or Crisp Display Title anchored bottom-left */}
        <div className="absolute left-12 right-12 bottom-6 flex items-end justify-between gap-6">
          <div className="max-w-2xl">
            {artwork.logo ? (
              <ArtworkImg
                sources={[artwork.logo]}
                alt={game.title}
                hideFallback
                className="h-24 w-auto max-w-[520px] object-contain object-left drop-shadow-[0_6px_24px_rgba(0,0,0,0.85)]"
              />
            ) : (
              <h1 className="text-5xl font-black tracking-tight text-white drop-shadow-lg">
                {game.title}
              </h1>
            )}
          </div>
          {artwork.cover && (
            <div className="hidden lg:block w-[112px] aspect-[2/3] rounded-[3px] overflow-hidden shadow-2xl border border-white/15 shrink-0">
              <ArtworkImg
                sources={[artwork.cover, artwork.header]}
                alt={game.title}
                className="w-full h-full object-cover"
              />
            </div>
          )}
        </div>
      </div>

      {/* Steam Big Picture Action & Stats Strip */}
      <div className="px-12 pb-12 space-y-7">
        <div className="flex flex-wrap items-center justify-between gap-6 py-4 border-b border-white/10">
          {/* Iconic Steam Green PLAY + Utility Buttons */}
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              data-focusable="true"
              data-focus-default="true"
              data-focus-row="details-actions"
              data-testid="details-play-btn"
              onClick={() => void launchGame(game.id, activeTarget?.id ?? null)}
              className="sbp-play-btn h-12 px-10 inline-flex items-center gap-2.5 text-base font-extrabold tracking-wider uppercase cursor-pointer"
            >
              <Play className="w-5 h-5 fill-white" />
              <span>Play</span>
            </button>

            <button
              type="button"
              data-focusable="true"
              data-focus-row="details-actions"
              data-testid="details-favorite-btn"
              onClick={() => void toggleFavorite(game.id)}
              title="Toggle Favorite"
              className={`sbp-btn h-12 px-4 inline-flex items-center gap-2 text-sm font-bold cursor-pointer ${
                game.favorite
                  ? "bg-amber-500/20 text-amber-300 border border-amber-400/40"
                  : "bg-[#2a323e] hover:bg-[#36404f] text-white"
              }`}
            >
              <Star className={`w-4 h-4 ${game.favorite ? "fill-amber-300" : ""}`} />
              <span>{game.favorite ? "Favorited" : "Favorite"}</span>
            </button>

            <button
              type="button"
              data-focusable="true"
              data-focus-row="details-actions"
              data-testid="details-properties-btn"
              onClick={() =>
                showProperties ? setShowProperties(false) : openProperties("artwork")
              }
              className="sbp-btn h-12 px-4 bg-[#2a323e] hover:bg-[#36404f] text-white inline-flex items-center gap-2 text-sm font-bold cursor-pointer"
            >
              <Settings2 className="w-4 h-4" />
              <span>Properties &amp; Art</span>
            </button>

            <button
              type="button"
              data-focusable="true"
              data-focus-row="details-actions"
              onClick={() => void toggleHidden(game.id)}
              className="sbp-btn h-12 px-3.5 bg-[#2a323e] hover:bg-[#36404f] text-[#c7d0db] hover:text-white inline-flex items-center gap-2 text-sm font-semibold cursor-pointer"
              title={game.hidden ? "Unhide game" : "Hide game"}
            >
              {game.hidden ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
            </button>

            {confirmDelete ? (
              <div className="flex items-center gap-2 pl-1">
                <button
                  type="button"
                  data-focusable="true"
                  data-focus-row="details-actions"
                  data-testid="details-confirm-remove-btn"
                  onClick={() => void removeGame(game.id)}
                  className="sbp-btn h-12 px-4 bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold uppercase tracking-wider cursor-pointer"
                >
                  Confirm Remove
                </button>
                <button
                  type="button"
                  data-focusable="true"
                  data-focus-row="details-actions"
                  onClick={() => setConfirmDelete(false)}
                  className="sbp-btn h-12 px-3.5 bg-[#2a323e] text-white text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                data-focusable="true"
                data-focus-row="details-actions"
                data-testid="details-remove-btn"
                onClick={() => setConfirmDelete(true)}
                className="sbp-btn h-12 px-3.5 bg-[#2a323e] hover:bg-rose-500/25 text-[#c7d0db] hover:text-rose-200 inline-flex items-center gap-2 text-sm font-semibold cursor-pointer"
                title="Remove from Library"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Steam Stats Strip (honest "—" for missing metadata) */}
          <div className="flex flex-wrap items-center gap-8 text-xs">
            <div>
              <div className="uppercase tracking-[0.16em] text-[#7c8796] font-bold text-[10px]">
                Play Time
              </div>
              <div className="text-sm font-bold text-white mt-0.5">
                {formatPlaytime(game.playtime_secs)}
              </div>
            </div>
            <div>
              <div className="uppercase tracking-[0.16em] text-[#7c8796] font-bold text-[10px]">
                Last Played
              </div>
              <div className="text-sm font-bold text-white mt-0.5">
                {formatDate(game.last_played_at)}
              </div>
            </div>
            <div>
              <div className="uppercase tracking-[0.16em] text-[#7c8796] font-bold text-[10px]">
                Released
              </div>
              <div data-testid="details-year" className="text-sm font-bold text-white mt-0.5">
                {game.release_year ?? "—"}
              </div>
            </div>
            <div>
              <div className="uppercase tracking-[0.16em] text-[#7c8796] font-bold text-[10px]">
                Developer
              </div>
              <div data-testid="details-developer" className="text-sm font-bold text-white mt-0.5">
                {game.developer ?? "—"}
              </div>
            </div>
            <div>
              <div className="uppercase tracking-[0.16em] text-[#7c8796] font-bold text-[10px]">
                Platform
              </div>
              <div className="text-sm font-bold text-[#66c0f4] mt-0.5">{platform_name}</div>
            </div>
          </div>
        </div>

        {/* Version / Launch Source Selector */}
        {targets.length > 0 && (
          <section className="space-y-2.5">
            <div className="flex items-center gap-2 text-xs uppercase tracking-[0.16em] font-bold text-[#8e98a6]">
              <Layers className="w-3.5 h-3.5 text-[#66c0f4]" />
              <span>Launch Target ({targets.length})</span>
            </div>
            <div className="flex flex-wrap gap-2.5">
              {targets.map((t) => {
                const selected = t.id === activeTarget?.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    data-focusable="true"
                    data-focus-row="details-targets"
                    data-testid={`target-btn-${t.id}`}
                    onClick={() => void selectLaunchTarget(game.id, t.id)}
                    className={`sbp-btn px-4 py-2 text-xs font-bold cursor-pointer ${
                      selected
                        ? "bg-white text-[#0e141b]"
                        : "bg-[#1c232d] hover:bg-[#2a323e] text-[#c7d0db]"
                    }`}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* Properties & Custom Artwork Editor */}
        {showProperties && (
          <section
            data-testid="details-properties-panel"
            className="bg-[#181f28] border border-white/10 rounded-[4px] p-6 space-y-5"
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  data-focusable="true"
                  onClick={() => setPropTab("artwork")}
                  className={`sbp-btn px-4 py-2 text-xs font-bold inline-flex items-center gap-2 cursor-pointer ${
                    propTab === "artwork"
                      ? "bg-[#1a9fff] text-[#081018]"
                      : "bg-[#232b36] text-[#c7d0db]"
                  }`}
                >
                  <ImageIcon className="w-4 h-4" />
                  <span>Custom Artwork</span>
                </button>
                <button
                  type="button"
                  data-focusable="true"
                  onClick={() => setPropTab("metadata")}
                  className={`sbp-btn px-4 py-2 text-xs font-bold inline-flex items-center gap-2 cursor-pointer ${
                    propTab === "metadata"
                      ? "bg-[#1a9fff] text-[#081018]"
                      : "bg-[#232b36] text-[#c7d0db]"
                  }`}
                >
                  <Settings2 className="w-4 h-4" />
                  <span>Metadata &amp; Details</span>
                </button>
              </div>
              <button
                type="button"
                data-focusable="true"
                onClick={() => setShowProperties(false)}
                className="sbp-btn px-3 py-1.5 bg-[#2a323e] text-xs font-bold text-white cursor-pointer"
              >
                Close
              </button>
            </div>

            {propTab === "artwork" ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {ARTWORK_SLOTS.map((slot) => (
                  <div
                    key={slot.kind}
                    className="p-4 bg-[#121820] border border-white/8 rounded-[3px] space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="text-sm font-bold text-white">{slot.label}</div>
                        <div className="text-[11px] text-[#8e98a6]">{slot.hint}</div>
                      </div>
                      <button
                        type="button"
                        data-focusable="true"
                        data-testid={`browse-art-${slot.kind}`}
                        onClick={() => void handleBrowseArtwork(slot.kind)}
                        className="sbp-btn px-3.5 py-2 bg-[#2a323e] hover:bg-[#36404f] text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <FolderOpen className="w-3.5 h-3.5 text-[#66c0f4]" />
                        <span>Browse...</span>
                      </button>
                    </div>
                    <div className="flex gap-2">
                      <input
                        value={manualArtPaths[slot.kind] ?? ""}
                        onChange={(e) =>
                          setManualArtPaths((prev) => ({ ...prev, [slot.kind]: e.target.value }))
                        }
                        placeholder="Or paste local PNG / JPG path..."
                        className="flex-1 px-3 py-1.5 bg-[#0e141b] border border-white/10 rounded-[3px] text-xs text-white"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const p = manualArtPaths[slot.kind]?.trim();
                          if (p) {
                            void setGameArtwork(game.id, slot.kind, p);
                            setManualArtPaths((prev) => ({ ...prev, [slot.kind]: "" }));
                          }
                        }}
                        className="sbp-btn px-3 py-1.5 bg-[#1a9fff]/20 text-[#66c0f4] text-xs font-bold cursor-pointer"
                      >
                        Apply
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
                  <label className="space-y-1">
                    <span className="text-xs font-bold text-[#9aa3ae]">Title</span>
                    <input
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      className="w-full px-3 py-2 rounded-[3px] bg-[#0e141b] border border-white/15 text-white"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-xs font-bold text-[#9aa3ae]">Release Year</span>
                    <input
                      value={year}
                      onChange={(e) => setYear(e.target.value)}
                      placeholder="e.g. 2024"
                      className="w-full px-3 py-2 rounded-[3px] bg-[#0e141b] border border-white/15 text-white"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-xs font-bold text-[#9aa3ae]">Developer</span>
                    <input
                      value={developer}
                      onChange={(e) => setDeveloper(e.target.value)}
                      className="w-full px-3 py-2 rounded-[3px] bg-[#0e141b] border border-white/15 text-white"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-xs font-bold text-[#9aa3ae]">Publisher</span>
                    <input
                      value={publisher}
                      onChange={(e) => setPublisher(e.target.value)}
                      className="w-full px-3 py-2 rounded-[3px] bg-[#0e141b] border border-white/15 text-white"
                    />
                  </label>
                </div>
                <label className="block space-y-1 text-sm">
                  <span className="text-xs font-bold text-[#9aa3ae]">Genres (comma-separated)</span>
                  <input
                    value={genres}
                    onChange={(e) => setGenres(e.target.value)}
                    placeholder="RPG, Action, Indie"
                    className="w-full px-3 py-2 rounded-[3px] bg-[#0e141b] border border-white/15 text-white"
                  />
                </label>
                <label className="block space-y-1 text-sm">
                  <span className="text-xs font-bold text-[#9aa3ae]">Description</span>
                  <textarea
                    rows={3}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="w-full px-3 py-2 rounded-[3px] bg-[#0e141b] border border-white/15 text-white"
                  />
                </label>
                <div className="flex items-center justify-between pt-1">
                  <label className="inline-flex items-center gap-2 text-xs text-[#c7d0db] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={lockFields}
                      onChange={(e) => setLockFields(e.target.checked)}
                    />
                    <span>Lock edited fields against future scans</span>
                  </label>
                  <button
                    type="button"
                    data-focusable="true"
                    onClick={() => void saveMetadata()}
                    className="sbp-play-btn px-5 py-2.5 text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer"
                  >
                    <Save className="w-4 h-4" />
                    <span>Save Properties</span>
                  </button>
                </div>
              </div>
            )}
          </section>
        )}

        {/* About & Game Info Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-[#161c24] border border-white/8 rounded-[4px] p-6 space-y-4">
            <h2 className="text-xs font-extrabold uppercase tracking-[0.18em] text-[#8e98a6]">
              About This Game
            </h2>
            <p className="text-sm leading-relaxed text-[#d4dce6]">
              {game.description ?? "—"}
            </p>
            {game.genres.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-2">
                {game.genres.map((genre) => (
                  <span
                    key={genre}
                    className="px-2.5 py-1 rounded-[2px] bg-[#232b36] text-[11px] font-bold text-[#9ec7e8]"
                  >
                    {genre}
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="bg-[#161c24] border border-white/8 rounded-[4px] p-6 space-y-3 text-xs">
            <h2 className="text-xs font-extrabold uppercase tracking-[0.18em] text-[#8e98a6]">
              Game Info
            </h2>
            <div className="flex justify-between gap-4 py-1.5 border-b border-white/6">
              <span className="text-[#8e98a6]">Publisher</span>
              <span className="font-semibold text-white text-right">{game.publisher ?? "—"}</span>
            </div>
            <div className="flex justify-between gap-4 py-1.5 border-b border-white/6">
              <span className="text-[#8e98a6]">Players</span>
              <span className="font-semibold text-white text-right">
                {game.max_players ? `Up to ${game.max_players}` : "—"}
              </span>
            </div>
            <div className="flex justify-between gap-4 py-1.5">
              <span className="text-[#8e98a6]">Source</span>
              <span className="font-semibold text-[#66c0f4] text-right">
                {activeTarget?.label ?? "—"}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
