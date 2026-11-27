/**
 * 10-foot on-screen keyboard used for library search from the couch.
 */
import React from "react";
import { useMegaBoxStore } from "../store/useMegaBoxStore";
import { BpButton } from "./kit";
import { Icon } from "./icons";
import { focusFirstIn } from "../input/focus";

const ROWS = ["QWERTYUIOP", "ASDFGHJKL", "ZXCVBNM"];

const KEY_BUTTON =
  "bp-focusable bp-focus-square relative flex h-11 w-11 items-center justify-center rounded-md bg-[#333c48] text-[16px] font-bold text-bp-text hover:bg-bp-hover";

export default function OnScreenKeyboard() {
  const open = useMegaBoxStore((s) => s.overlays.osk);
  const query = useMegaBoxStore((s) => s.oskQuery);
  const setOskQuery = useMegaBoxStore((s) => s.setOskQuery);
  const closeOverlay = useMegaBoxStore((s) => s.closeOverlay);

  React.useEffect(() => {
    if (!open) return;
    const raf = requestAnimationFrame(() => focusFirstIn());
    return () => cancelAnimationFrame(raf);
  }, [open]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-40" data-testid="osk-root">
      <button
        type="button"
        aria-label="Close keyboard"
        onClick={() => closeOverlay("osk")}
        className="bp-fadein absolute inset-0 cursor-default bg-black/50"
      />
      <div
        data-testid="osk-modal"
        data-focus-scope="true"
        className="bp-pop relative border-b border-bp-line bg-bp-raised/95 px-10 pb-8 pt-6 shadow-2xl shadow-black/60 backdrop-blur-md"
      >
        <div className="mx-auto flex max-w-[900px] items-center gap-3">
          <input
            type="text"
            data-testid="osk-input"
            autoFocus
            value={query}
            onChange={(e) => setOskQuery(e.target.value)}
            placeholder="Enter text…"
            className="bp-focusable bp-focus-square h-14 flex-1 rounded-md bg-[#2c3540] px-5 text-[18px] font-semibold text-bp-text placeholder:text-bp-faint"
          />
          <BpButton tone="light" testId="osk-done" onClick={() => closeOverlay("osk")} className="h-14 px-8">
            Done
          </BpButton>
        </div>

        <div className="mx-auto mt-5 flex max-w-[900px] flex-col items-center gap-2">
          {ROWS.map((row, rowIdx) => (
            <div key={row} className="flex justify-center gap-2">
              {rowIdx === 2 ? (
                <button
                  type="button"
                  aria-label="Backspace"
                  onClick={() => setOskQuery(query.slice(0, -1))}
                  className={KEY_BUTTON}
                >
                  <Icon name="back" size={18} />
                </button>
              ) : null}
              {row.split("").map((letter) => (
                <button
                  key={letter}
                  type="button"
                  onClick={() => setOskQuery(query + letter.toLowerCase())}
                  className={KEY_BUTTON}
                >
                  {letter}
                </button>
              ))}
              {rowIdx === 2 ? (
                <button
                  type="button"
                  aria-label="Space"
                  onClick={() => setOskQuery(query + " ")}
                  className={`${KEY_BUTTON} w-40`}
                >
                  <span className="text-[13px] bp-caps">Space</span>
                </button>
              ) : null}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
