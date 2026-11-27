/**
 * Attract Mode: the idle full-screen showcase (Steam Big Picture idle
 * showcase feel) — full-bleed hero art with a slow Ken Burns drift, the
 * game logo (or title) plus a minimal caption, and no chrome.
 */
import React from "react";
import { useMaxBoxStore } from "../store/useMaxBoxStore";
import { GameArt, formatPlaytime } from "../components/kit";
import { resolveMediaUrl } from "../ipc/client";

export default function AttractModeView() {
  const recentCards = useMaxBoxStore((s) => s.recentCards);
  const pool = recentCards.filter((c) => c.artwork.hero ?? c.artwork.header);
  const [index, setIndex] = React.useState(0);
  const [logoFailed, setLogoFailed] = React.useState(false);

  const card = pool[Math.min(index, pool.length - 1)] ?? null;

  // Rotate the showcase every 10 seconds (single-card pools never rotate).
  React.useEffect(() => {
    if (pool.length <= 1) return;
    const timer = window.setInterval(() => {
      setIndex((i) => (i + 1) % pool.length);
    }, 10_000);
    return () => window.clearInterval(timer);
  }, [pool.length]);

  // Keep the cursor inside the pool if it shrinks between rotations.
  React.useEffect(() => {
    if (index >= pool.length) setIndex(0);
  }, [index, pool.length]);

  // Logo load failures fall back to the title on the next slide too.
  React.useEffect(() => {
    setLogoFailed(false);
  }, [card?.game.id]);

  if (!card) {
    // Honest empty state: nothing to showcase yet.
    return (
      <section data-testid="attract-mode-view" className="bp-fadein fixed inset-0 z-50 overflow-hidden bg-black">
        <div className="flex h-full flex-col items-center justify-center gap-3">
          <div className="text-[20px] font-bold text-bp-text">No games to showcase yet.</div>
          <div className="text-[14px] text-bp-dim">Add games or hero artwork to your library to see them here.</div>
          <div className="bp-attract-hint text-[13px] font-bold bp-caps text-bp-dim/80">
            PRESS ANY BUTTON OR MOVE THE MOUSE TO CONTINUE
          </div>
        </div>
      </section>
    );
  }

  const heroSrc = card.artwork.hero ?? card.artwork.header;
  const logoUrl = resolveMediaUrl(card.artwork.logo);
  const showLogo = logoUrl !== null && !logoFailed;

  return (
    <section data-testid="attract-mode-view" className="bp-fadein fixed inset-0 z-50 overflow-hidden bg-black">
      {/* Full-bleed hero: keyed per slide so both the crossfade and the
          Ken Burns drift restart cleanly on every rotation. */}
      <div key={card.game.id} className="bp-hero-fade absolute inset-0">
        <div className="bp-kenburns h-full w-full">
          <GameArt src={heroSrc} alt={card.game.title} title={card.game.title} />
        </div>
      </div>

      {/* Bottom scrim above the art, below the text block. */}
      <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/80 to-transparent" />

      <div key={`text-${card.game.id}`} className="bp-hero-fade absolute bottom-10 left-12">
        {showLogo ? (
          <img
            src={logoUrl}
            alt={card.game.title}
            draggable={false}
            onError={() => setLogoFailed(true)}
            className="bp-hero-fade mb-4 h-[100px] w-auto max-w-[420px] object-contain"
          />
        ) : (
          <h1 className="mb-4 text-[44px] font-black bp-shadow-text text-white">{card.game.title}</h1>
        )}
        <div className="text-[14px] font-bold bp-caps text-bp-dim">
          {card.platform_name.toUpperCase()} · {formatPlaytime(card.game.playtime_secs).toUpperCase()}
        </div>
      </div>

      <div className="bp-attract-hint absolute bottom-6 left-1/2 -translate-x-1/2 text-[13px] font-bold bp-caps text-bp-dim/80">
        PRESS ANY BUTTON OR MOVE THE MOUSE TO CONTINUE
      </div>
    </section>
  );
}
