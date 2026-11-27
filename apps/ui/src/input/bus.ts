import type { InputAction } from "../bindings";

type ActionHandler = (action: InputAction) => void;

const handlers = new Set<ActionHandler>();
let lastAction: { action: InputAction; at: number } | null = null;

const DEDUPE_MS = 110;

/**
 * Central input dispatch. Both the HTML5 gamepad poller, the Rust daemon
 * events and the keyboard bridge funnel into `dispatchAction`, which
 * suppresses duplicate events arriving from multiple layers at once.
 */
export function dispatchAction(action: InputAction) {
  const now = performance.now();
  if (lastAction && lastAction.action === action && now - lastAction.at < DEDUPE_MS) {
    return;
  }
  lastAction = { action, at: now };
  for (const handler of handlers) handler(action);
}

export function onInputAction(handler: ActionHandler): () => void {
  handlers.add(handler);
  return () => handlers.delete(handler);
}

/** True while a text entry surface owns arrow keys & confirm. */
export function isTextEntryActive(): boolean {
  const el = document.activeElement;
  if (!el) return false;
  const tag = el.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || (el as HTMLElement).isContentEditable;
}
