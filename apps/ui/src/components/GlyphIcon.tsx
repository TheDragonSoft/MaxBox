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

const LABELS: Record<ControllerFamily, Record<PromptButton, { text: string; pill?: boolean }>> = {
  xbox: {
    confirm: { text: "A" },
    back: { text: "B" },
    view_switch: { text: "Y" },
    favorite: { text: "X" },
    menu: { text: "MENU", pill: true },
    quick_access: { text: "•••", pill: true },
    page_prev: { text: "LB", pill: true },
    page_next: { text: "RB", pill: true },
  },
  play_station: {
    confirm: { text: "✕" },
    back: { text: "○" },
    view_switch: { text: "△" },
    favorite: { text: "□" },
    menu: { text: "OPT", pill: true },
    quick_access: { text: "PS", pill: true },
    page_prev: { text: "L1", pill: true },
    page_next: { text: "R1", pill: true },
  },
  nintendo: {
    confirm: { text: "A" },
    back: { text: "B" },
    view_switch: { text: "X" },
    favorite: { text: "Y" },
    menu: { text: "+", pill: true },
    quick_access: { text: "•••", pill: true },
    page_prev: { text: "L", pill: true },
    page_next: { text: "R", pill: true },
  },
  keyboard_mouse: {
    confirm: { text: "ENTER", pill: true },
    back: { text: "ESC", pill: true },
    view_switch: { text: "F1", pill: true },
    favorite: { text: "F", pill: true },
    menu: { text: "M", pill: true },
    quick_access: { text: "Q", pill: true },
    page_prev: { text: "LB", pill: true },
    page_next: { text: "RB", pill: true },
  },
};

export function GlyphBadge({ button }: { button: PromptButton }) {
  const family = useMegaBoxStore((s) => s.glyphFamily);
  const glyph = LABELS[family][button];
  return (
    <span
      className={`inline-flex items-center justify-center font-extrabold text-[10px] leading-none bg-[#e5e9f0] text-[#0e141b] shadow-sm ${
        glyph.pill ? "h-5 px-2 rounded-[3px]" : "w-5 h-5 rounded-full"
      }`}
    >
      {glyph.text}
    </span>
  );
}

export function GlyphPrompt({
  button,
  label,
  onClick,
}: {
  button: PromptButton;
  label: string;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center gap-2 px-2 py-1 rounded-[3px] text-[12px] font-semibold tracking-wide text-[#c7d0db] hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
    >
      <GlyphBadge button={button} />
      <span>{label}</span>
    </button>
  );
}
