import type { ControllerFamily } from "../bindings";
import { useMegaBoxStore } from "../store/useMegaBoxStore";

export type PromptButton =
  | "confirm"
  | "back"
  | "view_switch"
  | "favorite"
  | "menu"
  | "quick_access"
  | "page_prev"
  | "page_next";

const LABELS: Record<ControllerFamily, Record<PromptButton, { text: string; color: string }>> = {
  xbox: {
    confirm: { text: "A", color: "#22c55e" },
    back: { text: "B", color: "#ef4444" },
    view_switch: { text: "Y", color: "#eab308" },
    favorite: { text: "X", color: "#3b82f6" },
    menu: { text: "☰", color: "#94a3b8" },
    quick_access: { text: "⧉", color: "#94a3b8" },
    page_prev: { text: "LB", color: "#cbd5e1" },
    page_next: { text: "RB", color: "#cbd5e1" },
  },
  play_station: {
    confirm: { text: "✕", color: "#60a5fa" },
    back: { text: "○", color: "#fb7185" },
    view_switch: { text: "△", color: "#34d399" },
    favorite: { text: "□", color: "#e879f9" },
    menu: { text: "OPT", color: "#94a3b8" },
    quick_access: { text: "PS", color: "#94a3b8" },
    page_prev: { text: "L1", color: "#cbd5e1" },
    page_next: { text: "R1", color: "#cbd5e1" },
  },
  nintendo: {
    confirm: { text: "A", color: "#f87171" },
    back: { text: "B", color: "#fbbf24" },
    view_switch: { text: "X", color: "#60a5fa" },
    favorite: { text: "Y", color: "#34d399" },
    menu: { text: "+", color: "#94a3b8" },
    quick_access: { text: "-", color: "#94a3b8" },
    page_prev: { text: "L", color: "#cbd5e1" },
    page_next: { text: "R", color: "#cbd5e1" },
  },
  keyboard_mouse: {
    confirm: { text: "Enter", color: "#38bdf8" },
    back: { text: "Esc", color: "#f87171" },
    view_switch: { text: "V", color: "#eab308" },
    favorite: { text: "F", color: "#60a5fa" },
    menu: { text: "M", color: "#94a3b8" },
    quick_access: { text: "Q", color: "#94a3b8" },
    page_prev: { text: "[", color: "#cbd5e1" },
    page_next: { text: "]", color: "#cbd5e1" },
  },
};

export function GlyphPrompt({
  button,
  label,
  onClick,
}: {
  button: PromptButton;
  label: string;
  onClick?: () => void;
}) {
  const family = useMegaBoxStore((s) => s.glyphFamily);
  const glyph = LABELS[family][button];

  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center gap-2 rounded-full px-2.5 py-1 text-xs font-medium text-[var(--mb-text-muted)] hover:text-[var(--mb-text)] hover:bg-white/5 transition-colors cursor-pointer"
    >
      <span
        className="inline-flex min-w-6 h-6 px-1.5 items-center justify-center rounded-full text-[11px] font-bold border"
        style={{
          borderColor: glyph.color,
          color: glyph.color,
          backgroundColor: `${glyph.color}1a`,
        }}
      >
        {glyph.text}
      </span>
      <span>{label}</span>
    </button>
  );
}
