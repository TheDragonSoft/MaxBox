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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-6"
    >
      <div className="mb-panel-elevated w-full max-w-md p-6 shadow-2xl">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2.5 text-lg font-bold">
            {modal.mode === "set" ? (
              <ShieldCheck className="w-5 h-5 text-[var(--mb-accent)]" />
            ) : (
              <Lock className="w-5 h-5 text-amber-400" />
            )}
            <span>{modal.mode === "set" ? "Set 4-Symbol Kiosk PIN" : "Enter Kiosk PIN"}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close PIN modal"
            className="p-1.5 rounded-lg hover:bg-white/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-sm text-[var(--mb-text-muted)] mb-5">
          {modal.reason ?? "Enter a 4-digit or controller-button PIN (stored as salted Argon2id hash)."}
        </p>

        <div className="flex justify-center gap-3 mb-4">
          {[0, 1, 2, 3].map((slot) => (
            <div
              key={slot}
              className="w-12 h-14 rounded-xl border border-[var(--mb-border)] bg-black/40 flex items-center justify-center text-2xl font-bold"
            >
              {pin[slot] ? "•" : ""}
            </div>
          ))}
        </div>

        {error && (
          <div role="alert" className="text-center text-sm text-rose-400 mb-4 font-medium">
            {error}
          </div>
        )}

        <div className="grid grid-cols-6 gap-2">
          {SYMBOLS.map((sym) => (
            <button
              key={sym}
              type="button"
              data-testid={`pin-key-${sym}`}
              onClick={() => void pushChar(sym)}
              className="h-11 rounded-lg bg-white/8 hover:bg-[var(--mb-accent-soft)] hover:border-[var(--mb-accent)] border border-transparent font-bold text-sm cursor-pointer"
            >
              {sym}
            </button>
          ))}
        </div>

        <div className="flex justify-between items-center mt-4 text-xs text-[var(--mb-text-muted)]">
          <span>Supports digits 0–9 &amp; D-pad/face symbols (U/D/L/R/A/B/X/Y)</span>
          <button
            type="button"
            onClick={() => setPin("")}
            className="text-rose-300 hover:underline cursor-pointer"
          >
            Clear
          </button>
        </div>
      </div>
    </div>
  );
}
