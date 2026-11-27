/**
 * Top search sheet with live library results (debounced catalog query).
 */
import React from "react";
import { api } from "../ipc/client";
import type { GameCard_Serialize } from "../bindings";
import { useMegaBoxStore } from "../store/useMegaBoxStore";
import { GameArt, IconButton, cx } from "./kit";
import { Icon } from "./icons";
import { focusFirstIn } from "../input/focus";

export default function SearchOverlay() {
  const open = useMegaBoxStore((s) => s.overlays.search);
  const query = useMegaBoxStore((s) => s.searchQuery);
  const setSearchQuery = useMegaBoxStore((s) => s.setSearchQuery);
  const closeOverlay = useMegaBoxStore((s) => s.closeOverlay);
  const navigate = useMegaBoxStore((s) => s.navigate);

  const [results, setResults] = React.useState<GameCard_Serialize[]>([]);
  const [searching, setSearching] = React.useState(false);
  const inputRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (!open) {
      setResults([]);
      return;
    }
    const raf = requestAnimationFrame(() => focusFirstIn());
    return () => cancelAnimationFrame(raf);
  }, [open]);

  React.useEffect(() => {
    if (!open) return;
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults([]);
      setSearching(false);
      return;
    }
    setSearching(true);
    const timer = window.setTimeout(() => {
      void api
        .queryGames({
          platform_id: null,
          source_kind: null,
          favorites_only: false,
          include_hidden: false,
          installed_only: false,
          search: trimmed,
          sort_by: "title_asc",
          limit: 8,
          offset: null,
        })
        .then((cards) => {
          setResults(cards);
          setSearching(false);
        })
        .catch(() => {
          setResults([]);
          setSearching(false);
        });
    }, 300);
    return () => window.clearTimeout(timer);
  }, [open, query]);

  if (!open) return null;

  const openGame = (gameId: string) => {
    closeOverlay("search");
    setSearchQuery("");
    navigate("details", gameId);
  };

  return (
    <div className="fixed inset-0 z-40" data-testid="search-overlay-root">
      <button
        type="button"
        aria-label="Close search"
        onClick={() => {
          closeOverlay("search");
          setSearchQuery("");
        }}
        className="bp-fadein absolute inset-0 cursor-default bg-black/20"
      />
      <div
        data-testid="search-overlay"
        data-focus-scope="true"
        className="bp-pop relative bg-bp-raised/95 shadow-2xl shadow-black/60 backdrop-blur-md"
      >
        <div className="flex items-center gap-2 py-0 pl-6">
          <span className="text-[#10161c]">
            <Icon name="search" size={22} />
          </span>
          <input
            ref={inputRef}
            type="text"
            data-testid="search-input"
            autoFocus
            value={query}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search for games or profiles..."
            className="bp-focusable bp-focus-plain h-14 flex-1 bg-white px-3 text-[17px] font-medium text-[#10161c] italic placeholder:text-gray-500 focus:bg-white"
          />
          <div className="flex items-center gap-1 bg-black px-2 py-2">
            <IconButton
              icon="close"
              label="Close search"
              testId="search-close-btn"
              onClick={() => {
                closeOverlay("search");
                setSearchQuery("");
              }}
            />
          </div>
        </div>

        {query.trim().length >= 2 ? (
          <div className="max-h-[50vh] overflow-y-auto bp-scroll border-t border-bp-line px-6 py-3">
            {searching ? (
              <div className="py-3 text-[15px] text-bp-faint">Searching…</div>
            ) : results.length === 0 ? (
              <div className="py-3 text-[15px] text-bp-faint">No results for "{query.trim()}"</div>
            ) : (
              results.map((card) => (
                <button
                  key={card.game.id}
                  type="button"
                  data-testid={`search-result-${card.game.id}`}
                  onClick={() => openGame(card.game.id)}
                  className={cx(
                    "bp-focusable bp-focus-square relative flex w-full items-center gap-4 rounded-md px-3 py-2 text-left hover:bg-white/5",
                  )}
                >
                  <span className="h-10 w-10 shrink-0 overflow-hidden rounded-md">
                    <GameArt src={card.artwork.cover} alt={card.game.title} title={card.game.title} />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-[16px] font-semibold text-bp-text">{card.game.title}</span>
                    <span className="block text-[13px] text-bp-faint">{card.platform_name}</span>
                  </span>
                </button>
              ))
            )}
          </div>
        ) : (
          <div className="border-t border-bp-line px-6 py-3 text-[15px] text-bp-faint">
            Type to search your library.
          </div>
        )}
      </div>
    </div>
  );
}
