import { Box, Gamepad2 } from "lucide-react";
import { useMegaBoxStore } from "../store/useMegaBoxStore";

export function PlatformWheelView() {
  const platforms = useMegaBoxStore((s) => s.bootstrap?.platforms ?? []);
  const openPlatform = useMegaBoxStore((s) => s.openPlatform);

  return (
    <div
      data-testid="platform-wheel-view"
      className="h-full overflow-y-auto mb-no-scrollbar px-10 py-6 space-y-6"
    >
      <div>
        <h1 className="text-3xl font-black tracking-tight">Platforms</h1>
        <p className="text-sm text-[var(--mb-text-muted)] mt-1">
          Select a PC or retro console platform to open Big Box Wheel, Cover Wall, or Split List.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
        {platforms.map((plat) => (
          <button
            key={plat.id}
            type="button"
            data-testid={`platform-card-${plat.id}`}
            onClick={() => void openPlatform(plat.id)}
            className="mb-panel p-6 text-left hover:border-[var(--mb-accent)] hover:scale-[1.02] transition-all cursor-pointer group space-y-4"
          >
            <div className="flex items-center justify-between">
              <div className="w-11 h-11 rounded-xl bg-[var(--mb-accent-soft)] text-[var(--mb-accent)] flex items-center justify-center">
                <Gamepad2 className="w-6 h-6" />
              </div>
              <span className="inline-flex items-center gap-1 text-[11px] text-[var(--mb-text-muted)] bg-white/5 px-2.5 py-1 rounded-full">
                <Box className="w-3 h-3" />
                {plat.box_profile.replace(/_/g, " ")}
              </span>
            </div>
            <div>
              <div className="text-lg font-bold group-hover:text-[var(--mb-accent)] transition-colors">
                {plat.name}
              </div>
              <div className="text-xs text-[var(--mb-text-muted)] mt-1">
                {plat.default_emulator_id
                  ? `Emulator: ${plat.default_emulator_id}`
                  : "Native PC Storefronts & Standalone"}
              </div>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}
