/**
 * WebView2 / Browser HTML5 Gamepad API 60fps poller + Rust XInput deduplicator.
 *
 * Ensures Xbox, PlayStation (DualSense/DS4), Switch Pro, and generic USB/Bluetooth
 * controllers work immediately in Windows WebView2 alongside Rust's native XInput daemon,
 * with a shared 90ms deduplication window so no single press ever double-fires.
 */

import { useEffect } from "react";
import type { ControllerFamily, InputAction } from "../bindings";

const STICK_DEADZONE = 0.38;
const STICK_RELEASE = 0.22;
const INITIAL_REPEAT_MS = 360;
const MID_REPEAT_MS = 135;
const FAST_REPEAT_MS = 70;
const DEDUP_WINDOW_MS = 90;

const lastActionTimestamp = new Map<InputAction, number>();

/** Returns true if this action is fresh (not a duplicate from the other input backend). */
export function claimInputAction(action: InputAction): boolean {
  const now = performance.now();
  const prev = lastActionTimestamp.get(action) ?? -1000;
  if (now - prev < DEDUP_WINDOW_MS) {
    return false;
  }
  lastActionTimestamp.set(action, now);
  return true;
}

export function classifyGamepadId(id: string): ControllerFamily {
  const lower = id.toLowerCase();
  if (
    lower.includes("054c") ||
    lower.includes("dualsense") ||
    lower.includes("dualshock") ||
    lower.includes("playstation") ||
    lower.includes("ps4") ||
    lower.includes("ps5") ||
    lower.includes("sony")
  ) {
    return "play_station";
  }
  if (
    lower.includes("057e") ||
    lower.includes("nintendo") ||
    lower.includes("switch") ||
    lower.includes("pro controller") ||
    lower.includes("joy-con")
  ) {
    return "nintendo";
  }
  return "xbox";
}

function isPressed(btn: GamepadButton | undefined): boolean {
  if (!btn) return false;
  return btn.pressed || btn.value > 0.5;
}

export function useHtml5GamepadPoller(
  enabled: boolean,
  onAction: (action: InputAction, family: ControllerFamily) => void,
  onControllerConnected?: (family: ControllerFamily, name: string) => void,
) {
  useEffect(() => {
    if (!enabled || typeof navigator === "undefined" || typeof navigator.getGamepads !== "function") {
      return;
    }

    let rafId = 0;
    const prevButtons = new Map<number, boolean[]>();
    let heldDir: InputAction | null = null;
    let heldSince = 0;
    let lastRepeat = 0;
    let announcedId: string | null = null;

    const emit = (action: InputAction, family: ControllerFamily) => {
      if (claimInputAction(action)) {
        onAction(action, family);
      }
    };

    const tick = () => {
      const pads = navigator.getGamepads();
      let activeDir: InputAction | null = null;
      let activeFamily: ControllerFamily = "xbox";

      for (const pad of pads) {
        if (!pad || !pad.connected) continue;

        const family = classifyGamepadId(pad.id);
        activeFamily = family;

        if (announcedId !== pad.id) {
          announcedId = pad.id;
          onControllerConnected?.(family, pad.id);
        }

        const prev = prevButtons.get(pad.index) ?? [];
        const curr = pad.buttons.map((b) => isPressed(b));

        const justPressed = (idx: number) => Boolean(curr[idx] && !prev[idx]);

        // Face buttons (respect Nintendo A/B layout)
        const confirmIdx = family === "nintendo" ? 1 : 0;
        const backIdx = family === "nintendo" ? 0 : 1;

        if (justPressed(confirmIdx)) emit("confirm", family);
        if (justPressed(backIdx)) emit("back", family);
        if (justPressed(2)) emit("favorite", family);
        if (justPressed(3)) emit("view_switch", family);
        if (justPressed(4)) emit("page_prev", family);
        if (justPressed(5)) emit("page_next", family);
        if (justPressed(8)) emit("quick_access", family);
        if (justPressed(9)) emit("menu", family);
        if (justPressed(16)) emit("menu", family);

        // D-pad & Left Stick directional detection
        const axX = pad.axes[0] ?? 0;
        const axY = pad.axes[1] ?? 0;

        let dir: InputAction | null = null;
        if (curr[12]) dir = "up";
        else if (curr[13]) dir = "down";
        else if (curr[14]) dir = "left";
        else if (curr[15]) dir = "right";
        else if (Math.abs(axX) > Math.abs(axY) && Math.abs(axX) > STICK_DEADZONE) {
          dir = axX > 0 ? "right" : "left";
        } else if (Math.abs(axY) > STICK_DEADZONE) {
          dir = axY > 0 ? "down" : "up";
        } else if (
          heldDir &&
          (Math.abs(axX) > STICK_RELEASE || Math.abs(axY) > STICK_RELEASE)
        ) {
          dir = heldDir;
        }

        if (dir) {
          activeDir = dir;
        }

        prevButtons.set(pad.index, curr);
      }

      const now = performance.now();
      if (activeDir) {
        if (heldDir !== activeDir) {
          heldDir = activeDir;
          heldSince = now;
          lastRepeat = now;
          emit(activeDir, activeFamily);
        } else {
          const elapsedHeld = now - heldSince;
          const interval =
            elapsedHeld > 950
              ? FAST_REPEAT_MS
              : elapsedHeld > INITIAL_REPEAT_MS
                ? MID_REPEAT_MS
                : INITIAL_REPEAT_MS;
          if (now - lastRepeat >= interval) {
            lastRepeat = now;
            emit(activeDir, activeFamily);
          }
        }
      } else {
        heldDir = null;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [enabled, onAction, onControllerConnected]);
}
