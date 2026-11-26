import type { ThemeManifest } from "../bindings";

/** Applies validated declarative `--mb-*` design tokens and layout variables to `:root`. */
export function applyThemeManifest(theme: ThemeManifest): void {
  const root = document.documentElement;
  for (const [key, value] of Object.entries(theme.tokens)) {
    if (!key.startsWith("--mb-")) continue;
    const lower = value.toLowerCase();
    if (
      lower.includes("url(") ||
      lower.includes("expression(") ||
      lower.includes("@import") ||
      lower.includes("<script") ||
      value.includes(";")
    ) {
      continue;
    }
    root.style.setProperty(key, value);
  }
  root.style.setProperty("--mb-card-radius", `${theme.layout.card_radius_px}px`);
  root.style.setProperty("--mb-blur", `${theme.layout.blur_strength_px}px`);
  root.dataset.themeId = theme.id;
  root.dataset.wheelCurve = theme.layout.wheel_curve;
}
