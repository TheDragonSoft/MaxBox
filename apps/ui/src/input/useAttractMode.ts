/**
 * Idle timer for the full-screen attract showcase (Steam Big Picture idle
 * "showcase" behavior): after 90s without any input on a booted, overlay-free
 * shell, the showcase arms; the first input of any kind dismisses it.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { onInputAction } from "./bus";
import { useMaxBoxStore } from "../store/useMaxBoxStore";

/** Idle delay before the attract showcase arms (90 seconds). */
export const ATTRACT_IDLE_MS = 90_000;

/**
 * Timestamp of the input that just dismissed an active showcase. Steam BP
 * swallows the dismissal input so it never double-acts (e.g. confirm on a
 * focused PLAY button would launch a game); the router checks this before
 * processing an action. The hook's bus handler registers BEFORE the router,
 * so the flag is always set first (insertion-ordered dispatch).
 */
let lastDismissMs = 0;

/** True when the current input dispatch just dismissed the showcase. */
export function attractJustDismissed(): boolean {
  return performance.now() - lastDismissMs < 150;
}

/**
 * Arm gate, evaluated at idle-fire time: only showcase on a booted shell that
 * is past onboarding, has no overlay open and is not running a game session.
 */
function shouldArm(): boolean {
  const s = useMaxBoxStore.getState();
  if (!s.booted) return false;
  if (s.route.view === "onboarding") return false;
  if (s.sessionMessage === "running") return false;
  for (const open of Object.values(s.overlays)) {
    if (open) return false;
  }
  return true;
}

/** Idle timer for the full-screen attract showcase. Returns whether it should show. */
export function useAttractMode(enabled: boolean): boolean {
  const [active, setActive] = useState(false);
  const activeRef = useRef(false);
  const timerRef = useRef<number | null>(null);
  const enabledRef = useRef(enabled);
  const restartRef = useRef<() => void>(() => {});

  const deactivate = useCallback(() => {
    activeRef.current = false;
    setActive(false);
  }, []);

  // Single long-lived engine: one idle timeout, restarted by ANY input source —
  // bus actions (gamepad/nav) and raw window events (mouse/keyboard users never
  // go through the bus). Listeners stay registered for the hook's whole life so
  // the timer stays honest even while the showcase is inactive.
  useEffect(() => {
    const clearTimer = () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };

    const arm = () => {
      clearTimer();
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        if (!enabledRef.current) return; // disabled — stop the re-arm chain
        if (shouldArm()) {
          activeRef.current = true;
          setActive(true);
        } else {
          arm(); // not armable yet — keep counting
        }
      }, ATTRACT_IDLE_MS);
    };
    restartRef.current = arm;

    // The FIRST input event of any kind dismisses an active showcase; every
    // input restarts the idle countdown. Bus dismissals are timestamped so
    // the action router can swallow that same dispatch (no accidental acts).
    const reset = () => {
      if (activeRef.current) {
        activeRef.current = false;
        lastDismissMs = performance.now();
        setActive(false);
      }
      arm();
    };

    // Raw pointerdown while the showcase is active must not click through to
    // whatever sits beneath: swallow it in the capture phase (nothing below
    // sees the pointerdown, so no focus change or synthesized click), then
    // dismiss + restart the countdown.
    const onPointerDown = (event: PointerEvent) => {
      if (activeRef.current) {
        event.preventDefault();
        event.stopPropagation();
        activeRef.current = false;
        lastDismissMs = performance.now();
        setActive(false);
      }
      arm();
    };

    const offBus = onInputAction(reset);
    window.addEventListener("pointermove", reset);
    window.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("keydown", reset);
    arm();

    return () => {
      offBus();
      window.removeEventListener("pointermove", reset);
      window.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("keydown", reset);
      clearTimer();
      restartRef.current = () => {};
    };
    // The engine owns its own state via refs; nothing reactive to track.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep the arm gate fresh; flipping the flag starts a fresh idle window and
  // tears down a live showcase immediately when disabled.
  useEffect(() => {
    enabledRef.current = enabled;
    if (!enabled) deactivate();
    restartRef.current();
  }, [enabled, deactivate]);

  // A game session taking over force-exits the showcase immediately.
  const sessionMessage = useMaxBoxStore((s) => s.sessionMessage);
  useEffect(() => {
    if (sessionMessage === "running") {
      deactivate();
      restartRef.current();
    }
  }, [sessionMessage, deactivate]);

  return active;
}
