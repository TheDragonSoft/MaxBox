import { useState } from "react";
import { Lock, ShieldCheck, X } from "lucide-react";
import type { PinModalState } from "../store/useMegaBoxStore";

const SYMBOLS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0", "U", "D", "L", "R", "A", "B", "X", "Y"];

export function KioskPinModal({
  modal,
  onSubmitPin,
  onClose,
}: {
  modal: PinModalState;
  onSubmitPin: (pin: string) => Promise<void>;
  onClose: () => void;
}) {
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const pushChar = async (ch: string) => {
    if (submitting || pin.length >= 4) return;
    const next = pin + ch;
    setPin(next);
    setError(null);
    if (next.length === 4) {
      setSubmitting(true);
      try {
        await onSubmitPin(next);
        onClose();
      } catch (err) {
        setError(String(err instanceof Error ? err.message : err));
        setPin("");
      } finally {
        setSubmitting(false);
      }
    }
  };

  return (
    <div
      data-testid="kiosk-pin-modal"
      data-focus-scope="modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-6"
    >
      <div className="w-full max-w-md bg-[#161d26] border border-white/15 rounded-[4px] p-6 shadow-2xl">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2.5 text-base font-extrabold text-white">
            {modal.mode === "set" ? (
              <ShieldCheck className="w-5 h-5 text-[#1a9fff]" />
            ) : (
              <Lock className="w-5 h-5 text-amber-400" />
            )}
            <span>{modal.mode === "set" ? "Set 4-Symbol Kiosk PIN" : "Enter Kiosk PIN"}</span>
          </div>
          <button
            type="button"
            data-focusable="true"
            onClick={onClose}
            aria-label="Close PIN modal"
            className="sbp-menu-item p-1.5 text-[#9aa3ae] hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-xs text-[#9aa3ae] mb-5">
          {modal.reason ?? "Enter a 4-digit or controller-button PIN (stored as salted Argon2id hash)."}
        </p>

        <div className="flex justify-center gap-3 mb-4">
          {[0, 1, 2, 3].map((slot) => (
            <div
              key={slot}
              className="w-12 h-14 rounded-[3px] border border-white/15 bg-[#0e141b] flex items-center justify-center text-2xl font-bold text-white"
            >
              {pin[slot] ? "•" : ""}
            </div>
          ))}
        </div>

        {error && (
          <div role="alert" className="text-center text-xs text-rose-400 mb-4 font-bold">
            {error}
          </div>
        )}

        <div className="grid grid-cols-6 gap-2">
          {SYMBOLS.map((sym, idx) => (
            <button
              key={sym}
              type="button"
              data-focusable="true"
              data-focus-default={idx === 0 ? "true" : undefined}
              data-testid={`pin-key-${sym}`}
              onClick={() => void pushChar(sym)}
              className="sbp-menu-item h-11 bg-[#232b36] hover:bg-[#313c4b] font-extrabold text-sm text-white cursor-pointer"
            >
              {sym}
            </button>
          ))}
        </div>

        <div className="flex justify-between items-center mt-4 text-xs text-[#8e98a6]">
          <span>Digits 0–9 &amp; D-pad/face symbols</span>
          <button
            type="button"
            data-focusable="true"
            onClick={() => setPin("")}
            className="text-rose-300 hover:underline font-bold cursor-pointer"
          >
            Clear
          </button>
        </div>
      </div>
    </div>
  );
}
