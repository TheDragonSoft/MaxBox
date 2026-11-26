import { useState } from "react";
import { ArrowLeft, Cpu, FolderOpen, KeyRound, Lock, ShieldCheck } from "lucide-react";
import type { SecretKey } from "../bindings";
import { useMegaBoxStore } from "../store/useMegaBoxStore";

export function SettingsView() {
  const bootstrap = useMegaBoxStore((s) => s.bootstrap);
  const scrapers = useMegaBoxStore((s) => s.scrapers);
  const emulators = useMegaBoxStore((s) => s.emulators);
  const closeSettings = useMegaBoxStore((s) => s.closeSettings);
  const saveConfig = useMegaBoxStore((s) => s.saveConfig);
  const saveScraperSecret = useMegaBoxStore((s) => s.saveScraperSecret);
  const clearScraperSecret = useMegaBoxStore((s) => s.clearScraperSecret);
  const openPinModal = useMegaBoxStore((s) => s.openPinModal);

  const [mediaRoot, setMediaRoot] = useState(bootstrap?.config.media_root ?? "");
  const [secretInputs, setSecretInputs] = useState<Partial<Record<SecretKey, string>>>({});

  if (!bootstrap) return null;

  return (
    <div
      data-testid="settings-view"
      className="fixed inset-0 z-40 bg-[var(--mb-bg)] overflow-y-auto mb-no-scrollbar px-10 py-8"
    >
      <div className="max-w-5xl mx-auto space-y-8">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={closeSettings}
              className="p-2.5 rounded-xl bg-white/8 hover:bg-white/15 cursor-pointer"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div>
              <h1 className="text-3xl font-black">Settings</h1>
              <p className="text-xs text-[var(--mb-text-muted)]">
                Data Dir: {bootstrap.paths.data_dir}{" "}
                {bootstrap.paths.portable ? "(Portable Mode)" : "(Standard)"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => openPinModal({ mode: "set", reason: "Update 4-symbol Kiosk PIN" })}
            className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 inline-flex items-center gap-2 text-xs font-semibold cursor-pointer"
          >
            <Lock className="w-4 h-4 text-[var(--mb-accent)]" />
            <span>
              {bootstrap.kiosk.pin_configured ? "Change Kiosk PIN" : "Configure Kiosk PIN"}
            </span>
          </button>
        </div>

        {/* Media Root & HTPC toggles */}
        <section className="mb-panel p-6 space-y-4">
          <div className="flex items-center gap-2 font-bold text-base">
            <FolderOpen className="w-5 h-5 text-[var(--mb-accent)]" />
            <span>Media Root &amp; HTPC Startup</span>
          </div>
          <div className="flex gap-3">
            <input
              value={mediaRoot}
              onChange={(e) => setMediaRoot(e.target.value)}
              placeholder={bootstrap.paths.default_media_root}
              className="flex-1 px-4 py-2.5 rounded-xl bg-black/40 border border-[var(--mb-border)] text-sm"
            />
            <button
              type="button"
              onClick={() => void saveConfig({ media_root: mediaRoot.trim() || null })}
              className="px-5 py-2.5 rounded-xl bg-[var(--mb-accent)] text-slate-950 font-bold text-sm cursor-pointer"
            >
              Save Path
            </button>
          </div>
          <div className="flex flex-wrap gap-6 text-sm">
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

        {/* BYO-Key Scrapers (Windows Credential Manager) */}
        <section className="mb-panel p-6 space-y-4">
          <div className="flex items-center gap-2 font-bold text-base">
            <KeyRound className="w-5 h-5 text-[var(--mb-accent)]" />
            <span>Scrapers &amp; BYO API Credentials (Windows Credential Manager)</span>
          </div>
          <p className="text-xs text-[var(--mb-text-muted)]">
            Zero embedded keys (ADR-0002). External API secrets are stored exclusively in Windows
            Credential Manager and never written to TOML or git.
          </p>
          <div className="space-y-3">
            {scrapers.map((prov) => (
              <div
                key={prov.id}
                className="p-4 rounded-xl bg-white/4 border border-[var(--mb-border)] space-y-3"
              >
                <div className="flex items-center justify-between">
                  <div className="font-semibold text-sm">{prov.name}</div>
                  <span
                    className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                      prov.status.state === "ready"
                        ? "bg-emerald-500/20 text-emerald-300"
                        : "bg-white/10 text-[var(--mb-text-muted)]"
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
                          className="flex-1 px-3 py-1.5 rounded-lg bg-black/40 border border-[var(--mb-border)] text-xs"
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
                          className="px-3 py-1.5 rounded-lg bg-[var(--mb-accent-soft)] text-[var(--mb-accent)] text-xs font-semibold cursor-pointer"
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => void clearScraperSecret(sk)}
                          className="px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-rose-500/20 text-xs cursor-pointer"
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

        {/* Emulator Profiles */}
        <section className="mb-panel p-6 space-y-4">
          <div className="flex items-center gap-2 font-bold text-base">
            <Cpu className="w-5 h-5 text-[var(--mb-accent)]" />
            <span>Emulator Profiles ({emulators.length})</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {emulators.map((emu) => (
              <div
                key={emu.id}
                className="p-3.5 rounded-xl bg-white/4 border border-[var(--mb-border)] space-y-1 text-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-sm">{emu.name}</span>
                  <span className="inline-flex items-center gap-1 text-[var(--mb-text-muted)]">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    {emu.kind}
                  </span>
                </div>
                <div className="text-[var(--mb-text-muted)] truncate">
                  Exe: {emu.executable_path ?? "Not configured"}
                </div>
                <div className="text-[var(--mb-text-muted)] truncate">Args: {emu.default_args}</div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
