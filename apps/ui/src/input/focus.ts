/**
 * 10-foot spatial focus engine.
 *
 * Navigable elements are real DOM focusables carrying the `.bp-focusable`
 * class. Directions are resolved geometrically against the visible
 * focusables inside the active focus scope (topmost overlay first), with
 * smooth scroll-into-view so shelves and grids track the focused card.
 */
import React from "react";

const FOCUSABLE_SELECTOR = ".bp-focusable";

export type Direction = "up" | "down" | "left" | "right";

function visibleFocusables(scope?: Element | null): HTMLElement[] {
  const root: ParentNode = scope ?? document;
  const all = Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
  return all.filter((el) => {
    if (el.offsetParent === null && getComputedStyle(el).position !== "fixed") return false;
    const style = getComputedStyle(el);
    if (style.visibility === "hidden" || style.pointerEvents === "none") return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 2 && rect.height > 2;
  });
}

/** The topmost visible `[data-focus-scope]` wins; fallback is the document. */
function activeScope(): Element | null {
  const scopes = Array.from(document.querySelectorAll<HTMLElement>("[data-focus-scope]"));
  for (let i = scopes.length - 1; i >= 0; i -= 1) {
    const scope = scopes[i];
    if (scope.offsetParent !== null || getComputedStyle(scope).position === "fixed") return scope;
  }
  return null;
}

function currentFocused(): HTMLElement | null {
  const el = document.activeElement;
  if (el instanceof HTMLElement && el.classList.contains("bp-focusable")) return el;
  return null;
}

function centerRect(el: HTMLElement): { cx: number; cy: number; rect: DOMRect } {
  const rect = el.getBoundingClientRect();
  return { cx: rect.left + rect.width / 2, cy: rect.top + rect.height / 2, rect };
}

function pickCandidate(from: HTMLElement, candidates: HTMLElement[], dir: Direction): HTMLElement | null {
  const { cx, cy, rect } = centerRect(from);
  let best: { el: HTMLElement; score: number } | null = null;

  for (const candidate of candidates) {
    if (candidate === from) continue;
    const { cx: ox, cy: oy, rect: orect } = centerRect(candidate);
    const dx = ox - cx;
    const dy = oy - cy;

    const primary =
      dir === "left" ? -dx : dir === "right" ? dx : dir === "up" ? -dy : dy;
    if (primary <= 4) continue;

    // Require real directional separation; items beside each other vertically
    // shouldn't swap when moving horizontally and vice versa.
    const cross = dir === "left" || dir === "right" ? Math.abs(dy) : Math.abs(dx);
    const overlap =
      dir === "left" || dir === "right"
        ? Math.min(rect.bottom, orect.bottom) - Math.max(rect.top, orect.top)
        : Math.min(rect.right, orect.right) - Math.max(rect.left, orect.left);
    const aligned = overlap > Math.min(rect.width, orect.width) * 0.34;
    if (!aligned && cross > Math.max(rect.width, rect.height) * 0.85) continue;

    const score = primary + cross * 1.8 + (aligned ? 0 : 220);
    if (!best || score < best.score) best = { el: candidate, score };
  }
  return best?.el ?? null;
}

export function moveFocus(dir: Direction): boolean {
  const scope = activeScope();
  const items = visibleFocusables(scope);
  if (items.length === 0) return false;
  const from = currentFocused();
  if (!from) {
    focusFirstIn(scope);
    return true;
  }
  const next = pickCandidate(from, items, dir);
  if (!next) return false;
  next.focus({ preventScroll: true });
  next.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "smooth" });
  return true;
}

/** Focuses the first visible focusable inside `container` (or active scope). */
export function focusFirstIn(container?: Element | null): void {
  const scope = container ?? activeScope();
  const items = visibleFocusables(scope);
  const target = items[0];
  if (target) {
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "smooth" });
  }
}

/** React hook-friendly: autofocus the first focusable once mounted. */
export function autofocusScope(ref: React.RefObject<HTMLElement | null>, deps: unknown[] = []): void {
  // eslint-disable-next-line react-hooks/rules-of-hooks
  React.useEffect(() => {
    const raf = requestAnimationFrame(() => focusFirstIn(ref.current));
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}
