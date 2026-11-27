/**
 * "Add Custom Game" modal: pick an executable/ROM (optionally via an
 * emulator profile), attach optional artwork and file it into the library.
 */
import React from "react";
import { api } from "../ipc/client";
import type { EmulatorProfile_Serialize } from "../bindings";
import { useMegaBoxStore } from "../store/useMegaBoxStore";
import { BpButton, BpSelect, Modal, SettingsRow } from "./kit";
import { Icon } from "./icons";

const TEXT_INPUT =
  "bp-focusable bp-focus-square h-12 w-full rounded-md bg-[#2c3540] px-4 text-[15px] font-semibold text-bp-text placeholder:text-bp-faint";

function basenameSansExtension(path: string): string {
  const base = path.split(/[\\/]/).pop() ?? path;
  const dot = base.lastIndexOf(".");
  const name = dot > 0 ? base.slice(0, dot) : base;
  return name.replace(/[_]+/g, " ").trim();
}

export default function AddCustomGameModal() {
  const open = useMegaBoxStore((s) => s.overlays.addGame);
  const boot = useMegaBoxStore((s) => s.boot);
  const closeOverlay = useMegaBoxStore((s) => s.closeOverlay);
  const navigate = useMegaBoxStore((s) => s.navigate);
  const showToast = useMegaBoxStore((s) => s.showToast);
  const refreshRecentCards = useMegaBoxStore((s) => s.refreshRecentCards);

  const [title, setTitle] = React.useState("");
  const [platformId, setPlatformId] = React.useState("");
  const [exePath, setExePath] = React.useState<string | null>(null);
  const [emulators, setEmulators] = React.useState<EmulatorProfile_Serialize[]>([]);
  const [emulatorId, setEmulatorId] = React.useState("");
  const [coreName, setCoreName] = React.useState("");
  const [coverPath, setCoverPath] = React.useState<string | null>(null);
  const [heroPath, setHeroPath] = React.useState<string | null>(null);
  const [logoPath, setLogoPath] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);

  const platforms = boot?.platforms ?? [];
  const effectivePlatformId = platformId || platforms[0]?.id || "";

  React.useEffect(() => {
    if (!open) return;
    setTitle("");
    setPlatformId("");
    setExePath(null);
    setEmulatorId("");
    setCoreName("");
    setCoverPath(null);
    setHeroPath(null);
    setLogoPath(null);
    setBusy(false);
    void api
      .listEmulators()
      .then(setEmulators)
      .catch((err: unknown) => {
        setEmulators([]);
        showToast(err instanceof Error ? err.message : String(err), "error");
      });
  }, [open, showToast]);

  if (!open) return null;

  const browseExecutable = async () => {
    try {
      const path = await api.pickFile("executable");
      if (!path) return;
      setExePath(path);
      if (!title.trim()) setTitle(basenameSansExtension(path));
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), "error");
    }
  };

  const pickArtwork = async (setPath: (path: string | null) => void) => {
    try {
      const path = await api.pickFile("image");
      if (path) setPath(path);
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), "error");
    }
  };

  const artworkButton = (
    label: string,
    testId: string,
    chosen: boolean,
    onPick: () => void,
  ) => (
    <BpButton testId={testId} onClick={onPick} className="px-4 py-2 text-[14px]">
      <span className="flex items-center gap-2">
        {chosen ? <Icon name="check" size={16} className="text-bp-green" /> : null}
        {label}
      </span>
    </BpButton>
  );

  const submit = async () => {
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      showToast("Enter a game title first", "error");
      return;
    }
    if (!exePath || !exePath.trim()) {
      showToast("Choose an executable or ROM first", "error");
      return;
    }
    if (!effectivePlatformId) {
      showToast("Choose a platform first", "error");
      return;
    }
    setBusy(true);
    try {
      const newGame = await api.addCustomGame({
        title: trimmedTitle,
        platform_id: effectivePlatformId,
        exe_or_rom_path: exePath,
        args: [],
        working_dir: null,
        emulator_id: emulatorId || null,
        core_name: coreName.trim() || null,
        cover_path: coverPath,
        header_path: null,
        hero_path: heroPath,
        logo_path: logoPath,
      });
      showToast(`Added "${trimmedTitle}" to Library`, "success");
      navigate("details", newGame.game.id);
      await refreshRecentCards();
      closeOverlay("addGame");
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal testId="add-custom-game-modal" widthClass="w-[760px]" onClose={() => closeOverlay("addGame")}>
      <h2 className="text-[22px] font-bold tracking-wide text-bp-text">ADD CUSTOM GAME</h2>

      <div className="mt-5">
        <SettingsRow title="Title" description="The name shown across the library and cover wall.">
          <input
            type="text"
            data-testid="add-game-title-input"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Game title"
            className={`${TEXT_INPUT} w-[420px]`}
          />
        </SettingsRow>

        <SettingsRow title="Platform" description="Which system this game runs on.">
          <BpSelect
            testId="add-game-platform-select"
            value={effectivePlatformId}
            onChange={setPlatformId}
            className="w-[300px]"
            options={platforms.map((p) => ({ value: p.id, label: p.name }))}
          />
        </SettingsRow>

        <SettingsRow
          title="Executable / ROM"
          description={exePath ?? "No file chosen yet."}
        >
          <BpButton testId="add-game-browse-btn" onClick={() => void browseExecutable()}>
            BROWSE EXECUTABLE / ROM
          </BpButton>
        </SettingsRow>

        <SettingsRow
          title="Emulator"
          description="Optional — leave on None for native PC executables."
        >
          <BpSelect
            testId="add-game-emulator-select"
            value={emulatorId}
            onChange={setEmulatorId}
            className="w-[300px]"
            options={[
              { value: "", label: "None — native executable" },
              ...emulators.map((e) => ({ value: e.id, label: e.name })),
            ]}
          />
        </SettingsRow>

        {emulatorId ? (
          <SettingsRow title="Core name" description="Optional libretro core, e.g. snes9x_libretro.">
            <input
              type="text"
              data-testid="add-game-core-input"
              value={coreName}
              onChange={(e) => setCoreName(e.target.value)}
              placeholder="Core name"
              className={`${TEXT_INPUT} w-[300px]`}
            />
          </SettingsRow>
        ) : null}

        <SettingsRow title="Artwork" description="Optional cover, hero and logo images.">
          {artworkButton("COVER", "add-game-cover-btn", coverPath !== null, () => void pickArtwork(setCoverPath))}
          {artworkButton("HERO", "add-game-hero-btn", heroPath !== null, () => void pickArtwork(setHeroPath))}
          {artworkButton("LOGO", "add-game-logo-btn", logoPath !== null, () => void pickArtwork(setLogoPath))}
        </SettingsRow>
      </div>

      <div className="mt-4 flex items-center justify-end gap-3">
        <BpButton tone="ghost" onClick={() => closeOverlay("addGame")} disabled={busy} testId="add-game-cancel-btn">
          CANCEL
        </BpButton>
        <BpButton tone="blue" onClick={() => void submit()} disabled={busy} testId="add-game-submit-btn">
          SUBMIT
        </BpButton>
      </div>
    </Modal>
  );
}
