/**
 * Minimal original line-icon set (24×24 viewBox, stroke-based) for the
 * 10-foot UI. No third-party icon fonts; glyphs approximate console-style
 * chrome without embedding any external assets.
 */
import type { JSX } from "react";

export type IconName =
  | "search"
  | "bell"
  | "wifi"
  | "battery"
  | "home"
  | "library"
  | "store"
  | "users"
  | "image"
  | "download"
  | "settings"
  | "power"
  | "keyboard"
  | "sliders"
  | "accessibility"
  | "cloud"
  | "monitor"
  | "gamepad"
  | "play"
  | "plus"
  | "chevron-down"
  | "chevron-right"
  | "chevron-left"
  | "close"
  | "back"
  | "heart"
  | "heart-filled"
  | "check"
  | "lock"
  | "refresh"
  | "folder"
  | "info"
  | "film"
  | "wifi-off"
  | "volume"
  | "trash"
  | "shield";

const paths: Record<IconName, JSX.Element> = {
  search: (
    <>
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="M15.5 15.5 21 21" />
    </>
  ),
  bell: (
    <>
      <path d="M6 10a6 6 0 1 1 12 0c0 4 1.4 5.6 2 6.4H4c.6-.8 2-2.4 2-6.4Z" />
      <path d="M9.6 20a2.6 2.6 0 0 0 4.8 0" />
    </>
  ),
  wifi: (
    <>
      <path d="M3 9.5a13.4 13.4 0 0 1 18 0" />
      <path d="M6.4 13a8.6 8.6 0 0 1 11.2 0" />
      <path d="M9.7 16.4a4.2 4.2 0 0 1 4.6 0" />
      <circle cx="12" cy="19.4" r="1" fill="currentColor" stroke="none" />
    </>
  ),
  "wifi-off": (
    <>
      <path d="M3 9.5a13.4 13.4 0 0 1 18 0" />
      <path d="M6.4 13a8.6 8.6 0 0 1 11.2 0" />
      <path d="m4 4 16 16" />
    </>
  ),
  battery: (
    <>
      <rect x="2.5" y="8" width="16" height="8" rx="2" />
      <path d="M21.5 10.5v3" />
      <rect x="4.5" y="10" width="9" height="4" rx="1" fill="currentColor" stroke="none" />
    </>
  ),
  home: (
    <>
      <path d="m4 11 8-7 8 7" />
      <path d="M6 10v9h12v-9" />
    </>
  ),
  library: (
    <>
      <rect x="4" y="4" width="6.5" height="6.5" rx="1.4" />
      <rect x="13.5" y="4" width="6.5" height="6.5" rx="1.4" />
      <rect x="4" y="13.5" width="6.5" height="6.5" rx="1.4" />
      <rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.4" />
    </>
  ),
  store: (
    <>
      <path d="M5 8.5 6.5 4h11L19 8.5" />
      <path d="M4.5 8.5h15V19a1 1 0 0 1-1 1h-13a1 1 0 0 1-1-1Z" />
      <path d="M9.5 12.5h5" />
    </>
  ),
  users: (
    <>
      <circle cx="9" cy="8.5" r="3.2" />
      <path d="M3.5 19.5c.6-3.2 2.7-5 5.5-5s4.9 1.8 5.5 5" />
      <circle cx="16.8" cy="9.5" r="2.4" />
      <path d="M16.5 14.6c2.3.2 3.7 1.7 4.2 4.2" />
    </>
  ),
  image: (
    <>
      <rect x="3.5" y="5" width="17" height="14" rx="2" />
      <circle cx="9" cy="10" r="1.6" />
      <path d="m4.5 17.5 4.8-4.4 3.2 2.9 3-2.7 4 3.6" />
    </>
  ),
  download: (
    <>
      <path d="M12 4v10" />
      <path d="m7.5 10.5 4.5 4.5 4.5-4.5" />
      <path d="M4.5 19.5h15" />
    </>
  ),
  settings: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 3.5v2.2M12 18.3v2.2M20.5 12h-2.2M5.7 12H3.5M18 6l-1.6 1.6M7.6 16.4 6 18M18 18l-1.6-1.6M7.6 7.6 6 6" />
    </>
  ),
  power: (
    <>
      <path d="M12 3.5V11" />
      <path d="M7 5.8a7 7 0 1 0 10 0" />
    </>
  ),
  keyboard: (
    <>
      <rect x="3" y="6.5" width="18" height="11" rx="2" />
      <path d="M6.5 10h1M10 10h1M13.5 10h1M17 10h1M6.5 13.5h1M10 13.5h4.5M17 13.5h1" />
    </>
  ),
  sliders: (
    <>
      <path d="M5 7h9M17.5 7H19M5 12h3M11.5 12H19M5 17h11M19 17h-1" />
      <circle cx="15.5" cy="7" r="1.7" />
      <circle cx="9.8" cy="12" r="1.7" />
      <circle cx="17.2" cy="17" r="1.7" />
    </>
  ),
  accessibility: (
    <>
      <circle cx="12" cy="5.2" r="1.8" />
      <path d="M4.5 9.2c2.4.8 4.9 1.2 7.5 1.2s5.1-.4 7.5-1.2" />
      <path d="M12 10.4v4.2" />
      <path d="m12 14.6-2.8 5.2M12 14.6l2.8 5.2" />
    </>
  ),
  cloud: (
    <>
      <path d="M7 17.5a4.3 4.3 0 0 1-.5-8.6 5.4 5.4 0 0 1 10.5 1.2 3.7 3.7 0 0 1-.6 7.4Z" />
      <path d="M12 11v5.5M9.8 13.7 12 11.5l2.2 2.2" />
    </>
  ),
  monitor: (
    <>
      <rect x="3.5" y="5" width="17" height="11.5" rx="1.8" />
      <path d="M9.5 20h5M12 16.5V20" />
    </>
  ),
  gamepad: (
    <>
      <path d="M7.2 7h9.6a4.8 4.8 0 0 1 4.7 5.7l-.7 3.4a2.4 2.4 0 0 1-4.3.9L14.6 15H9.4l-1.9 2a2.4 2.4 0 0 1-4.3-.9l-.7-3.4A4.8 4.8 0 0 1 7.2 7Z" />
      <path d="M8.2 10v2.6M6.9 11.3h2.6" />
      <circle cx="15.4" cy="10.4" r="0.9" fill="currentColor" stroke="none" />
      <circle cx="17.6" cy="12.4" r="0.9" fill="currentColor" stroke="none" />
    </>
  ),
  play: (
    <>
      <path d="M8 5.8v12.4L18.5 12Z" fill="currentColor" stroke="none" />
    </>
  ),
  plus: (
    <>
      <path d="M12 5v14M5 12h14" />
    </>
  ),
  "chevron-down": (
    <>
      <path d="m6.5 9.5 5.5 5.5 5.5-5.5" />
    </>
  ),
  "chevron-right": (
    <>
      <path d="m9.5 6.5 5.5 5.5-5.5 5.5" />
    </>
  ),
  "chevron-left": (
    <>
      <path d="m14.5 6.5-5.5 5.5 5.5 5.5" />
    </>
  ),
  close: (
    <>
      <path d="m6 6 12 12M18 6 6 18" />
    </>
  ),
  back: (
    <>
      <path d="M19 12H5" />
      <path d="m11 6-6 6 6 6" />
    </>
  ),
  heart: (
    <>
      <path d="M12 19.5c-5.2-3.4-8-6.4-8-9.6A4.4 4.4 0 0 1 8.4 5.5c1.5 0 2.8.8 3.6 2 .8-1.2 2.1-2 3.6-2A4.4 4.4 0 0 1 20 9.9c0 3.2-2.8 6.2-8 9.6Z" />
    </>
  ),
  "heart-filled": (
    <>
      <path
        d="M12 19.5c-5.2-3.4-8-6.4-8-9.6A4.4 4.4 0 0 1 8.4 5.5c1.5 0 2.8.8 3.6 2 .8-1.2 2.1-2 3.6-2A4.4 4.4 0 0 1 20 9.9c0 3.2-2.8 6.2-8 9.6Z"
        fill="currentColor"
        stroke="none"
      />
    </>
  ),
  check: (
    <>
      <path d="m5 12.5 4.5 4.5L19 7.5" />
    </>
  ),
  lock: (
    <>
      <rect x="5.5" y="10.5" width="13" height="9" rx="1.8" />
      <path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" />
    </>
  ),
  refresh: (
    <>
      <path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3" />
      <path d="M19.8 3.8v3.4h-3.4" />
    </>
  ),
  folder: (
    <>
      <path d="M3.5 6.5a1.5 1.5 0 0 1 1.5-1.5h4.4l2 2.4H19a1.5 1.5 0 0 1 1.5 1.5v9.1a1.5 1.5 0 0 1-1.5 1.5H5a1.5 1.5 0 0 1-1.5-1.5Z" />
    </>
  ),
  info: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 10.5V17" />
      <circle cx="12" cy="7.6" r="1" fill="currentColor" stroke="none" />
    </>
  ),
  film: (
    <>
      <rect x="3.5" y="5" width="17" height="14" rx="2" />
      <path d="M8 5v14M16 5v14M3.5 9.5h4.5M3.5 14.5h4.5M16 9.5h4.5M16 14.5h4.5" />
    </>
  ),
  volume: (
    <>
      <path d="M4 9.5h3L12 5.5v13l-5-4H4Z" />
      <path d="M15 9a4.5 4.5 0 0 1 0 6" />
      <path d="M17.6 6.6a8 8 0 0 1 0 10.8" />
    </>
  ),
  trash: (
    <>
      <path d="M5 7h14M9.5 7V5h5v2M7 7l1 12h8l1-12" />
      <path d="M10.5 10.5v5M13.5 10.5v5" />
    </>
  ),
  shield: (
    <>
      <path d="M12 3.5 19 6v6c0 4.4-3 7.6-7 9-4-1.4-7-4.6-7-9V6Z" />
      <path d="m9 11.8 2.2 2.2L15.5 9.7" />
    </>
  ),
};

export function Icon({ name, size = 24, className = "" }: { name: IconName; size?: number; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {paths[name]}
    </svg>
  );
}

/** Round console-style action glyph: A (green), B (red), MENU, OPTIONS… */
export function GlyphChip({ letter, tone }: { letter: string; tone: "green" | "red" | "white" }) {
  const bg = tone === "green" ? "bg-bp-green text-white" : tone === "red" ? "bg-bp-red text-white" : "bg-bp-text text-[#0c1216]";
  return (
    <span className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-[13px] font-bold ${bg}`}>
      {letter}
    </span>
  );
}
