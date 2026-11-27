import { useState } from "react";
import { ArrowLeft, Cpu, FolderOpen, KeyRound, Lock, ShieldCheck } from "lucide-react";
import type { SecretKey } from "../bindings";
import { api } from "../ipc/client";
import { useMegaBoxStore } from "../store/useMegaBoxStore";

export function SettingsView() {
  const bootstrap = useMegaBoxStore((s) => s.bootstrap);
  const scrapers = useMegaBoxStore((s) => s.scrapers);
  const emulators = useMegaBoxStore((s) => s.emulators);
  const closeSettings = useMegaBoxStore((s) => s.closeSettings);
  const saveConfig = useMegaBoxStore((s) => s.saveConfig);
  const saveScraperSecret = useMegaBoxStore((s) => s.saveScraperSecret);
  const clearScraperSecret = useMegaBoxStore((s) => s.clearScraperSecret);
  const saveEmulator = useMegaBoxStore((s) => s.saveEmulator);
  const openPinModal = useMegaBoxStore((s) => s.openPinModal);

  const [mediaRoot, setMediaRoot] = useState(bootstrap?.config.media_root ?? "");
  const [steamOverride, setSteamOverride] = useState(bootstrap?.config.steam_root_override ?? "");
  const [secretInputs, setSecretInputs] = useState<Partial<Record<SecretKey, string>>>({});

  if (!bootstrap) return null;

  const browseFolder = async (setter: (v: string) => void) => {
    const picked = await api.pickFile("folder");
    if (picked) setter(picked);
  };

  return (
    <div
      data-testid="settings-view"
      data-focus-scope="modal"
      className="fixed inset-0 z-40 bg-[#0e141b] overflow-y-auto mb-no-scrollbar px-12 py-8"
    >
      <div className="max-w-5xl mx-auto space-y-7 pb-12">
        <div className="flex items-center justify-between border-b border-white/10 pb-5">
          <div className="flex items-center gap-4">
            <button
              type="button"
              data-focusable="true"
              data-focus-default="true"
              onClick={closeSettings}
              className="sbp-btn p-2.5 bg-[#232b36] hover:bg-[#2d3745] text-white cursor-pointer"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div>
              <h1 className="text-2xl font-extrabold text-white">Settings</h1>
              <p className="text-xs text-[#8e98a6]">
                Data Dir: {bootstrap.paths.data_dir}{" "}
                {bootstrap.paths.portable ? "(Portable Mode)" : "(Standard)"}
              </p>
            </div>
          </div>
          <button
            type="button"
            data-focusable="true"
            onClick={() => openPinModal({ mode: "set", reason: "Update 4-symbol Kiosk PIN" })}
            className="sbp-btn px-4 py-2.5 bg-[#232b36] hover:bg-[#2d3745] text-white inline-flex items-center gap-2 text-xs font-bold cursor-pointer"
          >
            <Lock className="w-4 h-4 text-[#66c0f4]" />
            <span>
              {bootstrap.kiosk.pin_configured ? "Change Kiosk PIN" : "Configure Kiosk PIN"}
            </span>
          </button>
        </div>

        {/* Paths & Startup */}
        <section className="bg-[#161c24] border border-white/10 rounded-[4px] p-6 space-y-5">
          <div className="flex items-center gap-2 font-extrabold text-sm uppercase tracking-wider text-[#9aa3ae]">
            <FolderOpen className="w-4 h-4 text-[#66c0f4]" />
            <span>Library Paths &amp; Windows Integration</span>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-[#c7d0db]">Custom Artwork / Media Root</label>
            <div className="flex gap-2.5">
              <input
                value={mediaRoot}
                onChange={(e) => setMediaRoot(e.target.value)}
                placeholder={bootstrap.paths.default_media_root}
                className="flex-1 px-3.5 py-2 rounded-[3px] bg-[#0e141b] border border-white/15 text-sm text-white"
              />
              <button
                type="button"
                data-focusable="true"
                onClick={() => void browseFolder(setMediaRoot)}
                className="sbp-btn px-3.5 py-2 bg-[#232b36] text-white text-xs font-bold cursor-pointer"
              >
                Browse
              </button>
              <button
                type="button"
                data-focusable="true"
                onClick={() => void saveConfig({ media_root: mediaRoot.trim() || null })}
                className="sbp-play-btn px-4 py-2 text-xs font-extrabold cursor-pointer"
              >
                Save
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-[#c7d0db]">
              Steam Install Folder Override (Optional — auto-detected from Windows Registry)
            </label>
            <div className="flex gap-2.5">
              <input
                value={steamOverride}
                onChange={(e) => setSteamOverride(e.target.value)}
                placeholder="C:\\Program Files (x86)\\Steam"
                className="flex-1 px-3.5 py-2 rounded-[3px] bg-[#0e141b] border border-white/15 text-sm text-white"
              />
              <button
                type="button"
                data-focusable="true"
                onClick={() => void browseFolder(setSteamOverride)}
                className="sbp-btn px-3.5 py-2 bg-[#232b36] text-white text-xs font-bold cursor-pointer"
              >
                Browse
              </button>
              <button
                type="button"
                data-focusable="true"
                onClick={() =>
                  void saveConfig({ steam_root_override: steamOverride.trim() || null })
                }
                className="sbp-play-btn px-4 py-2 text-xs font-extrabold cursor-pointer"
              >
                Save
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-6 pt-1 text-sm text-[#d4dce6]">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={bootstrap.config.launch_on_startup}
                onChange={(e) => void saveConfig({ launch_on_startup: e.target.checked })}
              />
              <span>Launch MegaBox on Windows Startup (HKCU Run)</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={bootstrap.config.guide_chord_enabled}
                onChange={(e) => void saveConfig({ guide_chord_enabled: e.target.checked })}
              />
              <span>Enable Guide-button Refocus Chord</span>
            </label>
          </div>
        </section>

        {/* Emulator Profiles */}
        <section className="bg-[#161c24] border border-white/10 rounded-[4px] p-6 space-y-4">
          <div className="flex items-center gap-2 font-extrabold text-sm uppercase tracking-wider text-[#9aa3ae]">
            <Cpu className="w-4 h-4 text-[#66c0f4]" />
            <span>Emulator Profiles ({emulators.length})</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {emulators.map((emu) => (
              <div
                key={emu.id}
                className="p-4 rounded-[3px] bg-[#121821] border border-white/8 space-y-2 text-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-sm text-white">{emu.name}</span>
                  <span className="inline-flex items-center gap-1 text-[#8e98a6]">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    {emu.kind}
                  </span>
                </div>
                <div className="text-[#9aa3ae] truncate">
                  Exe: {emu.executable_path ?? "Not configured"}
                </div>
                <div className="flex items-center justify-between gap-2 pt-1">
                  <span className="text-[#6f7885] truncate">Args: {emu.default_args}</span>
                  <button
                    type="button"
                    data-focusable="true"
                    onClick={async () => {
                      const picked = await api.pickFile("executable");
                      if (picked) {
                        await saveEmulator({ ...emu, executable_path: picked });
                      }
                    }}
                    className="sbp-btn px-2.5 py-1 bg-[#232b36] hover:bg-[#303a48] text-white font-bold shrink-0 cursor-pointer"
                  >
                    Set .exe
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* BYO-Key Scrapers (Windows Credential Manager) */}
        <section className="bg-[#161c24] border border-white/10 rounded-[4px] p-6 space-y-4">
          <div className="flex items-center gap-2 font-extrabold text-sm uppercase tracking-wider text-[#9aa3ae]">
            <KeyRound className="w-4 h-4 text-[#66c0f4]" />
            <span>Optional BYO-Key Artwork Scrapers (Windows Credential Manager)</span>
          </div>
          <p className="text-xs text-[#8e98a6]">
            Zero embedded API keys. Optional scraper credentials live strictly in Windows
            Credential Manager and are never saved to plaintext config files.
          </p>
          <div className="space-y-3">
            {scrapers.map((prov) => (
              <div
                key={prov.id}
                className="p-4 rounded-[3px] bg-[#121821] border border-white/8 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <div className="font-bold text-sm text-white">{prov.name}</div>
                  <span
                    className={`text-[11px] font-bold px-2.5 py-0.5 rounded-[2px] ${
                      prov.status.state === "ready"
                        ? "bg-emerald-500/20 text-emerald-300"
                        : "bg-white/8 text-[#8e98a6]"
                    }`}
                  >
                    {prov.status.state === "ready" ? "Ready" : "Not Configured"}
                  </span>
                </div>
                {prov.required_keys.length > 0 && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    {prov.required_keys.map((sk) => (
                      <div key={sk} className="flex gap-2">
                        <input
                          type="password"
                          placeholder={sk}
                          value={secretInputs[sk] ?? ""}
                          onChange={(e) =>
                            setSecretInputs((prev) => ({ ...prev, [sk]: e.target.value }))
                          }
                          className="flex-1 px-3 py-1.5 rounded-[3px] bg-[#0e141b] border border-white/15 text-xs text-white"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const val = secretInputs[sk] ?? "";
                            if (val.trim()) {
                              void saveScraperSecret(sk, val.trim());
                              setSecretInputs((prev) => ({ ...prev, [sk]: "" }));
                            }
                          }}
                          className="sbp-btn px-3 py-1.5 bg-[#1a9fff]/20 text-[#66c0f4] text-xs font-bold cursor-pointer"
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => void clearScraperSecret(sk)}
                          className="sbp-btn px-2.5 py-1.5 bg-[#232b36] hover:bg-rose-500/20 text-xs text-white cursor-pointer"
                        >
                          Clear
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
