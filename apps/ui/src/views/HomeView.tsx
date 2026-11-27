/**
 * Home: the signature Big Picture expanding carousel (focused card grows to
 * a wide spotlight between poster capsules) with the
 * WHAT'S NEW / FRIENDS / RECOMMENDED rails below.
 */
import React from "react";
import type { GameCard_Serialize } from "../bindings";
import { useMaxBoxStore } from "../store/useMaxBoxStore";
import { GameArt, PillTabs, SectionHeading, cx, formatPlaytime, relativeTime } from "../components/kit";
import { Icon } from "../components/icons";
import { VideoSnap } from "../components/VideoSnap";
import { focusFirstIn } from "../input/focus";

export default function HomeView() {
  const recentCards = useMaxBoxStore((s) => s.recentCards);
  const homeTab = useMaxBoxStore((s) => s.homeTab);
  const setHomeTab = useMaxBoxStore((s) => s.setHomeTab);
  const navigate = useMaxBoxStore((s) => s.navigate);
  const [spotlight, setSpotlight] = React.useState(0);

  React.useEffect(() => {
    const raf = requestAnimationFrame(() => focusFirstIn());
    return () => cancelAnimationFrame(raf);
  }, []);

  React.useEffect(() => {
    setSpotlight(0);
  }, [recentCards.length]);

  const selected: GameCard_Serialize | null = recentCards[spotlight] ?? recentCards[0] ?? null;
  const openDetails = (gameId: string) => navigate("details", gameId);

  return (
    <div
      data-testid="home-hub-view"
      data-focus-scope="true"
      className="bp-vignette h-full overflow-y-auto bp-scroll pb-24"
    >
      {recentCards.length === 0 ? (
        <div className="flex h-[420px] flex-col items-center justify-center gap-3">
          <div className="text-[24px] font-bold text-bp-text">Your library is empty</div>
          <p className="text-[15px] text-bp-dim">
            Open the menu and head to the Library to add your first game.
          </p>
        </div>
      ) : (
        <>
          {/* Expanding spotlight carousel */}
          <section className="px-12 pt-6">
            <div className="flex h-[380px] items-stretch gap-3 overflow-hidden">
              {recentCards.slice(0, 7).map((card, index) => {
                const focused = index === spotlight;
                return (
                  <button
                    key={card.game.id}
                    type="button"
                    data-testid={focused ? `home-lead-card-${card.game.id}` : `game-card-${card.game.id}`}
                    onClick={() => openDetails(card.game.id)}
                    onFocus={() => setSpotlight(index)}
                    style={{ animationDelay: `${Math.min(index, 7) * 30}ms` }}
                    className={cx(
                      "bp-stagger bp-focusable bp-focus-grow relative block shrink-0 overflow-hidden rounded-lg bg-bp-raised transition-[width] duration-300 ease-out",
                      focused ? "w-[44vw]" : "w-[150px]",
                    )}
                  >
                    {focused ? (
                      <>
                        <div key={card.game.id} className="bp-hero-fade absolute inset-0">
                          <GameArt
                            src={card.artwork.hero ?? card.artwork.header}
                            alt={card.game.title}
                            title={card.game.title}
                          />
                        </div>
                        <VideoSnap src={card.artwork.video} active className="bp-hero-fade" />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-transparent" />
                        {card.artwork.logo ? (
                          <img
                            src={card.artwork.logo}
                            alt=""
                            className="bp-hero-fade absolute bottom-6 left-8 h-[110px] w-auto max-w-[420px] object-contain"
                          />
                        ) : null}
                      </>
                    ) : (
                      <>
                        <GameArt src={card.artwork.cover} alt={card.game.title} title={card.game.title} />
                        {card.game.favorite ? (
                          <span className="absolute right-1.5 top-1.5 text-bp-green">
                            <Icon name="heart-filled" size={16} />
                          </span>
                        ) : null}
                      </>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Caption below the focused card, in flow */}
            <div className="mt-4">
              <div data-testid="home-spotlight-title" className="text-[26px] font-bold bp-shadow-text text-white">
                {selected!.game.title}
              </div>
              <div className="mt-1 flex items-center gap-2 text-[14px] font-semibold text-bp-dim">
                <Icon name="play" size={14} className="text-bp-green" />
                PLAYTIME: {formatPlaytime(selected!.game.playtime_secs)}
              </div>
            </div>
          </section>

          {/* Content tabs */}
          <div className="sticky top-0 z-10 mt-8 bg-bp-canvas/85 px-12 py-4 backdrop-blur-md">
            <PillTabs
              testIdPrefix="home-tab"
              tabs={[
                { id: "whats-new", label: "What's New" },
                { id: "friends", label: "Friends" },
                { id: "recommended", label: "Recommended" },
              ]}
              active={homeTab}
              onChange={(id) => setHomeTab(id as "whats-new" | "friends" | "recommended")}
            />
          </div>

          <div className="px-12 pt-6">
            {homeTab === "whats-new" ? <WhatsNew cards={recentCards} onOpen={openDetails} /> : null}
            {homeTab === "friends" ? <FriendsPanel /> : null}
            {homeTab === "recommended" ? <Recommended cards={recentCards} onOpen={openDetails} onOpenLibrary={() => navigate("library")} /> : null}
          </div>
        </>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */

function WhatsNew({ cards, onOpen }: { cards: GameCard_Serialize[]; onOpen: (id: string) => void }) {
  const items = cards.slice(0, 8);
  return (
    <div className="grid grid-cols-2 gap-6 lg:grid-cols-4">
      {items.map((card, index) => (
        <button
          key={card.game.id}
          type="button"
          data-testid={`whats-new-card-${card.game.id}`}
          onClick={() => onOpen(card.game.id)}
          style={{ animationDelay: `${index * 35}ms` }}
          className="bp-stagger relative block rounded-lg text-left"
        >
          <div className="mb-2 text-[14px] text-bp-faint">
            {relativeTime(card.game.last_played_at ?? card.game.created_at)}
          </div>
          <div className="rounded-lg bg-bp-panel p-3">
            <div className="aspect-video w-full overflow-hidden rounded-md">
              <GameArt
                src={card.artwork.header ?? card.artwork.cover}
                alt={card.game.title}
                title={card.game.title}
              />
            </div>
            <div className="mt-3 line-clamp-2 text-[17px] font-semibold leading-snug text-bp-text">
              {card.game.title}
            </div>
            <div className="mt-2 flex items-center gap-2 text-[13px] text-bp-dim">
              <span className="inline-flex h-5 w-5 items-center justify-center rounded-sm bg-bp-card text-[10px] font-bold">
                {card.platform_name.slice(0, 2).toUpperCase()}
              </span>
              {card.platform_name}
            </div>
          </div>
        </button>
      ))}
    </div>
  );
}

function FriendsPanel() {
  return (
    <div>
      <SectionHeading>Friends</SectionHeading>
      <div className="mt-4 rounded-lg bg-bp-panel px-8 py-12 text-center">
        <div className="text-[18px] font-semibold text-bp-text">Friends & Chat is not part of MaxBox yet.</div>
        <p className="mt-2 text-[14px] text-bp-faint">
          Everything in MaxBox runs locally — multiplayer presence will arrive with a later release.
        </p>
      </div>
    </div>
  );
}

function Recommended({
  cards,
  onOpen,
  onOpenLibrary,
}: {
  cards: GameCard_Serialize[];
  onOpen: (id: string) => void;
  onOpenLibrary: () => void;
}) {
  // Group real "recently added" games into the last five days, oldest first,
  // with TODAY (the purple column) ordered last like the reference.
  const dayLabels = ["4 DAYS AGO", "3 DAYS AGO", "2 DAYS AGO", "YESTERDAY", "TODAY"];
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const dayStarts = Array.from({ length: 5 }, (_, i) => startOfToday.getTime() - (4 - i) * 86_400_000);

  const columns: GameCard_Serialize[][] = dayStarts.map((start, i) => {
    const end = i === 4 ? Date.now() + 86_400_000 : dayStarts[i + 1];
    return cards.filter((card) => {
      const stamp = (card.game.created_at ?? 0) * 1000;
      return stamp >= start && stamp < end;
    });
  });
  // Games older than the window spill into the leftmost column.
  const grouped = columns.reduce((acc, col) => acc + col.length, 0);
  if (grouped < cards.length) {
    columns[0] = columns[0].concat(cards.slice(grouped));
  }

  return (
    <div>
      <SectionHeading>Your Personal Calendar</SectionHeading>
      <p className="mt-1 text-[16px] text-bp-dim">Recently added games from your library</p>

      <div className="mt-6 grid grid-cols-5 gap-4">
        {columns.map((column, i) => {
          const isToday = i === 4;
          return (
            <div
              key={dayLabels[i]}
              style={{ animationDelay: `${i * 40}ms` }}
              className={cx(
                "bp-stagger min-h-[320px] rounded-lg p-3",
                isToday
                  ? "bg-gradient-to-b from-bp-gold/15 via-[#3a1f4d]/60 to-[#5c2545]/70"
                  : "bg-gradient-to-b from-[#2d5a8a]/80 to-[#16283f]/80",
              )}
            >
              <div className="text-center">
                <span
                  className={cx(
                    "text-[14px] font-bold bp-caps",
                    isToday ? "border-b-2 border-bp-text pb-1 text-white" : "text-bp-dim",
                  )}
                >
                  {isToday ? "TODAY" : dayLabels[i]}
                </span>
              </div>
              <div className="mt-3 flex flex-col gap-3">
                {column.slice(0, 3).map((card) => (
                  <button
                    key={card.game.id}
                    type="button"
                    onClick={() => onOpen(card.game.id)}
                    className="bp-focusable bp-focus-grow relative block overflow-hidden rounded-md"
                  >
                    <div className="aspect-video w-full">
                      <GameArt
                        src={card.artwork.header ?? card.artwork.cover}
                        alt={card.game.title}
                        title={card.game.title}
                      />
                    </div>
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 truncate bg-gradient-to-t from-black/80 to-transparent px-2 pb-1 pt-4 text-left text-[12px] font-semibold text-white">
                      {card.game.title}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      <button
        type="button"
        data-testid="home-open-library-banner"
        onClick={onOpenLibrary}
        className="bp-focusable bp-focus-grow relative mt-8 block w-full overflow-hidden rounded-lg bg-gradient-to-r from-[#5c3b7a] via-[#3a5a8c] to-[#3a6a8c] px-10 py-14 text-left"
      >
        {cards[0]?.artwork.header ? (
          <div className="pointer-events-none absolute inset-y-0 right-0 w-1/2 opacity-25">
            <GameArt src={cards[0].artwork.header} alt="" title={cards[0].game.title} />
          </div>
        ) : null}
        <div className="relative">
          <div className="text-[24px] font-bold text-white">Explore Your Library</div>
          <div className="mt-1 text-[15px] text-white/80">
            Open your queue of installed, new, and recommended titles
          </div>
        </div>
      </button>
    </div>
  );
}
