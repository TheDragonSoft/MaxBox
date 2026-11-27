import { useState } from "react";
import { CheckCircle2, FolderOpen, Gamepad2, Play } from "lucide-react";
import { api } from "../ipc/client";
import { useMegaBoxStore } from "../store/useMegaBoxStore";

export function OnboardingWizard() {
  const bootstrap = useMegaBoxStore((s) => s.bootstrap);
  const completeOnboarding = useMegaBoxStore((s) => s.completeOnboarding);

  const [mediaRoot, setMediaRoot] = useState(bootstrap?.config.media_root ?? "");

  if (!bootstrap) return null;

  const browseFolder = async () => {
    const picked = await api.pickFile("folder");
    if (picked) setMediaRoot(picked);
  };

  return (
    <div
      data-testid="onboarding-wizard"
      data-focus-scope="modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-lg p-8"
    >
      <div className="w-full max-w-xl bg-[#161d26] border border-white/15 rounded-[4px] p-8 space-y-6 shadow-2xl">
        <div className="flex items-center gap-3.5">
          <Gamepad2 className="w-9 h-9 text-[#1a9fff]" />
          <div>
            <h1 className="text-2xl font-extrabold text-white">Welcome to MegaBox</h1>
            <p className="text-xs text-[#9aa3ae]">
              Open-source Steam Big Picture style launcher for PC &amp; custom games
            </p>
          </div>
        </div>

        <div className="space-y-2.5 text-sm text-[#d4dce6]">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-[#59bf40] shrink-0" />
            <span>Auto-detects installed Steam, Epic, GOG &amp; Xbox games with real cover art</span>
          </div>
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-[#59bf40] shrink-0" />
            <span>Full Xbox, PlayStation, Nintendo &amp; keyboard 10-foot navigation</span>
          </div>
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-[#59bf40] shrink-0" />
            <span>Add any custom PC executable, shortcut, or ROM with custom artwork</span>
          </div>
        </div>

        <div className="space-y-1.5 pt-2 border-t border-white/10">
          <label className="text-xs font-bold uppercase tracking-wider text-[#8e98a6]">
            Custom Artwork Storage Folder (Optional)
          </label>
          <div className="flex gap-2">
            <input
              value={mediaRoot}
              onChange={(e) => setMediaRoot(e.target.value)}
              placeholder={bootstrap.paths.default_media_root}
              className="flex-1 px-3.5 py-2.5 rounded-[3px] bg-[#0e141b] border border-white/15 text-sm text-white"
            />
            <button
              type="button"
              data-focusable="true"
              onClick={() => void browseFolder()}
              className="sbp-btn px-3.5 py-2.5 bg-[#2a323e] hover:bg-[#36404f] text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer"
            >
              <FolderOpen className="w-4 h-4 text-[#66c0f4]" />
              <span>Browse</span>
            </button>
          </div>
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="button"
            data-focusable="true"
            data-focus-default="true"
            onClick={() => void completeOnboarding(mediaRoot.trim() || null)}
            className="sbp-play-btn px-7 py-3 font-extrabold text-sm inline-flex items-center gap-2 uppercase tracking-wider cursor-pointer"
          >
            <Play className="w-4 h-4 fill-white" />
            <span>Scan Games &amp; Start</span>
          </button>
        </div>
      </div>
    </div>
  );
}
