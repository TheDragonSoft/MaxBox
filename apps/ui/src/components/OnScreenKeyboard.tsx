import { useState } from "react";
import { Delete, Search, X } from "lucide-react";

const ROWS = [
  ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0"],
  ["Q", "W", "E", "R", "T", "Y", "U", "I", "O", "P"],
  ["A", "S", "D", "F", "G", "H", "J", "K", "L"],
  ["Z", "X", "C", "V", "B", "N", "M"],
];

export function OnScreenKeyboard({
  initialValue,
  onSubmit,
  onClose,
}: {
  initialValue: string;
  onSubmit: (value: string) => void;
  onClose: () => void;
}) {
  const [value, setValue] = useState(initialValue);

  const commit = (next: string) => {
    setValue(next);
    onSubmit(next);
  };

  return (
    <div
      data-testid="osk-modal"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-md p-8"
    >
      <div className="mb-panel-elevated w-full max-w-3xl p-6 shadow-2xl">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-3 text-lg font-semibold">
            <Search className="w-5 h-5 text-[var(--mb-accent)]" />
            <span>10-Foot Search</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search keyboard"
            className="p-2 rounded-lg hover:bg-white/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <input
          type="text"
          value={value}
          autoFocus
          placeholder="Type or click keys to filter 10,000+ games via FTS5..."
          onChange={(e) => commit(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === "Escape") onClose();
          }}
          className="w-full rounded-xl bg-black/40 border border-[var(--mb-border)] px-4 py-3 text-xl font-medium focus:outline-none focus:border-[var(--mb-accent)] mb-5"
        />

        <div className="space-y-2">
          {ROWS.map((row, rIdx) => (
            <div key={rIdx} className="flex justify-center gap-2">
              {row.map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => commit(value + key.toLowerCase())}
                  className="w-14 h-12 rounded-lg bg-white/8 hover:bg-[var(--mb-accent-soft)] hover:border-[var(--mb-accent)] border border-transparent text-base font-semibold transition-all cursor-pointer"
                >
                  {key}
                </button>
              ))}
            </div>
          ))}
          <div className="flex justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => commit(value + " ")}
              className="px-14 h-12 rounded-lg bg-white/8 hover:bg-[var(--mb-accent-soft)] font-semibold cursor-pointer"
            >
              Space
            </button>
            <button
              type="button"
              onClick={() => commit(value.slice(0, -1))}
              className="px-6 h-12 rounded-lg bg-white/8 hover:bg-white/15 inline-flex items-center gap-2 font-semibold cursor-pointer"
            >
              <Delete className="w-4 h-4" /> Backspace
            </button>
            <button
              type="button"
              onClick={() => commit("")}
              className="px-6 h-12 rounded-lg bg-white/8 hover:bg-red-500/20 text-red-300 font-semibold cursor-pointer"
            >
              Clear
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-8 h-12 rounded-lg bg-[var(--mb-accent)] text-slate-950 font-bold cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
