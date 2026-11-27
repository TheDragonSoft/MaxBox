import { useState } from "react";
import { FolderOpen, Gamepad2, Image as ImageIcon, Plus, X } from "lucide-react";
import { api } from "../ipc/client";
import { useMegaBoxStore } from "../store/useMegaBoxStore";

function titleFromPath(filePath: string): string {
  const base = filePath.replace(/\\/g, "/").split("/").pop() ?? "";
  return base
    .replace(/\.[^.]+$/, "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function AddCustomGameModal() {
  const show = useMegaBoxStore((s) => s.showAddGame);
  const bootstrap = useMegaBoxStore((s) => s.bootstrap);
  const emulators = useMegaBoxStore((s) => s.emulators);
  const setShowAddGame = useMegaBoxStore((s) => s.setShowAddGame);
  const addCustomGame = useMegaBoxStore((s) => s.addCustomGame);

  const [mode, setMode] = useState<"pc" | "emulator">("pc");
  const [title, setTitle] = useState("");
  const [exeOrRom, setExeOrRom] = useState("");
  const [argsText, setArgsText] = useState("");
  const [platformId, setPlatformId] = useState("windows");
  const [emulatorId, setEmulatorId] = useState(emulators[0]?.id ?? "retroarch");
  const [coverPath, setCoverPath] = useState("");
  const [heroPath, setHeroPath] = useState("");
  const [logoPath, setLogoPath] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  if (!show) return null;

  const platforms = bootstrap?.platforms ?? [];

  const handlePickGameFile = async () => {
    const picked = await api.pickFile(mode === "pc" ? "executable" : "rom");
    if (picked) {
      setExeOrRom(picked);
      if (!title.trim()) {
        setTitle(titleFromPath(picked));
      }
      setError(null);
    }
  };

  const handlePickImage = async (setter: (v: string) => void) => {
    const picked = await api.pickFile("image");
    if (picked) setter(picked);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError("Enter a game title.");
      return;
    }
    if (!exeOrRom.trim()) {
      setError(mode === "pc" ? "Choose a game executable (.exe / .lnk)." : "Choose a ROM file.");
      return;
    }
    setSaving(true);
    setError(null);
    const args = argsText.trim() ? argsText.trim().split(/\s+/) : [];
    const created = await addCustomGame({
      title: title.trim(),
      platform_id: mode === "pc" ? "windows" : platformId,
      exe_or_rom_path: exeOrRom.trim(),
      args,
      working_dir: null,
      emulator_id: mode === "emulator" ? emulatorId : null,
      core_name: null,
      cover_path: coverPath.trim() || null,
      header_path: null,
      hero_path: heroPath.trim() || null,
      logo_path: logoPath.trim() || null,
    });
    setSaving(false);
    if (created) {
      setTitle("");
      setExeOrRom("");
      setArgsText("");
      setCoverPath("");
      setHeroPath("");
      setLogoPath("");
    }
  };

  return (
    <div
      data-testid="add-custom-game-modal"
      data-focus-scope="modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-6"
      onClick={() => setShowAddGame(false)}
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl bg-[#161d26] border border-white/15 rounded-[4px] shadow-2xl overflow-hidden"
      >
        <div className="px-7 py-5 border-b border-white/10 flex items-center justify-between bg-[#121821]">
          <div className="flex items-center gap-3">
            <Gamepad2 className="w-6 h-6 text-[#66c0f4]" />
            <div>
              <h2 className="text-lg font-extrabold text-white">Add Custom / Non-Steam Game</h2>
              <p className="text-xs text-[#8e98a6]">
                Add any PC executable, shortcut, or emulated ROM with optional artwork.
              </p>
            </div>
          </div>
          <button
            type="button"
            data-focusable="true"
            onClick={() => setShowAddGame(false)}
            aria-label="Close Add Custom Game"
            className="sbp-btn p-2 text-[#9aa3ae] hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-7 space-y-5 max-h-[75vh] overflow-y-auto mb-no-scrollbar">
          {/* Mode Switch: PC Game vs Emulated ROM */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              data-focusable="true"
              data-focus-default="true"
              data-focus-row="add-mode"
              onClick={() => {
                setMode("pc");
                setPlatformId("windows");
              }}
              className={`sbp-btn py-2.5 text-xs font-extrabold uppercase tracking-wider cursor-pointer ${
                mode === "pc"
                  ? "bg-white text-[#0e141b]"
                  : "bg-[#232b36] text-[#c7d0db] hover:bg-[#2d3745]"
              }`}
            >
              PC Game / Non-Steam (.exe)
            </button>
            <button
              type="button"
              data-focusable="true"
              data-focus-row="add-mode"
              onClick={() => {
                setMode("emulator");
                if (platformId === "windows") setPlatformId("snes");
              }}
              className={`sbp-btn py-2.5 text-xs font-extrabold uppercase tracking-wider cursor-pointer ${
                mode === "emulator"
                  ? "bg-white text-[#0e141b]"
                  : "bg-[#232b36] text-[#c7d0db] hover:bg-[#2d3745]"
              }`}
            >
              Emulated Console ROM
            </button>
          </div>

          {/* Executable / ROM Picker */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold uppercase tracking-wider text-[#9aa3ae]">
              {mode === "pc" ? "Executable / Shortcut Path" : "ROM / Disc File Path"}
            </label>
            <div className="flex gap-2.5">
              <input
                data-testid="add-game-path-input"
                value={exeOrRom}
                onChange={(e) => {
                  setExeOrRom(e.target.value);
                  if (!title.trim() && e.target.value.trim()) {
                    setTitle(titleFromPath(e.target.value));
                  }
                }}
                placeholder={
                  mode === "pc"
                    ? "C:\\Games\\MyGame\\Game.exe"
                    : "D:\\ROMs\\SNES\\Super Metroid (USA).sfc"
                }
                className="flex-1 px-3.5 py-2.5 bg-[#0e141b] border border-white/15 rounded-[3px] text-sm text-white focus:outline-none focus:border-[#1a9fff]"
              />
              <button
                type="button"
                data-focusable="true"
                data-testid="add-game-browse-btn"
                onClick={() => void handlePickGameFile()}
                className="sbp-btn px-4 py-2.5 bg-[#2a323e] hover:bg-[#36404f] text-xs font-bold text-white inline-flex items-center gap-2 cursor-pointer"
              >
                <FolderOpen className="w-4 h-4 text-[#66c0f4]" />
                <span>Browse...</span>
              </button>
            </div>
          </div>

          {/* Title */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold uppercase tracking-wider text-[#9aa3ae]">
              Game Title
            </label>
            <input
              data-testid="add-game-title-input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Hollow Knight"
              className="w-full px-3.5 py-2.5 bg-[#0e141b] border border-white/15 rounded-[3px] text-sm text-white focus:outline-none focus:border-[#1a9fff]"
            />
          </div>

          {mode === "pc" ? (
            <div className="space-y-1.5">
              <label className="text-xs font-bold uppercase tracking-wider text-[#9aa3ae]">
                Launch Options (Optional)
              </label>
              <input
                value={argsText}
                onChange={(e) => setArgsText(e.target.value)}
                placeholder="e.g. -fullscreen -skipintro"
                className="w-full px-3.5 py-2 bg-[#0e141b] border border-white/15 rounded-[3px] text-sm text-white focus:outline-none focus:border-[#1a9fff]"
              />
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs font-bold uppercase tracking-wider text-[#9aa3ae]">
                  Platform
                </label>
                <select
                  value={platformId}
                  onChange={(e) => setPlatformId(e.target.value)}
                  className="w-full px-3 py-2.5 bg-[#0e141b] border border-white/15 rounded-[3px] text-sm text-white"
                >
                  {platforms
                    .filter((p) => p.id !== "windows")
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-bold uppercase tracking-wider text-[#9aa3ae]">
                  Emulator
                </label>
                <select
                  value={emulatorId}
                  onChange={(e) => setEmulatorId(e.target.value)}
                  className="w-full px-3 py-2.5 bg-[#0e141b] border border-white/15 rounded-[3px] text-sm text-white"
                >
                  {emulators.map((emu) => (
                    <option key={emu.id} value={emu.id}>
                      {emu.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {/* Optional Custom Artwork */}
          <div className="pt-2 border-t border-white/10 space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#9aa3ae]">
              <ImageIcon className="w-4 h-4 text-[#66c0f4]" />
              <span>Custom Artwork (Optional)</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
              {(
                [
                  { label: "Cover Poster (2:3)", val: coverPath, set: setCoverPath },
                  { label: "Hero Banner", val: heroPath, set: setHeroPath },
                  { label: "Clear Logo", val: logoPath, set: setLogoPath },
                ] as const
              ).map((slot) => (
                <button
                  key={slot.label}
                  type="button"
                  data-focusable="true"
                  data-focus-row="add-art"
                  onClick={() => void handlePickImage(slot.set)}
                  className="sbp-btn p-3 bg-[#121821] hover:bg-[#1e2632] border border-white/10 text-left space-y-1 cursor-pointer"
                >
                  <div className="text-xs font-bold text-white">{slot.label}</div>
                  <div className="text-[11px] text-[#66c0f4] truncate">
                    {slot.val ? titleFromPath(slot.val) || "Image selected" : "Browse image..."}
                  </div>
                </button>
              ))}
            </div>
          </div>

          {error && (
            <div role="alert" className="text-xs font-bold text-rose-400">
              {error}
            </div>
          )}
        </div>

        <div className="px-7 py-4 border-t border-white/10 bg-[#121821] flex items-center justify-end gap-3">
          <button
            type="button"
            data-focusable="true"
            data-focus-row="add-footer"
            onClick={() => setShowAddGame(false)}
            className="sbp-btn px-5 py-2.5 bg-[#2a323e] hover:bg-[#36404f] text-xs font-bold text-white cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            data-focusable="true"
            data-focus-row="add-footer"
            data-testid="add-game-submit-btn"
            className="sbp-play-btn px-6 py-2.5 text-xs font-extrabold uppercase tracking-wider inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
          >
            <Plus className="w-4 h-4" />
            <span>{saving ? "Adding..." : "Add to Library"}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
