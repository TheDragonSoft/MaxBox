import type { InputAction } from "../bindings";
import { dispatchAction } from "./bus";

/**
 * Dual-layer gamepad engine (HTML5 Gamepad API poller + Rust daemon events).
 * The 60fps `navigator.getGamepads()` poller is authoritative so controllers
 * work immediately on every platform; Rust `gamepad-event` IPC events feed
 * the same dispatcher and duplicates are suppressed by the bus.
 */

const STICK_DEADZONE = 0.38;
const REPEAT_DELAY_MS = 420;
const REPEAT_RATE_MS = 170;

const BUTTON_ACTIONS: Record<number, InputAction> = {
  0: "confirm", // A / Cross
  1: "back", // B / Circle
  2: "view_switch", // X / Square
  3: "favorite", // Y / Triangle
  4: "page_prev", // LB
  5: "page_next", // RB
  8: "quick_access", // View / Select / Share
  9: "menu", // Menu / Start / Options
  12: "up", // D-pad
  13: "down",
  14: "left",
  15: "right",
  16: "guide_chord", // Guide / Home
};

interface PadState {
  buttons: boolean[];
  repeatTimers: Map<InputAction, number>;
  stickHeld: Set<InputAction>;
  stickFirstFireAt: Map<InputAction, number>;
}

const padStates = new Map<number, PadState>();
let rafHandle: number | null = null;
let rustUnlisten: (() => void) | null = null;
let started = false;

function getPadState(index: number): PadState {
  let state = padStates.get(index);
  if (!state) {
    state = { buttons: [], repeatTimers: new Map(), stickHeld: new Set(), stickFirstFireAt: new Map() };
    padStates.set(index, state);
  }
  return state;
}

function fireWithRepeat(state: PadState, action: InputAction, pressed: boolean) {
  const existing = state.repeatTimers.get(action);
  if (pressed) {
    if (!existing) {
      dispatchAction(action);
      const timer = window.setInterval(() => dispatchAction(action), REPEAT_RATE_MS);
      state.repeatTimers.set(action, timer);
    }
  } else if (existing) {
    window.clearInterval(existing);
    state.repeatTimers.delete(action);
  }
}

function pollFrame() {
  let anyGamepad = false;
  const pads = typeof navigator.getGamepads === "function" ? navigator.getGamepads() : [];
  for (const pad of pads) {
    if (!pad) continue;
    anyGamepad = true;
    const state = getPadState(pad.index);

    for (const [buttonIndex, action] of Object.entries(BUTTON_ACTIONS)) {
      const idx = Number(buttonIndex);
      const pressed = Boolean(pad.buttons[idx]?.pressed);
      const wasPressed = state.buttons[idx] ?? false;
      if (pressed !== wasPressed) {
        // D-pad directions repeat while held; face buttons fire on edge only.
        if (idx >= 12 && idx <= 15) {
          fireWithRepeat(state, action, pressed);
        } else if (pressed) {
          dispatchAction(action);
        }
        state.buttons[idx] = pressed;
      }
    }

    // Left stick axes -> directional input with hold-repeat.
    const axes = pad.axes;
    const directions: Array<[InputAction, number]> = [
      ["left", axes[0]],
      ["right", axes[0]],
      ["up", axes[1]],
      ["down", axes[1]],
    ];
    for (const [action, value] of directions) {
      const held = Math.abs(value ?? 0) > STICK_DEADZONE && Math.sign(value!) === (action === "left" || action === "up" ? -1 : 1);
      if (held) {
        if (!state.stickHeld.has(action)) {
          dispatchAction(action);
          state.stickFirstFireAt.set(action, performance.now());
          state.stickHeld.add(action);
        } else {
          const firstAt = state.stickFirstFireAt.get(action) ?? 0;
          if (performance.now() - firstAt > REPEAT_DELAY_MS) {
            const now = performance.now();
            const lastFire = state.stickFirstFireAt.get(action) ?? now;
            if (now - lastFire >= REPEAT_RATE_MS) {
              dispatchAction(action);
              state.stickFirstFireAt.set(action, now);
            }
          }
        }
      } else {
        state.stickHeld.delete(action);
        state.stickFirstFireAt.delete(action);
      }
    }
  }

  // Keep polling only while a gamepad is connected; re-arm on `gamepadconnected`.
  if (anyGamepad) {
    rafHandle = requestAnimationFrame(pollFrame);
  } else {
    rafHandle = null;
  }
}

function handleGamepadConnected() {
  if (rafHandle === null) rafHandle = requestAnimationFrame(pollFrame);
}

const KEY_ACTIONS: Record<string, InputAction> = {
  ArrowUp: "up",
  ArrowDown: "down",
  ArrowLeft: "left",
  ArrowRight: "right",
  Enter: "confirm",
  Escape: "back",
  Backspace: "back",
  Tab: "view_switch",
  f: "favorite",
  F: "favorite",
  m: "menu",
  M: "menu",
  q: "quick_access",
  Q: "quick_access",
  PageUp: "page_prev",
  PageDown: "page_next",
  g: "guide_chord",
  G: "guide_chord",
};

function onKeyDown(ev: KeyboardEvent) {
  const action = KEY_ACTIONS[ev.key];
  if (!action) return;
  const target = ev.target as HTMLElement | null;
  const typing = target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable);
  if (typing && action !== "confirm" && action !== "back") return; // let text inputs own arrows
  if (typing && action === "back" && ev.key !== "Escape") return;
  // Navigation keys are a native repeat source; pass through on every repeat.
  dispatchAction(action);
  if (ev.key.startsWith("Arrow") || ev.key === "Enter" || action === "back") ev.preventDefault();
}

/** Starts the keyboard bridge + gamepad poller and the Rust daemon bridge. */
export async function startInput(
  onRustEvent?: (cb: (action: InputAction) => void) => (() => void) | void,
): Promise<void> {
  if (started) return;
  started = true;
  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("gamepadconnected", handleGamepadConnected);
  if (typeof navigator.getGamepads === "function" && navigator.getGamepads().some((p) => p)) {
    rafHandle = requestAnimationFrame(pollFrame);
  }
  if (onRustEvent) {
    try {
      rustUnlisten = (await onRustEvent((action) => dispatchAction(action))) ?? null;
    } catch {
      rustUnlisten = null; // Mock mode / no daemon: HTML5 + keyboard still cover input.
    }
  }
}

export function stopInput(): void {
  if (!started) return;
  started = false;
  window.removeEventListener("keydown", onKeyDown);
  window.removeEventListener("gamepadconnected", handleGamepadConnected);
  if (rafHandle !== null) cancelAnimationFrame(rafHandle);
  rafHandle = null;
  if (rustUnlisten) {
    rustUnlisten();
    rustUnlisten = null;
  }
  for (const state of padStates.values()) {
    for (const timer of state.repeatTimers.values()) window.clearInterval(timer);
  }
  padStates.clear();
}
