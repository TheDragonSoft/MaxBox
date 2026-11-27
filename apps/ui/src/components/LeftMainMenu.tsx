import { Gamepad2, Home, Library, Plus, RefreshCw, Settings, Sliders, X } from "lucide-react";
import { useMegaBoxStore } from "../store/useMegaBoxStore";

export function LeftMainMenu() {
  const show = useMegaBoxStore((s) => s.showLeftMenu);
  const activeTab = useMegaBoxStore((s) => s.activeTab);
  const bootstrap = useMegaBoxStore((s) => s.bootstrap);
  const setShowLeftMenu = useMegaBoxStore((s) => s.setShowLeftMenu);
  const setTab = useMegaBoxStore((s) => s.setTab);
  const setShowAddGame = useMegaBoxStore((s) => s.setShowAddGame);
  const setShowQuickAccess = useMegaBoxStore((s) => s.setShowQuickAccess);
  const scanLibrary = useMegaBoxStore((s) => s.scanLibrary);
  const openSettings = useMegaBoxStore((s) => s.openSettings);

  if (!show) return null;

  return (
    <div
      data-testid="left-main-menu"
      data-focus-scope="drawer"
      className="fixed inset-0 z-40 flex bg-black/65 backdrop-blur-sm"
      onClick={() => setShowLeftMenu(false)}
    >
      <aside
        className="w-80 h-full sbp-drawer border-r border-white/10 p-6 flex flex-col justify-between shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div>
          <div className="flex items-center justify-between mb-6 pb-4 border-b border-white/10">
            <div className="flex items-center gap-2.5">
              <Gamepad2 className="w-6 h-6 text-[#1a9fff]" />
              <span className="text-lg font-extrabold tracking-tight text-white">MegaBox</span>
            </div>
            <button
              type="button"
              data-focusable="true"
              onClick={() => setShowLeftMenu(false)}
              aria-label="Close main menu"
              className="sbp-menu-item p-2 text-[#9aa3ae] hover:text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <nav className="space-y-1">
            <button
              type="button"
              data-focusable="true"
              data-focus-default="true"
              onClick={() => setTab("home")}
              className={`sbp-menu-item w-full flex items-center gap-3.5 px-4 py-3 text-sm font-bold cursor-pointer ${
                activeTab === "home" ? "bg-white/12 text-white" : "text-[#c7d0db] hover:bg-white/8"
              }`}
            >
              <Home className="w-5 h-5 text-[#66c0f4]" />
              <span>Home</span>
            </button>

            <button
              type="button"
              data-focusable="true"
              onClick={() => setTab("library")}
              className={`sbp-menu-item w-full flex items-center gap-3.5 px-4 py-3 text-sm font-bold cursor-pointer ${
                activeTab === "library"
                  ? "bg-white/12 text-white"
                  : "text-[#c7d0db] hover:bg-white/8"
              }`}
            >
              <Library className="w-5 h-5 text-[#66c0f4]" />
              <span>Library</span>
            </button>

            <button
              type="button"
              data-focusable="true"
              data-testid="menu-add-custom-game"
              onClick={() => setShowAddGame(true)}
              className="sbp-menu-item w-full flex items-center gap-3.5 px-4 py-3 text-sm font-bold text-[#c7d0db] hover:bg-white/8 cursor-pointer"
            >
              <Plus className="w-5 h-5 text-[#59bf40]" />
              <span>Add Custom Game</span>
            </button>

            <div className="border-t border-white/10 my-3" />

            <button
              type="button"
              data-focusable="true"
              onClick={() => {
                setShowLeftMenu(false);
                void scanLibrary();
              }}
              className="sbp-menu-item w-full flex items-center gap-3.5 px-4 py-3 text-sm font-bold text-[#c7d0db] hover:bg-white/8 cursor-pointer"
            >
              <RefreshCw className="w-5 h-5 text-[#66c0f4]" />
              <span>Scan Storefronts &amp; ROMs</span>
            </button>

            <button
              type="button"
              data-focusable="true"
              data-testid="menu-open-settings"
              onClick={openSettings}
              className="sbp-menu-item w-full flex items-center gap-3.5 px-4 py-3 text-sm font-bold text-[#c7d0db] hover:bg-white/8 cursor-pointer"
            >
              <Settings className="w-5 h-5 text-[#66c0f4]" />
              <span>Settings</span>
            </button>

            <button
              type="button"
              data-focusable="true"
              onClick={() => setShowQuickAccess(true)}
              className="sbp-menu-item w-full flex items-center gap-3.5 px-4 py-3 text-sm font-bold text-[#c7d0db] hover:bg-white/8 cursor-pointer"
            >
              <Sliders className="w-5 h-5 text-[#66c0f4]" />
              <span>Quick Access &amp; Power</span>
            </button>
          </nav>
        </div>

        <div className="text-[11px] text-[#7c8796] space-y-1 border-t border-white/10 pt-4">
          <div className="font-bold text-[#c7d0db]">
            MegaBox v{bootstrap?.version ?? "0.3.0"} · Open Source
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
