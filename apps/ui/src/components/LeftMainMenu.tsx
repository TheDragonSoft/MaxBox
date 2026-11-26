import { Compass, Gamepad2, Home, Library, RefreshCw, Settings, Sparkles, X } from "lucide-react";
import { useMegaBoxStore } from "../store/useMegaBoxStore";

export function LeftMainMenu() {
  const show = useMegaBoxStore((s) => s.showLeftMenu);
  const activeTab = useMegaBoxStore((s) => s.activeTab);
  const bootstrap = useMegaBoxStore((s) => s.bootstrap);
  const setShowLeftMenu = useMegaBoxStore((s) => s.setShowLeftMenu);
  const setTab = useMegaBoxStore((s) => s.setTab);
  const scanLibrary = useMegaBoxStore((s) => s.scanLibrary);
  const openSettings = useMegaBoxStore((s) => s.openSettings);
  const setShowOnboarding = useMegaBoxStore((s) => s.setShowOnboarding);

  if (!show) return null;

  return (
    <div
      data-testid="left-main-menu"
      className="fixed inset-0 z-40 flex bg-black/60 backdrop-blur-sm"
      onClick={() => setShowLeftMenu(false)}
    >
      <aside
        className="w-80 h-full mb-panel-elevated rounded-none border-y-0 border-l-0 p-6 flex flex-col justify-between shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div>
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-2.5">
              <Gamepad2 className="w-6 h-6 text-[var(--mb-accent)]" />
              <span className="text-xl font-extrabold tracking-tight">MegaBox</span>
            </div>
            <button
              type="button"
              onClick={() => setShowLeftMenu(false)}
              aria-label="Close main menu"
              className="p-2 rounded-lg hover:bg-white/10 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <nav className="space-y-2">
            {[
              { id: "home" as const, label: "Home Hub", icon: Home },
              { id: "platforms" as const, label: "Platforms", icon: Compass },
              { id: "library" as const, label: "All Library", icon: Library },
            ].map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`w-full flex items-center gap-3 px-4 py-3.5 rounded-xl font-semibold transition-all cursor-pointer ${
                    active
                      ? "bg-[var(--mb-accent-soft)] text-[var(--mb-accent)] border border-[var(--mb-accent)]"
                      : "hover:bg-white/8 text-[var(--mb-text)] border border-transparent"
                  }`}
                >
                  <Icon className="w-5 h-5" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="border-t border-[var(--mb-border)] my-5" />

          <div className="space-y-2">
            <button
              type="button"
              onClick={() => {
                setShowLeftMenu(false);
                void scanLibrary();
              }}
              className="w-full flex items-center gap-3 px-4 py-3 rounded-xl hover:bg-white/8 font-medium cursor-pointer"
            >
              <RefreshCw className="w-5 h-5 text-[var(--mb-accent)]" />
              <span>Scan Storefronts &amp; ROMs</span>
            </button>

            <button
              type="button"
              data-testid="menu-open-settings"
              onClick={openSettings}
              className="w-full flex items-center gap-3 px-4 py-3 rounded-xl hover:bg-white/8 font-medium cursor-pointer"
            >
              <Settings className="w-5 h-5 text-[var(--mb-accent)]" />
              <span>Settings</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setShowLeftMenu(false);
                setShowOnboarding(true);
              }}
              className="w-full flex items-center gap-3 px-4 py-3 rounded-xl hover:bg-white/8 font-medium cursor-pointer"
            >
              <Sparkles className="w-5 h-5 text-[var(--mb-accent)]" />
              <span>Setup Wizard</span>
            </button>
          </div>
        </div>

        <div className="text-xs text-[var(--mb-text-muted)] space-y-1 border-t border-[var(--mb-border)] pt-4">
          <div className="font-semibold text-[var(--mb-text)]">
            MegaBox v{bootstrap?.version ?? "0.1.0"}
          </div>
          <div>
            Mode: {bootstrap?.paths.portable ? "Portable (portable.txt)" : "Standard Install"}
          </div>
          <div>Target: {bootstrap?.target_platform ?? "—"}</div>
        </div>
      </aside>
    </div>
  );
}
