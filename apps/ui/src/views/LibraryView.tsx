import { ArrowUpDown, Plus, RefreshCw, Star, X } from "lucide-react";
import type { GameSortBy } from "../bindings";
import { ArtworkImg } from "../components/ArtworkImg";
import { GlyphBadge } from "../components/GlyphIcon";
import { LIBRARY_TABS, useMegaBoxStore } from "../store/useMegaBoxStore";

const SORT_OPTIONS: ReadonlyArray<{ id: GameSortBy; label: string }> = [
  { id: "title_asc", label: "A – Z" },
  { id: "last_played_desc", label: "Last Played" },
  { id: "playtime_desc", label: "Most Played" },
  { id: "recently_added_desc", label: "Recently Added" },
];

export function LibraryView() {
  const games = useMegaBoxStore((s) => s.games);
  const bootstrap = useMegaBoxStore((s) => s.bootstrap);
  const libraryTab = useMegaBoxStore((s) => s.libraryTab);
  const librarySort = useMegaBoxStore((s) => s.librarySort);
  const selectedCollectionId = useMegaBoxStore((s) => s.selectedCollectionId);
  const searchQuery = useMegaBoxStore((s) => s.searchQuery);
  const scanning = useMegaBoxStore((s) => s.scanning);

  const setLibraryTab = useMegaBoxStore((s) => s.setLibraryTab);
  const setLibrarySort = useMegaBoxStore((s) => s.setLibrarySort);
  const openCollection = useMegaBoxStore((s) => s.openCollection);
  const setSearchQuery = useMegaBoxStore((s) => s.setSearchQuery);
  const setFocusedCard = useMegaBoxStore((s) => s.setFocusedCard);
  const openGameDetails = useMegaBoxStore((s) => s.openGameDetails);
  const setShowAddGame = useMegaBoxStore((s) => s.setShowAddGame);
  const scanLibrary = useMegaBoxStore((s) => s.scanLibrary);

  const currentSortLabel =
    SORT_OPTIONS.find((s) => s.id === librarySort)?.label ?? "A – Z";

  const cycleSort = () => {
    const idx = SORT_OPTIONS.findIndex((s) => s.id === librarySort);
    const next = SORT_OPTIONS[(idx + 1) % SORT_OPTIONS.length].id;
    void setLibrarySort(next);
  };

  return (
    <div
      data-testid="library-view"
      className="h-full flex flex-col bg-[#0e141b] overflow-hidden"
    >
      {/* Authentic Steam Big Picture LB / RB Category Tab Bar */}
      <div className="px-10 pt-3 border-b border-white/10 bg-[#121821] shrink-0">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-1 overflow-x-auto mb-no-scrollbar">
            <span className="mr-1 opacity-80 shrink-0">
              <GlyphBadge button="page_prev" />
            </span>
            {LIBRARY_TABS.map((tab) => {
              const active = libraryTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  data-focusable="true"
                  data-focus-row="library-tabs"
                  data-testid={`library-tab-${tab.id}`}
                  onClick={() => void setLibraryTab(tab.id)}
                  className={`sbp-btn relative px-3 py-3 text-[13px] font-bold tracking-wide whitespace-nowrap cursor-pointer ${
                    active ? "text-white" : "text-[#8e98a6] hover:text-white"
                  }`}
                >
                  <span>{tab.label}</span>
                  {active && (
                    <span className="absolute inset-x-2 bottom-0 h-[3px] bg-[#1a9fff] rounded-t" />
                  )}
                </button>
              );
            })}
            <span className="ml-1 opacity-80 shrink-0">
              <GlyphBadge button="page_next" />
            </span>
          </div>

          <div className="flex items-center gap-2 pb-1.5 shrink-0">
            <button
              type="button"
              data-focusable="true"
              data-focus-row="library-tabs"
              data-testid="library-sort-btn"
              onClick={cycleSort}
              className="sbp-btn px-3 py-2 bg-[#232b36] hover:bg-[#2d3745] text-xs font-bold text-[#d4dce6] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowUpDown className="w-3.5 h-3.5 text-[#66c0f4]" />
              <span>Sort: {currentSortLabel}</span>
            </button>

            <button
              type="button"
              data-focusable="true"
              data-focus-row="library-tabs"
              data-testid="library-add-game-btn"
              onClick={() => setShowAddGame(true)}
              className="sbp-btn px-3.5 py-2 bg-[#1a9fff] hover:bg-[#31abff] text-xs font-extrabold text-[#081018] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Game</span>
            </button>
          </div>
        </div>

        {/* Sub-bar: Collection selector or Search filter chip */}
        <div className="flex items-center justify-between py-2.5 text-xs text-[#8e98a6]">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-semibold text-[#c7d0db]">{games.length} games</span>
            {searchQuery && (
              <button
                type="button"
                data-focusable="true"
                data-focus-row="library-subbar"
                onClick={() => void setSearchQuery("")}
                className="sbp-btn inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#1a9fff]/20 text-[#66c0f4] font-bold cursor-pointer"
              >
                <span>Search: &ldquo;{searchQuery}&rdquo;</span>
                <X className="w-3.5 h-3.5" />
              </button>
            )}
            {libraryTab === "collections" && bootstrap && (
              <div className="flex items-center gap-2 ml-2">
                {bootstrap.collections.map((col) => {
                  const active = selectedCollectionId === col.id;
                  return (
                    <button
                      key={col.id}
                      type="button"
                      data-focusable="true"
                      data-focus-row="library-subbar"
                      onClick={() => void openCollection(col.id)}
                      className={`sbp-btn px-3 py-1 font-bold cursor-pointer ${
                        active
                          ? "bg-white text-[#0e141b]"
                          : "bg-[#232b36] text-[#c7d0db] hover:bg-[#2f3948]"
                      }`}
                    >
                      {col.name}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Steam Big Picture Vertical 2:3 Poster Art Grid */}
      <div className="flex-1 overflow-y-auto mb-no-scrollbar px-12 py-7">
        {games.length === 0 ? (
          <div className="h-full min-h-[320px] flex flex-col items-center justify-center text-center gap-4">
            <div className="text-xl font-bold text-white">No games match this view</div>
            <p className="text-sm text-[#9aa3ae] max-w-md">
              {searchQuery
                ? `Nothing found for "${searchQuery}". Clear your search or add a custom game.`
                : "Scan your installed storefronts or add any PC executable or ROM manually."}
            </p>
            <div className="flex items-center gap-3 pt-1">
              <button
                type="button"
                data-focusable="true"
                data-focus-default="true"
                onClick={() => setShowAddGame(true)}
                className="sbp-play-btn px-6 py-2.5 text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add Custom Game</span>
              </button>
              <button
                type="button"
                data-focusable="true"
                onClick={() => void scanLibrary()}
                className="sbp-btn px-5 py-2.5 bg-[#2a323e] hover:bg-[#36404f] text-sm font-bold text-white inline-flex items-center gap-2 cursor-pointer"
              >
                <RefreshCw className={`w-4 h-4 ${scanning ? "animate-spin" : ""}`} />
                <span>Scan Libraries</span>
              </button>
            </div>
          </div>
        ) : (
          <div
            data-testid="library-poster-grid"
            className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7 gap-5 pb-8"
          >
            {games.map((card, idx) => (
              <button
                key={card.game.id}
                type="button"
                data-focusable="true"
                data-focus-default={idx === 0 ? "true" : undefined}
                data-testid={`game-card-${card.game.id}`}
                onFocus={() => setFocusedCard(card)}
                onMouseEnter={() => setFocusedCard(card)}
                onClick={() => void openGameDetails(card.game.id)}
                className="sbp-card aspect-[2/3] w-full overflow-hidden bg-[#1a2029] text-left cursor-pointer group"
              >
                <ArtworkImg
                  sources={[card.artwork.cover, card.artwork.header, card.artwork.hero]}
                  alt={card.game.title}
                  title={card.game.title}
                  subtitle={card.platform_name}
                  className="w-full h-full object-cover"
                />
                {card.game.favorite && (
                  <span className="absolute top-2 right-2 p-1 rounded-full bg-black/70 text-amber-400">
                    <Star className="w-3.5 h-3.5 fill-amber-400" />
                  </span>
                )}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
