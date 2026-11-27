import { ArrowRight, Plus, RefreshCw, Star } from "lucide-react";
import type { GameCard_Serialize } from "../bindings";
import { ArtworkImg } from "../components/ArtworkImg";
import { useMegaBoxStore } from "../store/useMegaBoxStore";

function formatPlaytime(secs: number | null | undefined): string {
  if (!secs) return "Never played";
  const hrs = secs / 3600;
  return hrs >= 1 ? `${hrs.toFixed(1)} hrs` : `${Math.max(1, Math.round(secs / 60))} mins`;
}

function sourceBadge(kinds: string[]): string {
  if (kinds.includes("steam")) return "STEAM";
  if (kinds.includes("epic")) return "EPIC";
  if (kinds.includes("gog")) return "GOG";
  if (kinds.includes("xbox")) return "XBOX";
  if (kinds.includes("emulator")) return "EMULATED";
  if (kinds.includes("standalone")) return "NON-STEAM";
  return "GAME";
}

function PosterCard({
  card,
  rowId,
  wide = false,
  isDefault = false,
  onFocusCard,
  onOpen,
}: {
  card: GameCard_Serialize;
  rowId: string;
  wide?: boolean;
  isDefault?: boolean;
  onFocusCard: (card: GameCard_Serialize) => void;
  onOpen: (id: string) => void;
}) {
  const hasArt = Boolean(
    wide
      ? card.artwork.header || card.artwork.hero || card.artwork.cover
      : card.artwork.cover || card.artwork.header || card.artwork.hero,
  );

  return (
    <button
      type="button"
      data-focusable="true"
      data-focus-row={rowId}
      data-focus-default={isDefault ? "true" : undefined}
      data-testid={isDefault ? `home-lead-card-${card.game.id}` : `home-card-${rowId}-${card.game.id}`}
      onFocus={() => onFocusCard(card)}
      onMouseEnter={() => onFocusCard(card)}
      onClick={() => onOpen(card.game.id)}
      className={`sbp-card shrink-0 overflow-hidden bg-[#1a2029] text-left cursor-pointer group ${
        wide ? "w-[386px] h-[228px]" : "w-[152px] h-[228px]"
      }`}
    >
      <ArtworkImg
        sources={
          wide
            ? [card.artwork.header, card.artwork.hero, card.artwork.cover]
            : [card.artwork.cover, card.artwork.header, card.artwork.hero]
        }
        alt={card.game.title}
        title={card.game.title}
        subtitle={card.platform_name}
        className="w-full h-full object-cover"
      />
      <div className="absolute top-2 left-2 flex items-center gap-1">
        <span className="px-1.5 py-0.5 rounded-[2px] bg-black/75 text-[10px] font-bold tracking-wider text-white/90 backdrop-blur-sm">
          {sourceBadge(card.source_kinds)}
        </span>
      </div>
      {card.game.favorite && (
        <span className="absolute top-2 right-2 p-1 rounded-full bg-black/70 text-amber-400">
          <Star className="w-3 h-3 fill-amber-400" />
        </span>
      )}
      {!hasArt && (
        <div className="absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-black/70 to-transparent pointer-events-none" />
      )}
    </button>
  );
}

export function HomeHub() {
  const recentGames = useMegaBoxStore((s) => s.recentGames);
  const favoriteGames = useMegaBoxStore((s) => s.favoriteGames);
  const customGames = useMegaBoxStore((s) => s.customGames);
  const emulatedGames = useMegaBoxStore((s) => s.emulatedGames);
  const bootstrap = useMegaBoxStore((s) => s.bootstrap);
  const collectionGamesMap = useMegaBoxStore((s) => s.collectionGamesMap);
  const focusedCard = useMegaBoxStore((s) => s.focusedCard);
  const scanning = useMegaBoxStore((s) => s.scanning);

  const setFocusedCard = useMegaBoxStore((s) => s.setFocusedCard);
  const openGameDetails = useMegaBoxStore((s) => s.openGameDetails);
  const setTab = useMegaBoxStore((s) => s.setTab);
  const openCollection = useMegaBoxStore((s) => s.openCollection);
  const setShowAddGame = useMegaBoxStore((s) => s.setShowAddGame);
  const scanLibrary = useMegaBoxStore((s) => s.scanLibrary);

  const heroCard = focusedCard ?? recentGames[0] ?? null;

  return (
    <div
      data-testid="home-hub-view"
      className="relative h-full overflow-y-auto mb-no-scrollbar"
    >
      {/* Full-bleed crossfading Steam Big Picture Hero backdrop */}
      <div className="fixed inset-x-0 top-0 h-[62vh] pointer-events-none z-0 overflow-hidden">
        {heroCard && (
          <div key={heroCard.game.id} className="w-full h-full opacity-55 transition-opacity duration-500">
            <ArtworkImg
              sources={[heroCard.artwork.hero, heroCard.artwork.header, heroCard.artwork.cover]}
              alt=""
              hideFallback
              className="w-full h-full object-cover object-center scale-[1.02]"
            />
          </div>
        )}
        <div className="absolute inset-0 sbp-hero-vignette" />
      </div>

      <div className="relative z-10 px-12 pt-10 pb-14 space-y-10">
        {/* Focused Game Spotlight Header (Steam Deck / Big Picture style) */}
        <section className="min-h-[112px] flex flex-col justify-end">
          {heroCard ? (
            <div className="max-w-3xl">
              <div className="flex items-center gap-2.5 text-[11px] font-bold uppercase tracking-[0.18em] text-[#66c0f4] mb-1.5">
                <span>{sourceBadge(heroCard.source_kinds)}</span>
                <span className="text-white/30">•</span>
                <span className="text-[#b8c2ce]">{heroCard.platform_name}</span>
                <span className="text-white/30">•</span>
                <span className="text-[#b8c2ce]">{formatPlaytime(heroCard.game.playtime_secs)}</span>
              </div>
              <h1
                data-testid="home-spotlight-title"
                className="text-4xl font-extrabold tracking-tight text-white drop-shadow-lg truncate"
              >
                {heroCard.game.title}
              </h1>
            </div>
          ) : (
            <div className="max-w-2xl space-y-4 py-6">
              <h1 className="text-4xl font-extrabold tracking-tight text-white">
                Your Games, Big Picture Ready
              </h1>
              <p className="text-sm text-[#b8c2ce]">
                Scan your installed Steam, Epic, GOG, or Xbox libraries automatically, or add any
                custom PC game or emulated ROM in seconds.
              </p>
              <div className="flex items-center gap-3 pt-1">
                <button
                  type="button"
                  data-focusable="true"
                  data-focus-default="true"
                  data-focus-row="empty-actions"
                  onClick={() => void scanLibrary()}
                  className="sbp-play-btn px-6 py-3 text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
                >
                  <RefreshCw className={`w-4 h-4 ${scanning ? "animate-spin" : ""}`} />
                  <span>{scanning ? "Scanning Libraries..." : "Scan Installed Games"}</span>
                </button>
                <button
                  type="button"
                  data-focusable="true"
                  data-focus-row="empty-actions"
                  onClick={() => setShowAddGame(true)}
                  className="sbp-btn px-6 py-3 bg-[#2a323e] hover:bg-[#36404f] text-sm font-bold text-white inline-flex items-center gap-2 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add Custom Game</span>
                </button>
              </div>
            </div>
          )}
        </section>

        {/* RECENT GAMES — Wide #1 Lead Card + 2:3 Steam Vertical Posters */}
        {recentGames.length > 0 && (
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-extrabold uppercase tracking-[0.18em] text-[#9aa3ae]">
                Recent Games
              </h2>
              <span className="text-xs text-[#6f7885] font-semibold">
                {recentGames.length} titles
              </span>
            </div>
            <div className="flex items-end gap-4 overflow-x-auto mb-no-scrollbar py-4 px-5 -mx-5">
              {recentGames.map((card, idx) => (
                <PosterCard
                  key={card.game.id}
                  card={card}
                  rowId="recent"
                  wide={idx === 0}
                  isDefault={idx === 0}
                  onFocusCard={setFocusedCard}
                  onOpen={(id) => void openGameDetails(id)}
                />
              ))}
              <button
                type="button"
                data-focusable="true"
                data-focus-row="recent"
                onClick={() => setTab("library")}
                className="sbp-card shrink-0 w-[152px] h-[228px] bg-[#1a2029]/90 border border-white/10 hover:bg-[#232b37] flex flex-col items-center justify-center gap-3 text-[#c7d0db] hover:text-white cursor-pointer"
              >
                <ArrowRight className="w-7 h-7 text-[#1a9fff]" />
                <span className="text-xs font-bold uppercase tracking-wider">All Library</span>
              </button>
            </div>
          </section>
        )}

        {/* FAVORITES SHELF */}
        {favoriteGames.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-xs font-extrabold uppercase tracking-[0.18em] text-[#9aa3ae]">
              Favorites
            </h2>
            <div className="flex items-center gap-4 overflow-x-auto mb-no-scrollbar py-4 px-5 -mx-5">
              {favoriteGames.map((card) => (
                <PosterCard
                  key={card.game.id}
                  card={card}
                  rowId="favorites"
                  onFocusCard={setFocusedCard}
                  onOpen={(id) => void openGameDetails(id)}
                />
              ))}
            </div>
          </section>
        )}

        {/* NON-STEAM & CUSTOM GAMES SHELF */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-extrabold uppercase tracking-[0.18em] text-[#9aa3ae]">
              Non-Steam &amp; Custom Games
            </h2>
          </div>
          <div className="flex items-center gap-4 overflow-x-auto mb-no-scrollbar py-3 px-1 -mx-1">
            <button
              type="button"
              data-focusable="true"
              data-focus-row="custom"
              data-testid="home-add-custom-game-tile"
              onClick={() => setShowAddGame(true)}
              className="sbp-card shrink-0 w-[152px] h-[228px] bg-[#1a2029]/90 border border-dashed border-white/20 hover:border-white/50 hover:bg-[#232b37] flex flex-col items-center justify-center gap-3 px-4 text-center cursor-pointer"
            >
              <span className="w-11 h-11 rounded-full bg-[#1a9fff]/20 text-[#66c0f4] flex items-center justify-center">
                <Plus className="w-6 h-6" />
              </span>
              <span className="text-xs font-bold text-white leading-snug">
                Add Custom Game or ROM
              </span>
            </button>
            {customGames.map((card) => (
              <PosterCard
                key={card.game.id}
                card={card}
                rowId="custom"
                onFocusCard={setFocusedCard}
                onOpen={(id) => void openGameDetails(id)}
              />
            ))}
          </div>
        </section>

        {/* EMULATED CLASSICS SHELF */}
        {emulatedGames.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-xs font-extrabold uppercase tracking-[0.18em] text-[#9aa3ae]">
              Emulated Classics
            </h2>
            <div className="flex items-center gap-4 overflow-x-auto mb-no-scrollbar py-4 px-5 -mx-5">
              {emulatedGames.map((card) => (
                <PosterCard
                  key={card.game.id}
                  card={card}
                  rowId="emulated"
                  onFocusCard={setFocusedCard}
                  onOpen={(id) => void openGameDetails(id)}
                />
              ))}
            </div>
          </section>
        )}

        {/* COLLECTIONS SHELF */}
        {bootstrap && bootstrap.collections.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-xs font-extrabold uppercase tracking-[0.18em] text-[#9aa3ae]">
              Collections
            </h2>
            <div className="flex items-center gap-4 overflow-x-auto mb-no-scrollbar py-4 px-5 -mx-5">
              {bootstrap.collections.map((col) => {
                const items = collectionGamesMap[col.id] ?? [];
                return (
                  <button
                    key={col.id}
                    type="button"
                    data-focusable="true"
                    data-focus-row="collections"
                    onClick={() => void openCollection(col.id)}
                    className="sbp-card shrink-0 w-[260px] h-[116px] bg-[#1a2029] border border-white/10 p-4 text-left flex flex-col justify-between cursor-pointer"
                  >
                    <div className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-[#66c0f4]">
                      {col.kind === "smart" ? "Smart Collection" : "Collection"}
                    </div>
                    <div>
                      <div className="text-base font-extrabold text-white truncate">{col.name}</div>
                      <div className="text-xs text-[#9aa3ae] mt-0.5">{items.length} games</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
