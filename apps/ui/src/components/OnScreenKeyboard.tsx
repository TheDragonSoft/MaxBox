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
      data-focus-scope="modal"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-md p-8"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl bg-[#161d26] border border-white/15 rounded-[4px] p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5 text-base font-extrabold text-white">
            <Search className="w-5 h-5 text-[#1a9fff]" />
            <span>Search Library</span>
          </div>
          <button
            type="button"
            data-focusable="true"
            onClick={onClose}
            aria-label="Close search keyboard"
            className="sbp-menu-item p-2 text-[#9aa3ae] hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <input
          type="text"
          value={value}
          autoFocus
          placeholder="Search titles, genres, or developers..."
          onChange={(e) => commit(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === "Escape") onClose();
          }}
          className="w-full rounded-[3px] bg-[#0e141b] border border-white/15 px-4 py-3 text-xl font-semibold text-white focus:outline-none focus:border-[#1a9fff] mb-5"
        />

        <div className="space-y-2">
          {ROWS.map((row, rIdx) => (
            <div key={rIdx} className="flex justify-center gap-2">
              {row.map((key, cIdx) => (
                <button
                  key={key}
                  type="button"
                  data-focusable="true"
                  data-focus-row={`osk-r${rIdx}`}
                  data-focus-default={rIdx === 1 && cIdx === 0 ? "true" : undefined}
                  onClick={() => commit(value + key.toLowerCase())}
                  className="sbp-menu-item w-14 h-12 bg-[#232b36] hover:bg-[#313c4b] text-base font-bold text-white cursor-pointer"
                >
                  {key}
                </button>
              ))}
            </div>
          ))}
          <div className="flex justify-center gap-2.5 pt-2">
            <button
              type="button"
              data-focusable="true"
              data-focus-row="osk-actions"
              onClick={() => commit(value + " ")}
              className="sbp-menu-item px-14 h-12 bg-[#232b36] text-white font-bold cursor-pointer"
            >
              Space
            </button>
            <button
              type="button"
              data-focusable="true"
              data-focus-row="osk-actions"
              onClick={() => commit(value.slice(0, -1))}
              className="sbp-menu-item px-5 h-12 bg-[#232b36] text-white inline-flex items-center gap-2 font-bold cursor-pointer"
            >
              <Delete className="w-4 h-4" /> Backspace
            </button>
            <button
              type="button"
              data-focusable="true"
              data-focus-row="osk-actions"
              onClick={() => commit("")}
              className="sbp-menu-item px-5 h-12 bg-[#232b36] text-rose-300 font-bold cursor-pointer"
            >
              Clear
            </button>
            <button
              type="button"
              data-focusable="true"
              data-focus-row="osk-actions"
              onClick={onClose}
              className="sbp-play-btn px-8 h-12 font-extrabold cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
