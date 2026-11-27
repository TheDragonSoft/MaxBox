/**
 * First-run onboarding: theme, media root, storefront detection & scan.
 */
import React from "react";
import { api } from "../ipc/client";
import type { DetectedStorefronts } from "../bindings";
import { useMegaBoxStore } from "../store/useMegaBoxStore";
import { BpButton, BpSelect } from "../components/kit";
import { Icon } from "../components/icons";
import { focusFirstIn } from "../input/focus";

export default function OnboardingWizard() {
  const boot = useMegaBoxStore((s) => s.boot);
  const refreshConfig = useMegaBoxStore((s) => s.refreshConfig);
  const navigate = useMegaBoxStore((s) => s.navigate);
  const showToast = useMegaBoxStore((s) => s.showToast);

  const [step, setStep] = React.useState(0);
  const [theme, setTheme] = React.useState("steam-dark");
  const [mediaRoot, setMediaRoot] = React.useState<string | null>(null);
  const [storefronts, setStorefronts] = React.useState<DetectedStorefronts | null>(null);
  const [scanSummary, setScanSummary] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);

  const themes = boot?.themes?.length ? boot.themes : [{ id: "steam-dark", name: "MegaBox Dark" }];

  React.useEffect(() => {
    const raf = requestAnimationFrame(() => focusFirstIn());
    return () => cancelAnimationFrame(raf);
  }, [step]);

  const finish = async () => {
    setBusy(true);
    try {
      await api.completeOnboarding(theme, mediaRoot);
      await refreshConfig();
      navigate("home");
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      data-testid="onboarding-view"
      data-focus-scope="true"
      className="bp-vignette h-full overflow-y-auto bp-scroll"
    >
      <div className="mx-auto max-w-[900px] py-16">
        <div className="mb-10 flex justify-center gap-2">
          {[0, 1, 2].map((i) => (
            <span
              key={i}
              className={i === step ? "h-2.5 w-10 rounded-full bg-bp-blue" : "h-2.5 w-10 rounded-full bg-bp-line"}
            />
          ))}
        </div>

        {step === 0 ? (
          <section className="text-center">
            <h1 className="text-[40px] font-black text-bp-text">Welcome to MegaBox</h1>
            <p className="mx-auto mt-3 max-w-[560px] text-[16px] text-bp-dim">
              Your entire game library, on the big screen — Steam, Epic, GOG, Xbox and emulated consoles in one
              controller-first interface.
            </p>
            <div className="mx-auto mt-8 max-w-[420px] text-left">
              <div className="pb-2 text-[14px] font-bold bp-caps text-bp-faint">Theme</div>
              <BpSelect
                testId="onboarding-theme-select"
                value={theme}
                onChange={setTheme}
                options={themes.map((t) => ({ value: t.id, label: t.name }))}
              />
            </div>
            <div className="mt-10">
              <BpButton tone="light" testId="onboarding-next-btn" onClick={() => setStep(1)}>
                GET STARTED
              </BpButton>
            </div>
          </section>
        ) : null}

        {step === 1 ? (
          <section className="text-center">
            <h1 className="text-[32px] font-black text-bp-text">Media Library</h1>
            <p className="mx-auto mt-3 max-w-[560px] text-[16px] text-bp-dim">
              Choose where MegaBox stores artwork, videos and scraped media.
            </p>
            <div className="mx-auto mt-8 max-w-[640px] rounded-lg bg-bp-panel px-8 py-6 text-left">
              <div className="text-[14px] font-bold bp-caps text-bp-faint">Media root</div>
              <div className="mt-2 truncate text-[15px] font-semibold text-bp-text">
                {mediaRoot ?? boot?.paths.default_media_root ?? "Default location"}
              </div>
              <div className="mt-4 flex gap-3">
                <BpButton
                  testId="onboarding-browse-folder-btn"
                  icon="folder"
                  onClick={() => {
                    void api
                      .pickFile("folder")
                      .then((path) => {
                        if (path) setMediaRoot(path);
                      })
                      .catch((err: unknown) => showToast(err instanceof Error ? err.message : String(err), "error"));
                  }}
                >
                  CHOOSE FOLDER
                </BpButton>
                <BpButton testId="onboarding-default-folder-btn" onClick={() => setMediaRoot(null)}>
                  USE DEFAULT LOCATION
                </BpButton>
              </div>
            </div>
            <div className="mt-10 flex justify-center gap-3">
              <BpButton onClick={() => setStep(0)}>BACK</BpButton>
              <BpButton tone="light" testId="onboarding-continue-btn" onClick={() => setStep(2)}>
                CONTINUE
              </BpButton>
            </div>
          </section>
        ) : null}

        {step === 2 ? (
          <section className="text-center">
            <h1 className="text-[32px] font-black text-bp-text">Find Your Games</h1>
            <p className="mx-auto mt-3 max-w-[560px] text-[16px] text-bp-dim">
              MegaBox detects installed storefronts and ROM folders with zero logins.
            </p>
            <div className="mx-auto mt-8 max-w-[640px] rounded-lg bg-bp-panel px-8 py-6 text-left">
              <BpButton
                testId="onboarding-detect-btn"
                icon="search"
                onClick={() => {
                  void api
                    .detectStorefronts()
                    .then((result) => {
                      setStorefronts(result);
                      showToast("Storefront scan complete", "success");
                    })
                    .catch((err: unknown) => showToast(err instanceof Error ? err.message : String(err), "error"));
                }}
              >
                DETECT STOREFRONTS
              </BpButton>
              {storefronts ? (
                <ul className="mt-4 space-y-2 text-[15px] text-bp-dim">
                  <li className="flex items-center gap-2">
                    <Icon name="check" size={16} className="text-bp-green" />
                    {storefronts.steam_roots.length} Steam root{storefronts.steam_roots.length === 1 ? "" : "s"} found
                  </li>
                  <li className="flex items-center gap-2">
                    <Icon name={storefronts.epic_detected ? "check" : "close"} size={16} className={storefronts.epic_detected ? "text-bp-green" : "text-bp-faint"} />
                    Epic Games {storefronts.epic_detected ? "detected" : "not found"}
                  </li>
                  <li className="flex items-center gap-2">
                    <Icon name={storefronts.gog_detected ? "check" : "close"} size={16} className={storefronts.gog_detected ? "text-bp-green" : "text-bp-faint"} />
                    GOG {storefronts.gog_detected ? "detected" : "not found"}
                  </li>
                </ul>
              ) : null}
              <div className="mt-4">
                <BpButton
                  testId="onboarding-scan-btn"
                  icon="refresh"
                  disabled={busy}
                  onClick={() => {
                    setBusy(true);
                    void api
                      .scanLibrary()
                      .then((report) => {
                        setScanSummary(
                          `${report.games_added} games added · ${report.games_updated} updated · ${report.targets_linked} launch targets linked`,
                        );
                      })
                      .catch((err: unknown) => showToast(err instanceof Error ? err.message : String(err), "error"))
                      .finally(() => setBusy(false));
                  }}
                >
                  SCAN NOW
                </BpButton>
                {scanSummary ? <div className="mt-3 text-[15px] text-bp-green">{scanSummary}</div> : null}
              </div>
            </div>
            <div className="mt-10 flex justify-center gap-3">
              <BpButton onClick={() => setStep(1)}>BACK</BpButton>
              <BpButton tone="light" testId="onboarding-finish-btn" disabled={busy} onClick={() => void finish()}>
                FINISH
              </BpButton>
            </div>
          </section>
        ) : null}
      </div>
    </div>
  );
}
