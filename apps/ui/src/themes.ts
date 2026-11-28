/**
 * Built-in theme token tables for the MaxBox Big Picture UI (ADR-0003 §5, ADR-0004).
 *
 * Purely declarative theming: every value below is a plain `#rrggbb` color or an
 * `rgba()` color — no `url()`, no `expression(`, no `@import`, no script-ish
 * content, no `;`/`{`/`}`. The runtime guardrail enforced by
 * `crates/maxbox-win/src/themes.rs::sanitize_theme_tokens` (which rejects those
 * sequences in user JSON packs) is therefore honored *by construction*: these
 * are compile-time constants, and none of the values contain a rejected
 * sequence, so no runtime sanitization pass is needed for the built-ins.
 *
 * The UI consumes Tailwind v4 utilities generated from exactly these 17
 * `--color-bp-*` tokens (see `index.css`):
 *
 *   canvas/canvas-2/raised/panel/card/hover  — the surface elevation ladder
 *   line                                     — hairline borders
 *   text/dim/faint                           — 3-step text contrast ramp
 *   green/green-deep                         — PLAY button + positive states
 *   blue/blue-deep                           — interactive accents (toggles, links, focus gradient)
 *   red                                      — destructive
 *   focus                                    — the near-white spatial focus ring
 *   gold                                     — calendar highlight
 */

export const BUILT_IN_THEME_IDS = ["steam-dark", "neon-arcade", "clean-glass"] as const;

export type BuiltInThemeId = (typeof BUILT_IN_THEME_IDS)[number];

/** Theme applied when the configured id is empty or unknown. */
const DEFAULT_THEME_ID: BuiltInThemeId = "steam-dark";

/**
 * Full `--color-bp-*` token set per built-in theme (all 17, keyed by full token
 * name). `steam-dark` is the identity theme: its values are exactly the
 * `@theme` defaults in `index.css`, so applying it reproduces the default look
 * byte-for-byte.
 */
/** The exact token names every theme must define (compile-error on a miss). */
const BP_TOKEN_NAMES = [
  "--color-bp-canvas",
  "--color-bp-canvas-2",
  "--color-bp-raised",
  "--color-bp-panel",
  "--color-bp-card",
  "--color-bp-hover",
  "--color-bp-line",
  "--color-bp-text",
  "--color-bp-dim",
  "--color-bp-faint",
  "--color-bp-green",
  "--color-bp-green-deep",
  "--color-bp-blue",
  "--color-bp-blue-deep",
  "--color-bp-red",
  "--color-bp-focus",
  "--color-bp-gold",
] as const;
export type BpTokenName = (typeof BP_TOKEN_NAMES)[number];

const THEME_TOKENS: Record<BuiltInThemeId, Record<BpTokenName, string>> = {
  // Crisp Steam Big Picture slate: navy canvas, white pill focus, green/red
  // action glyphs, electric blue interactive accents, amber calendar gold.
  "steam-dark": {
    "--color-bp-canvas": "#0e141b",
    "--color-bp-canvas-2": "#101820",
    "--color-bp-raised": "#141d27",
    "--color-bp-panel": "#182230",
    "--color-bp-card": "#212e3c",
    "--color-bp-hover": "#2b3a49",
    "--color-bp-line": "#2c3946",
    "--color-bp-text": "#e7edf2",
    "--color-bp-dim": "#8fa1b3",
    "--color-bp-faint": "#5b6b7b",
    "--color-bp-green": "#75d400",
    "--color-bp-green-deep": "#4f9900",
    "--color-bp-blue": "#1a9fff",
    "--color-bp-blue-deep": "#1663b6",
    "--color-bp-red": "#e05243",
    "--color-bp-focus": "#f2f6f8",
    "--color-bp-gold": "#e5b13d",
  },

  // Neon Arcade: obsidian cabinet with a violet cast, cyan borders/glow and a
  // rose-magenta PLAY/positive color (themes.rs: bg #090612, surfaces
  // #150e26/#21163a, cyan border rgba(34,211,238,0.28), rose accent #f43f5e).
  // Focus stays near-white with a faint violet tint; the text ramp
  // #fafafa/#b8a7dd/#7a6b9e keeps ~18/8.7/4.1:1 contrast on the obsidian canvas.
  "neon-arcade": {
    "--color-bp-canvas": "#090612",
    "--color-bp-canvas-2": "#0d0a1a",
    "--color-bp-raised": "#150e26",
    "--color-bp-panel": "#1b1230",
    "--color-bp-card": "#21163a",
    "--color-bp-hover": "#2b1d4a",
    "--color-bp-line": "rgba(34, 211, 238, 0.24)",
    "--color-bp-text": "#fafafa",
    "--color-bp-dim": "#b8a7dd",
    "--color-bp-faint": "#7a6b9e",
    "--color-bp-green": "#ff4d78",
    "--color-bp-green-deep": "#c22e55",
    "--color-bp-blue": "#22d3ee",
    "--color-bp-blue-deep": "#0891b2",
    "--color-bp-red": "#ff7a4d",
    "--color-bp-focus": "#f4f2fa",
    "--color-bp-gold": "#ffbe3d",
  },

  // Clean Glass: minimal frosted panels that let hero art & video snaps shine
  // (themes.rs: bg #0f1419, translucent surfaces rgba(22,28,36,0.72) /
  // rgba(36,46,58,0.82), white 0.14 border, emerald accent #34d399). Surface
  // tokens above the canvas are rgba() so backdrop art glimmers through;
  // text ramp #f8fafc/#9fb0bf/#64748b holds ~17.8/8.3/3.9:1 on the base canvas.
  "clean-glass": {
    "--color-bp-canvas": "#0f1419",
    "--color-bp-canvas-2": "#12181f",
    "--color-bp-raised": "rgba(22, 28, 36, 0.72)",
    "--color-bp-panel": "rgba(30, 38, 48, 0.78)",
    "--color-bp-card": "rgba(36, 46, 58, 0.82)",
    "--color-bp-hover": "rgba(48, 60, 74, 0.85)",
    "--color-bp-line": "rgba(255, 255, 255, 0.14)",
    "--color-bp-text": "#f8fafc",
    "--color-bp-dim": "#9fb0bf",
    "--color-bp-faint": "#64748b",
    "--color-bp-green": "#34d399",
    "--color-bp-green-deep": "#059669",
    "--color-bp-blue": "#38bdf8",
    "--color-bp-blue-deep": "#0369a1",
    "--color-bp-red": "#ea5c50",
    "--color-bp-focus": "#f3f7f9",
    "--color-bp-gold": "#e0b23f",
  },
};

/** The full token name list, derived once from the identity theme's keys. */
const BUILT_IN_TOKEN_NAMES: readonly BpTokenName[] = BP_TOKEN_NAMES;

/** Unknown/empty ids fall back to the default theme; known ids pass through. */
function isBuiltInThemeId(id: string): id is BuiltInThemeId {
  return (BUILT_IN_THEME_IDS as readonly string[]).includes(id);
}

export function resolveThemeId(themeId: string | null | undefined): BuiltInThemeId {
  if (themeId && isBuiltInThemeId(themeId)) {
    return themeId;
  }
  return DEFAULT_THEME_ID;
}

/**
 * Resolves the active theme (unknown/empty → steam-dark) and applies its
 * `--color-bp-*` tokens to `<html>`, plus a `data-theme` attribute. Safe to
 * call repeatedly (idempotent).
 */
export function applyThemeTokens(themeId: string | null | undefined): void {
  if (typeof document === "undefined") return;
  const resolved = resolveThemeId(themeId);
  const tokens = THEME_TOKENS[resolved];
  const root = document.documentElement;
  for (const token of BUILT_IN_TOKEN_NAMES) {
    root.style.setProperty(token, tokens[token]);
  }
  root.setAttribute("data-theme", resolved);
}
