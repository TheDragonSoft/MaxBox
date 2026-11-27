/**
 * Kiosk PIN entry / setup modal. Four-slot pad with digits plus (for setup)
 * controller-face and d-pad symbols, mirroring the real hardware sequence
 * a couch user would punch in.
 */
import React from "react";
import { api } from "../ipc/client";
import { useMegaBoxStore } from "../store/useMegaBoxStore";
import { BpButton, Modal } from "./kit";
import { Icon } from "./icons";

const DIGITS = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"] as const;

type PadSymbol = "UP" | "DOWN" | "LEFT" | "RIGHT" | "A" | "B" | "X" | "Y";

const PAD_SYMBOLS: PadSymbol[] = ["UP", "DOWN", "LEFT", "RIGHT", "A", "B", "X", "Y"];

const KEY_BUTTON =
  "bp-focusable bp-focus-square flex h-14 w-14 items-center justify-center rounded-md bg-[#333c48] text-[16px] font-bold text-bp-text hover:bg-bp-hover disabled:cursor-not-allowed disabled:opacity-40";

function padKeyLabel(symbol: PadSymbol): React.ReactNode {
  if (symbol === "UP") return <Icon name="chevron-down" size={18} className="rotate-180" />;
  if (symbol === "DOWN") return <Icon name="chevron-down" size={18} />;
  if (symbol === "LEFT") return <Icon name="chevron-left" size={18} />;
  if (symbol === "RIGHT") return <Icon name="chevron-right" size={18} />;
  return symbol;
}

export default function KioskPinModal() {
  const kioskPin = useMegaBoxStore((s) => s.overlays.kioskPin);
  const closeOverlay = useMegaBoxStore((s) => s.closeOverlay);
  const openOverlay = useMegaBoxStore((s) => s.openOverlay);
  const applyKioskStatus = useMegaBoxStore((s) => s.applyKioskStatus);
  const showToast = useMegaBoxStore((s) => s.showToast);
  const navigate = useMegaBoxStore((s) => s.navigate);

  const [buffer, setBuffer] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const busyRef = React.useRef(false);

  const purpose: "unlock" | "set" = kioskPin?.purpose === "set" ? "set" : "unlock";

  React.useEffect(() => {
    setBuffer("");
    setBusy(false);
    busyRef.current = false;
  }, [kioskPin?.purpose]);

  if (!kioskPin) return null;

  const submit = async (pin: string) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      if (purpose === "set") {
        const status = await api.kioskSetPin(pin);
        applyKioskStatus(status);
        showToast("Kiosk Mode PIN set", "success");
        closeOverlay("kioskPin");
        // Return to the quick-access panel the user came from so the
        // locked state is visible immediately.
        openOverlay("quickAccess");
      } else {
        const status = await api.kioskUnlock(pin);
        applyKioskStatus(status);
        showToast("Kiosk Mode unlocked", "success");
        closeOverlay("kioskPin");
        if (kioskPin.thenSettings) {
          navigate("settings");
        } else {
          openOverlay("quickAccess");
        }
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), "error");
      setBuffer("");
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const pressKey = (symbol: string) => {
    if (busy) return;
    const next = (buffer + symbol).slice(0, 4);
    setBuffer(next);
    if (next.length === 4) void submit(next);
  };

  const backspace = () => {
    if (busy) return;
    setBuffer(buffer.slice(0, -1));
  };

  const cancel = () => {
    setBuffer("");
    closeOverlay("kioskPin");
  };

  return (
    <Modal testId="kiosk-pin-modal" widthClass="w-[640px]" onClose={cancel}>
      <h2 className="text-[22px] font-bold tracking-wide text-bp-text">
        {purpose === "set" ? "SET KIOSK PIN" : "ENTER KIOSK PIN"}
      </h2>
      <p className="mt-1 text-[13px] text-bp-faint">
        {purpose === "set"
          ? "Choose 4 digits or controller buttons. You will need this sequence to leave Kiosk Mode."
          : "Enter the 4-symbol Kiosk PIN to unlock."}
      </p>

      <div className="mt-6 flex justify-center gap-4">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            data-testid={`pin-slot-${i}`}
            className={
              buffer[i]
                ? "flex h-16 w-14 items-center justify-center rounded-md border-2 border-bp-blue bg-bp-panel text-[30px] font-bold text-bp-text"
                : "flex h-16 w-14 items-center justify-center rounded-md border-2 border-bp-line bg-bp-panel text-[30px] font-bold text-bp-faint"
            }
          >
            {buffer[i] ? "•" : ""}
          </div>
        ))}
      </div>

      <div className="mt-6 grid grid-cols-5 justify-items-center gap-2">
        {DIGITS.map((digit) => (
          <button
            key={digit}
            type="button"
            data-testid={`pin-key-${digit}`}
            disabled={busy}
            onClick={() => pressKey(digit)}
            className={KEY_BUTTON}
          >
            {digit}
          </button>
        ))}
      </div>

      {purpose === "set" ? (
        <div className="mt-2 flex flex-wrap justify-center gap-2">
          {PAD_SYMBOLS.map((symbol) => (
            <button
              key={symbol}
              type="button"
              data-testid={`pin-key-${symbol.toLowerCase()}`}
              disabled={busy}
              onClick={() => pressKey(symbol)}
              className={KEY_BUTTON}
            >
              {padKeyLabel(symbol)}
            </button>
          ))}
        </div>
      ) : null}

      <div className="mt-6 flex items-center justify-center gap-3">
        <button
          type="button"
          data-testid="pin-key-backspace"
          disabled={busy}
          onClick={backspace}
          className={KEY_BUTTON}
        >
          <Icon name="back" size={18} />
        </button>
        <BpButton tone="ghost" onClick={cancel} disabled={busy} testId="pin-cancel-btn">
          CANCEL
        </BpButton>
      </div>
    </Modal>
  );
}
