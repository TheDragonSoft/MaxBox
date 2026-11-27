import { useEffect, useMemo, useState } from "react";
import { resolveMediaUrl } from "../ipc/client";

/**
 * Renders game artwork (`cover`, `header`, `hero`, or `logo`) with an automatic
 * fallback URL cascade and a crisp Steam Big Picture typographic fallback if no
 * image loads (never shows a broken browser icon).
 */
export function ArtworkImg({
  sources,
  alt,
  title,
  subtitle,
  className = "w-full h-full object-cover",
  hideFallback = false,
}: {
  sources: Array<string | null | undefined>;
  alt: string;
  title?: string;
  subtitle?: string;
  className?: string;
  hideFallback?: boolean;
}) {
  const resolved = useMemo(() => {
    const out: string[] = [];
    for (const src of sources) {
      const url = resolveMediaUrl(src);
      if (url && !out.includes(url)) {
        out.push(url);
      }
    }
    return out;
  }, [sources]);

  const [idx, setIdx] = useState(0);
  const key = resolved.join("|");

  useEffect(() => {
    setIdx(0);
  }, [key]);

  const activeUrl = resolved[idx];

  if (activeUrl) {
    return (
      <img
        src={activeUrl}
        alt={alt}
        loading="lazy"
        decoding="async"
        draggable={false}
        onError={() => setIdx((cur) => cur + 1)}
        className={className}
      />
    );
  }

  if (hideFallback) {
    return null;
  }

  // Deterministic subtle Steam-slate gradient palette for games genuinely lacking artwork
  const hash = (title ?? alt).split("").reduce((acc, ch) => (acc * 31 + ch.charCodeAt(0)) % 360, 200);
  const hueA = 195 + (hash % 45);
  const hueB = 215 + ((hash + 20) % 35);

  return (
    <div
      className="w-full h-full flex flex-col justify-between p-4 select-none"
      style={{
        background: `linear-gradient(155deg, hsl(${hueA}, 32%, 22%) 0%, hsl(${hueB}, 28%, 12%) 100%)`,
      }}
    >
      <div className="text-[10px] uppercase tracking-[0.16em] font-bold text-white/45 truncate">
        {subtitle ?? "MegaBox"}
      </div>
      <div>
        <div className="text-base font-extrabold leading-tight text-white/95 line-clamp-3 drop-shadow">
          {title ?? alt}
        </div>
      </div>
    </div>
  );
}
