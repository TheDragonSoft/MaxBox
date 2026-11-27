/**
 * 10-foot Steam Big Picture 2D spatial focus engine.
 *
 * Scopes directional D-pad / Left Stick / Arrow navigation strictly to the topmost
 * active focus scope (`modal` > `drawer` > `main`), moves DOM focus to the nearest
 * geometric neighbor, smoothly scrolls cards into view, and handles Confirm cleanly.
 */

export type Direction = "up" | "down" | "left" | "right";

const SCOPE_PRIORITY = ["modal", "drawer", "main"] as const;

function isElementVisible(el: HTMLElement): boolean {
  if (el.hasAttribute("disabled") || el.getAttribute("aria-disabled") === "true") {
    return false;
  }
  const rect = el.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

export function getActiveScopeRoot(): HTMLElement {
  for (const scopeName of SCOPE_PRIORITY) {
    const scopes = Array.from(
      document.querySelectorAll<HTMLElement>(`[data-focus-scope="${scopeName}"]`),
    );
    const visible = scopes.filter((s) => s.getBoundingClientRect().width > 0);
    if (visible.length > 0) {
      return visible[visible.length - 1];
    }
  }
  return document.body;
}

export function getScopeFocusables(root: HTMLElement = getActiveScopeRoot()): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>('[data-focusable="true"]')).filter(
    isElementVisible,
  );
}

export function focusElement(el: HTMLElement | null): void {
  if (!el) return;
  el.focus({ preventScroll: true });
  if (typeof el.scrollIntoView === "function") {
    try {
      el.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "nearest" });
    } catch {
      el.scrollIntoView();
    }
  }
}

/** Focuses the preferred default element inside the active scope if focus is missing or outside. */
export function ensureScopeFocus(forceDefault = false): HTMLElement | null {
  const root = getActiveScopeRoot();
  const active = document.activeElement as HTMLElement | null;
  if (
    !forceDefault &&
    active &&
    active !== document.body &&
    root.contains(active) &&
    active.dataset.focusable === "true" &&
    isElementVisible(active)
  ) {
    return active;
  }
  const preferred =
    root.querySelector<HTMLElement>('[data-focus-default="true"][data-focusable="true"]') ??
    getScopeFocusables(root)[0] ??
    null;
  if (preferred) {
    focusElement(preferred);
  }
  return preferred;
}

/** Moves focus in the requested 2D direction inside the active scope. */
export function moveSpatialFocus(dir: Direction): boolean {
  const root = getActiveScopeRoot();
  const candidates = getScopeFocusables(root);
  if (candidates.length === 0) return false;

  const active = document.activeElement as HTMLElement | null;
  if (!active || !root.contains(active) || active.dataset.focusable !== "true") {
    ensureScopeFocus(true);
    return true;
  }

  // Allow Left/Right to nudge range inputs smoothly (e.g. WASAPI volume slider)
  if (
    active.tagName === "INPUT" &&
    (active as HTMLInputElement).type === "range" &&
    (dir === "left" || dir === "right")
  ) {
    const input = active as HTMLInputElement;
    const min = Number(input.min || 0);
    const max = Number(input.max || 100);
    const step = Number(input.step || 5);
    const cur = Number(input.value || 0);
    const next = Math.max(min, Math.min(max, cur + (dir === "right" ? step : -step)));
    if (next !== cur) {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
      setter?.call(input, String(next));
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));
    }
    return true;
  }

  const from = active.getBoundingClientRect();
  const fromCx = from.left + from.width / 2;
  const fromCy = from.top + from.height / 2;
  const fromRow = active.dataset.focusRow ?? null;

  let best: HTMLElement | null = null;
  let bestScore = Number.POSITIVE_INFINITY;

  for (const el of candidates) {
    if (el === active) continue;
    const r = el.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    const dx = cx - fromCx;
    const dy = cy - fromCy;

    let primary = 0;
    let secondary = 0;
    let edgeGap = 0;

    if (dir === "right") {
      if (dx <= 6) continue;
      primary = dx;
      secondary = Math.abs(dy);
      edgeGap = Math.max(0, r.left - from.right);
    } else if (dir === "left") {
      if (dx >= -6) continue;
      primary = -dx;
      secondary = Math.abs(dy);
      edgeGap = Math.max(0, from.left - r.right);
    } else if (dir === "down") {
      if (dy <= 6) continue;
      primary = dy;
      secondary = Math.abs(dx);
      edgeGap = Math.max(0, r.top - from.bottom);
    } else {
      if (dy >= -6) continue;
      primary = -dy;
      secondary = Math.abs(dx);
      edgeGap = Math.max(0, from.top - r.bottom);
    }

    // Strongly prefer staying on the same shelf/row when pressing Left/Right
    const sameRow = fromRow && el.dataset.focusRow === fromRow;
    let penalty = 0;
    if ((dir === "left" || dir === "right") && fromRow && !sameRow) {
      penalty += 800;
    }
    if ((dir === "up" || dir === "down") && fromRow && sameRow) {
      // Never move horizontally inside the same single-row shelf when pressing Up/Down
      continue;
    }

    const score = primary + edgeGap * 0.35 + secondary * 2.4 + penalty;
    if (score < bestScore) {
      bestScore = score;
      best = el;
    }
  }

  if (best) {
    focusElement(best);
    return true;
  }
  return false;
}

/** Activates the currently focused element in the active scope. */
export function activateFocusedElement(): boolean {
  const root = getActiveScopeRoot();
  let active = document.activeElement as HTMLElement | null;
  if (!active || !root.contains(active) || active.dataset.focusable !== "true") {
    active = ensureScopeFocus(true);
  }
  if (!active) return false;
  active.click();
  return true;
}
