/**
 * Library: LB/RB-style category tabs over a 2:3 poster wall, with the
 * 10-foot toolbar (add custom game, on-screen keyboard, sorting) and the
 * Collections drill-down.
 */
import React from "react";
import { api } from "../ipc/client";
import type { Collection_Serialize, GameCard_Serialize } from "../bindings";
import { useMegaBoxStore, type LibraryTab } from "../store/useMegaBoxStore";
import { BpButton, BpSelect, GameCapsule, PillTabs, cx } from "../components/kit";
import { Icon } from "../components/icons";
import { focusFirstIn } from "../input/focus";

const TABS: Array<{ id: LibraryTab; label: string }> = [
  { id: "all", label: "All Games" },
  { id: "installed", label: "Installed" },
  { id: "favorites", label: "Favorites" },
  { id: "collections", label: "Collections" },
  { id: "custom", label: "Custom / Non-Steam" },
  { id: "emulated", label: "Emulated" },
];

type SortKey = "title_asc" | "last_played_desc" | "playtime_desc" | "recently_added_desc";

const SORTS: Array<{ value: SortKey; label: string }> = [
  { value: "title_asc", label: "Title A-Z" },
  { value: "last_played_desc", label: "Recently Played" },
  { value: "playtime_desc", label: "Playtime" },
  { value: "recently_added_desc", label: "Recently Added" },
];

export default function LibraryView() {
  const libraryTab = useMegaBoxStore((s) => s.libraryTab);
  const setLibraryTab = useMegaBoxStore((s) => s.setLibraryTab);
  const oskQuery = useMegaBoxStore((s) => s.oskQuery);
  const searchQuery = useMegaBoxStore((s) => s.searchQuery);
  const openOverlay = useMegaBoxStore((s) => s.openOverlay);
  const navigate = useMegaBoxStore((s) => s.navigate);

  const [sort, setSort] = React.useState<SortKey>("title_asc");
  const [cards, setCards] = React.useState<GameCard_Serialize[] | null>(null);
  const [collections, setCollections] = React.useState<Collection_Serialize[]>([]);
  const [selectedCollection, setSelectedCollection] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    const raf = requestAnimationFrame(() => focusFirstIn());
    return () => cancelAnimationFrame(raf);
  }, []);

  React.useEffect(() => {
    if (libraryTab !== "collections") return;
    void api
      .listCollections()
      .then((list) => {
        setCollections(list);
        setSelectedCollection((cur) => cur ?? list[0]?.id ?? null);
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : String(err)));
  }, [libraryTab]);

  React.useEffect(() => {
    const search = (oskQuery || searchQuery).trim() || null;
    let cancelled = false;
    const load = async () => {
      setError(null);
      try {
        if (libraryTab === "collections") {
          if (!selectedCollection) {
            setCards([]);
            return;
          }
          const list = await api.queryCollectionGames(selectedCollection, false);
          if (!cancelled) setCards(list);
          return;
        }
        const list = await api.queryGames({
          platform_id: null,
          source_kind:
            libraryTab === "custom" ? "standalone" : libraryTab === "emulated" ? "emulator" : null,
          favorites_only: libraryTab === "favorites",
          include_hidden: false,
          installed_only: libraryTab === "installed",
          search,
          sort_by: sort,
          limit: null,
          offset: null,
        });
        if (!cancelled) setCards(list);
      } catch (err) {
        if (!cancelled) {
          setCards([]);
          setError(err instanceof Error ? err.message : String(err));
        }
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [libraryTab, sort, oskQuery, searchQuery, selectedCollection]);

  const openDetails = (gameId: string) => navigate("details", gameId);
  const emptyHint: Record<LibraryTab, string> = {
    all: "No games match this view yet.",
    installed: "No installed games right now.",
    favorites: "No favorites yet — press Y on any game to add one.",
    collections: "This collection is empty.",
    custom: "No custom games yet — use ADD CUSTOM GAME in the toolbar.",
    emulated: "No emulated games found.",
  };

  return (
    <div
      data-testid="library-view"
      data-focus-scope="true"
      className="h-full overflow-y-auto bp-scroll px-12 pb-24"
    >
      <div className="flex items-end justify-between pt-6">
        <h1 className="text-[30px] font-bold text-bp-text">Library</h1>
        <div className="flex items-center gap-3">
          <BpSelect
            testId="library-sort-select"
            value={sort}
            onChange={(v) => setSort(v as SortKey)}
            options={SORTS}
            className="w-[220px]"
          />
          <BpButton testId="open-osk-btn" icon="search" onClick={() => openOverlay("osk")}>
            SEARCH
          </BpButton>
          <BpButton testId="topbar-add-game-btn" tone="blue" icon="plus" onClick={() => openOverlay("addGame")}>
            ADD CUSTOM GAME
          </BpButton>
        </div>
      </div>

      <div className="mt-4">
        <PillTabs
          testIdPrefix="library-tab"
          shoulderHint
          tabs={TABS}
          active={libraryTab}
          onChange={(id) => setLibraryTab(id as LibraryTab)}
        />
      </div>

      {error ? (
        <div className="mt-10 rounded-lg bg-bp-red/15 px-6 py-4 text-[15px] text-bp-red">{error}</div>
      ) : null}

      {libraryTab === "collections" && collections.length > 0 ? (
        <div className="mt-6 flex flex-wrap gap-3">
          {collections.map((collection) => (
            <button
              key={collection.id}
              type="button"
              data-testid={`library-collection-${collection.id}`}
              onClick={() => setSelectedCollection(collection.id)}
              className={cx(
                "bp-focusable bp-focus-square relative flex items-center gap-3 rounded-lg px-5 py-3 text-left",
                selectedCollection === collection.id ? "bg-bp-card ring-2 ring-bp-focus" : "bg-bp-panel",
              )}
            >
              <span className="rounded bg-bp-raised px-2 py-0.5 text-[11px] font-bold bp-caps text-bp-dim">
                {collection.kind}
              </span>
              <span className="text-[16px] font-semibold text-bp-text">{collection.name}</span>
            </button>
          ))}
        </div>
      ) : null}

      {cards === null ? (
        <div className="mt-10 text-[15px] text-bp-faint">Loading library…</div>
      ) : cards.length === 0 && !error ? (
        <div className="mt-10 text-[16px] text-bp-dim">{emptyHint[libraryTab]}</div>
      ) : cards.length > 0 ? (
        <div
          data-testid="library-poster-grid"
          className="mt-6 grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-4"
        >
          {cards.map((card) => (
            <GameCapsule key={card.game.id} card={card} onClick={() => openDetails(card.game.id)} />
          ))}
        </div>
      ) : null}

      {(oskQuery || searchQuery).trim() && cards && cards.length > 0 ? (
        <div className="mt-4 flex items-center gap-2 text-[14px] text-bp-faint">
          <Icon name="search" size={14} />
          {cards.length} result{(cards.length === 1 ? "" : "s")} for "{(oskQuery || searchQuery).trim()}"
        </div>
      ) : null}
    </div>
  );
}
