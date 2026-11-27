/**
 * Shared "Big Picture"-style UI primitives: focusable buttons, capsule
 * cards, pill tabs, status/button bars, modal shell and toast.
 */
import React from "react";
import { resolveMediaUrl } from "../ipc/client";
import type { GameCard_Serialize } from "../bindings";
import { Icon, GlyphChip, type IconName } from "./icons";
import { VideoSnap } from "./VideoSnap";

export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}

/* ------------------------------------------------------------------ */
/* Buttons                                                             */
/* ------------------------------------------------------------------ */

type ButtonTone = "dark" | "light" | "blue" | "danger" | "ghost";

const TONE_CLASSES: Record<ButtonTone, string> = {
  dark: "bg-[#333c48] text-bp-text hover:bg-bp-hover",
  light: "bg-bp-focus text-[#10161c] hover:bg-white",
  blue: "bg-bp-blue text-white hover:brightness-110",
  danger: "bg-bp-red text-white hover:brightness-110",
  ghost: "bg-transparent text-bp-dim hover:text-bp-text",
};

export function BpButton({
  children,
  onClick,
  tone = "dark",
  className,
  testId,
  icon,
  disabled,
}: {
  children: React.ReactNode;
  onClick?: () => void;
  tone?: ButtonTone;
  className?: string;
  testId?: string;
  icon?: IconName;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      data-testid={testId}
      disabled={disabled}
      onClick={onClick}
      className={cx(
        "bp-focusable bp-focus-square relative inline-flex items-center justify-center gap-2 rounded-md px-6 py-3 text-[15px] font-semibold",
        TONE_CLASSES[tone],
        disabled && "cursor-not-allowed opacity-40",
        className,
      )}
    >
      {icon ? <Icon name={icon} size={18} /> : null}
      {children}
    </button>
  );
}

/** Icon-only round focusable used in bars & toolbars; inverts to white on focus. */
export function IconButton({
  icon,
  onClick,
  testId,
  label,
  size = 22,
  className,
}: {
  icon: IconName;
  onClick?: () => void;
  testId?: string;
  label: string;
  size?: number;
  className?: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      data-testid={testId}
      onClick={onClick}
      className={cx(
        "bp-focusable bp-focus-plain relative rounded-md bg-[#333c48] p-2 text-bp-text hover:bg-bp-hover focus:bg-bp-focus focus:text-[#10161c]",
        className,
      )}
    >
      <Icon name={icon} size={size} />
    </button>
  );
}

/* ------------------------------------------------------------------ */
/* Artwork                                                             */
/* ------------------------------------------------------------------ */

/** Gradient fallback shown while artwork is missing or still loading. */
export function ArtFallback({ title, className }: { title: string; className?: string }) {
  const initials = title.slice(0, 2).toUpperCase();
  return (
    <div className={cx("flex h-full w-full items-center justify-center bg-gradient-to-br from-bp-panel to-bp-raised", className)}>
      <span className="text-2xl font-bold tracking-wide text-bp-faint">{initials}</span>
    </div>
  );
}

/** <img> with graceful gradient fallback for null / broken artwork. */
export function GameArt({
  src,
  alt,
  title,
  className,
  testId,
}: {
  src: string | null | undefined;
  alt: string;
  title: string;
  className?: string;
  testId?: string;
}) {
  const [failed, setFailed] = React.useState(false);
  const url = resolveMediaUrl(src ?? null);
  if (!url || failed) {
    return <ArtFallback title={title} className={className} />;
  }
  return (
    <img
      src={url}
      alt={alt}
      data-testid={testId}
      draggable={false}
      onError={() => setFailed(true)}
      className={cx("h-full w-full object-cover", className)}
    />
  );
}

/* ------------------------------------------------------------------ */
/* Cards                                                               */
/* ------------------------------------------------------------------ */

/** Vertical 2:3 poster capsule used in shelves & library grids. */
export function GameCapsule({
  card,
  onClick,
  widthClass = "w-full",
  className,
}: {
  card: GameCard_Serialize;
  onClick?: () => void;
  widthClass?: string;
  className?: string;
}) {
  const game = card.game;
  const [focused, setFocused] = React.useState(false);
  return (
    <button
      type="button"
      data-testid={`game-card-${game.id}`}
      onClick={onClick}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      className={cx(
        "bp-focusable bp-focus-grow group relative block overflow-hidden rounded-lg bg-bp-raised",
        widthClass,
        className,
      )}
    >
      <div className="relative aspect-[2/3] w-full overflow-hidden rounded-lg">
        <GameArt src={card.artwork.cover} alt={game.title} title={game.title} />
        {focused ? <VideoSnap src={card.artwork.video} active /> : null}
      </div>
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-black/70 to-transparent" />
      <div className="pointer-events-none absolute bottom-1.5 left-2 right-2 truncate text-left text-[13px] font-medium text-white/90">
        {game.title}
      </div>
      {game.favorite ? (
        <div className="pointer-events-none absolute right-1.5 top-1.5 text-bp-green">
          <Icon name="heart-filled" size={16} />
        </div>
      ) : null}
    </button>
  );
}

/* ------------------------------------------------------------------ */
/* Tabs                                                                */
/* ------------------------------------------------------------------ */

export interface TabDef {
  id: string;
  label: string;
  badge?: number;
}

/** Centered uppercase pill tab row; the focused tab is a white pill. */
export function PillTabs({
  tabs,
  active,
  onChange,
  testIdPrefix,
  shoulderHint,
  tone = "light",
  className,
}: {
  tabs: TabDef[];
  active: string;
  onChange: (id: string) => void;
  testIdPrefix: string;
  shoulderHint?: boolean;
  /** light = white active pill (home); dim = gray active pill (details). */
  tone?: "light" | "dim";
  className?: string;
}) {
  const activePill = tone === "dim" ? "bg-[#3e454d] text-white" : "bg-bp-focus text-[#10161c]";
  return (
    <div className={cx("relative flex items-center justify-center gap-2", className)}>
      {shoulderHint ? (
        <span className="absolute left-0 inline-flex h-8 min-w-[44px] items-center justify-center rounded-full bg-bp-focus px-3.5 text-[13px] font-bold text-[#10161c]">
          LB
        </span>
      ) : null}
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          data-testid={`${testIdPrefix}-${tab.id}`}
          onClick={() => onChange(tab.id)}
          className={cx(
            "bp-focusable bp-focus-round relative flex items-center gap-2 rounded-full px-5 py-2.5 text-[14px] font-bold bp-caps",
            tab.id === active ? activePill : "text-bp-dim hover:text-bp-text",
          )}
        >
          {tab.label}
          {typeof tab.badge === "number" && tab.badge > 0 ? (
            <span
              className={cx(
                "inline-flex items-center gap-1 rounded-full bg-bp-green px-2 py-0.5 text-[12px] font-bold text-white",
              )}
            >
              <Icon name="users" size={13} />
              {tab.badge}
            </span>
          ) : null}
        </button>
      ))}
      {shoulderHint ? (
        <span className="absolute right-0 inline-flex h-8 min-w-[44px] items-center justify-center rounded-full bg-bp-focus px-3.5 text-[13px] font-bold text-[#10161c]">
          RB
        </span>
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Headings & rows                                                     */
/* ------------------------------------------------------------------ */

export function SectionHeading({ children, className }: { children: React.ReactNode; className?: string }) {
  return <h2 className={cx("text-[22px] font-semibold text-bp-text", className)}>{children}</h2>;
}

/** Settings/properties row: label + description left, control right. */
export function SettingsRow({
  title,
  description,
  children,
  className,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cx("mb-3 flex min-h-[72px] items-center justify-between gap-6 rounded-md bg-bp-panel px-6 py-4", className)}>
      <div className="min-w-0">
        <div className="text-[16px] font-semibold text-bp-text">{title}</div>
        {description ? <div className="mt-0.5 text-[13px] leading-snug text-bp-faint">{description}</div> : null}
      </div>
      <div className="flex shrink-0 items-center gap-3">{children}</div>
    </div>
  );
}

/** Dark select-like control (non-editing display or real select). */
export function BpSelect({
  value,
  options,
  onChange,
  testId,
  className,
  disabled,
}: {
  value: string;
  options: Array<{ value: string; label: string }>;
  onChange: (value: string) => void;
  testId?: string;
  className?: string;
  disabled?: boolean;
}) {
  return (
    <div className={cx("relative", className)}>
      <select
        data-testid={testId}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        className="bp-focusable bp-focus-square w-full appearance-none rounded-md bg-[#2c3540] py-3 pl-4 pr-10 text-[15px] font-semibold text-bp-text disabled:opacity-40"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-bp-dim">
        <Icon name="chevron-down" size={16} />
      </span>
    </div>
  );
}

/** Big Picture toggle switch. */
export function BpToggle({
  checked,
  onChange,
  testId,
  disabled,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  testId?: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      data-testid={testId}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cx(
        "bp-focusable bp-focus-round relative h-7 w-12 shrink-0 rounded-full transition-colors",
        checked ? "bg-bp-blue" : "bg-[#3a4550]",
        disabled && "opacity-40",
      )}
    >
      <span
        className={cx(
          "absolute top-1 h-5 w-5 rounded-full bg-white transition-all",
          checked ? "left-6" : "left-1",
        )}
      />
    </button>
  );
}

/* ------------------------------------------------------------------ */
/* Modal shell & toast                                                 */
/* ------------------------------------------------------------------ */

export function Modal({
  children,
  onClose,
  widthClass = "w-[560px]",
  testId,
  align = "center",
}: {
  children: React.ReactNode;
  onClose?: () => void;
  widthClass?: string;
  testId?: string;
  align?: "center" | "menu";
}) {
  const ref = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    const raf = requestAnimationFrame(() => {
      const scope = ref.current;
      if (!scope) return;
      const first = scope.querySelector<HTMLElement>(".bp-focusable");
      first?.focus();
    });
    return () => cancelAnimationFrame(raf);
  }, []);
  return (
    <div className="bp-fadein fixed inset-0 z-40 flex items-center justify-center bg-black/70 backdrop-blur-[6px]">
      <div
        ref={ref}
        data-testid={testId}
        data-focus-scope="true"
        className={cx(
          "bp-pop relative max-h-[86vh] overflow-y-auto bp-scroll rounded-xl bg-bp-raised p-6 shadow-2xl shadow-black/60",
          align === "menu" ? "flex items-center justify-center p-0" : widthClass,
        )}
      >
        {children}
        {onClose ? (
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="bp-focusable bp-focus-square absolute right-3 top-3 rounded-md p-2 text-bp-dim hover:text-bp-text"
          >
            <Icon name="close" size={18} />
          </button>
        ) : null}
      </div>
    </div>
  );
}

export function Toast({ message, tone }: { message: string; tone: "info" | "success" | "error" }) {
  return (
    <div
      data-testid="toast-message"
      className={cx(
        "bp-pop fixed bottom-20 left-1/2 z-50 -translate-x-1/2 rounded-lg px-6 py-3 text-[15px] font-semibold shadow-xl shadow-black/50",
        tone === "success" ? "bg-bp-green text-[#0c1216]" : tone === "error" ? "bg-bp-red text-white" : "bg-bp-panel text-bp-text",
      )}
    >
      {message}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Bars                                                                */
/* ------------------------------------------------------------------ */

/** Top status bar: window-drag strip + right cluster of quick icons. */
export function TopStatusBar({
  onOpenSearch,
  onOpenQuickAccess,
  onOpenProfile,
  userName,
  clock,
  className,
}: {
  onOpenSearch: () => void;
  onOpenQuickAccess: () => void;
  onOpenProfile: () => void;
  userName: string;
  clock: string;
  className?: string;
}) {
  const [now, setNow] = React.useState(clock);
  React.useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(
        new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false }),
      );
    }, 15_000);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <div
      className={cx(
        "flex h-14 items-center justify-end gap-1 bg-gradient-to-b from-black/85 to-black/60 px-4 text-bp-text",
        className,
      )}
    >
      <IconButton icon="search" label="Search" testId="open-search-btn" onClick={onOpenSearch} />
      <IconButton icon="bell" label="Notifications & Power" testId="open-notifications-btn" onClick={onOpenQuickAccess} />
      <span className="p-2 text-bp-text">
        <Icon name="wifi" size={20} />
      </span>
      <span className="p-2 text-bp-green">
        <Icon name="battery" size={22} />
      </span>
      <span className="px-2 text-[15px] font-semibold">{now}</span>
      <button
        type="button"
        data-testid="profile-avatar-btn"
        onClick={onOpenProfile}
        className="bp-focusable bp-focus-square relative ml-1 flex h-10 items-center gap-2 rounded-md px-1"
      >
        <span className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-md border-2 border-bp-blue bg-bp-panel text-[15px] font-bold">
          {userName.slice(0, 1).toUpperCase()}
        </span>
      </button>
    </div>
  );
}

/** Bottom console button bar: MENU on the left, action glyphs on the right. */
export function BottomBar({
  onMenu,
  actions,
}: {
  onMenu: () => void;
  actions?: React.ReactNode;
}) {
  return (
    <div className="pointer-events-auto absolute inset-x-0 bottom-0 z-30 flex h-14 items-center justify-between bg-black/80 px-4 backdrop-blur-sm">
      <button
        type="button"
        data-testid="open-left-menu-btn"
        onClick={onMenu}
        className="bp-focusable bp-focus-square relative flex items-center gap-3 rounded-md px-3 py-1.5 text-[14px] font-bold text-bp-text"
      >
        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-bp-text text-[13px] font-black text-black">☰</span>
        MENU
      </button>
      <div className="flex items-center gap-6 text-[14px] font-bold text-bp-text">
        {actions}
        {actions ? null : (
          <>
            <span className="flex items-center gap-2">
              <GlyphChip letter="A" tone="green" />
              SELECT
            </span>
            <span className="flex items-center gap-2">
              <GlyphChip letter="B" tone="red" />
              BACK
            </span>
          </>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

export function formatPlaytime(secs: number | null | undefined): string {
  if (!secs) return "0 HRS";
  const hours = secs / 3600;
  if (hours >= 10) return `${hours.toFixed(1).replace(/\.0$/, "")} HRS`;
  const mins = Math.round(secs / 60);
  if (mins < 120) return `${mins} MIN`;
  return `${hours.toFixed(1).replace(/\.0$/, "")} HRS`;
}

export function relativeTime(epochSecs: number | null | undefined): string {
  if (!epochSecs) return "Never";
  const deltaMs = Date.now() - epochSecs * 1000;
  const mins = Math.round(deltaMs / 60_000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins} minute${mins === 1 ? "" : "s"} ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  const days = Math.round(hours / 24);
  if (days === 1) return "Yesterday";
  if (days < 7) return `${days} days ago`;
  const weeks = Math.round(days / 7);
  if (weeks < 5) return `${weeks} week${weeks === 1 ? "" : "s"} ago`;
  const months = Math.round(days / 30);
  if (months < 12) return `${months} month${months === 1 ? "" : "s"} ago`;
  return `${Math.round(days / 365)} year${days >= 730 ? "s" : ""} ago`;
}
