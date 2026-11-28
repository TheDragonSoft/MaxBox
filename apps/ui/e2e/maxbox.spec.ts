import { test, expect } from "@playwright/test";

const shotDir =
  (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env
    ?.MAXBOX_SCREENSHOT_DIR ?? "";

test("pure Big Picture flow: Home hero, menu → Library tabs, OSK search, Details target switch, Add Custom Game, Quick Access power + Kiosk lock/unlock", async ({
  page,
}) => {
  // Virtual clock from the start: the 90s idle at the end is fast-forwarded via runFor (no real waiting).
  await page.clock.install({ time: new Date("2026-01-01T12:00:00") });
  await page.goto("/");
  await expect(page.getByTestId("home-hub-view")).toBeVisible();
  await expect(page.getByTestId("home-spotlight-title")).toContainText("The Witcher 3: Wild Hunt");
  // Real artwork renders on the lead hero card (background art + logo)
  const leadCard = page.getByTestId("home-lead-card-windows:the-witcher-3-wild-hunt");
  await expect(leadCard.locator("img").first()).toBeVisible();
  if (shotDir) await page.screenshot({ path: `${shotDir}/01-bigpicture-home.png` });

  // Focusing a Recent Games capsule swaps the hero spotlight (spatial nav)
  await page.getByTestId("game-card-windows:hades").focus();
  await expect(page.getByTestId("home-spotlight-title")).toContainText("Hades");

  // Focused card plays its video snap (muted, looping) after the focus dwell
  await expect(page.getByTestId("video-snap")).toBeVisible();

  // Main menu overlay → Library
  await page.getByTestId("open-left-menu-btn").click();
  await expect(page.getByTestId("left-main-menu")).toBeVisible();
  await page.getByTestId("menu-open-library").click();
  await expect(page.getByTestId("library-view")).toBeVisible();
  await expect(page.getByTestId("library-poster-grid")).toBeVisible();
  if (shotDir) await page.screenshot({ path: `${shotDir}/02-bigpicture-library.png` });

  // LB/RB-style category tabs
  await page.getByTestId("library-tab-custom").click();
  await expect(page.getByTestId("game-card-windows:celeste")).toBeVisible();

  // Back to All Games, search through the 10-foot on-screen keyboard
  await page.getByTestId("library-tab-all").click();
  await page.getByTestId("open-osk-btn").click();
  await expect(page.getByTestId("osk-modal")).toBeVisible();
  await page.getByTestId("osk-input").fill("Witcher");
  await page.getByTestId("osk-done").click();
  await expect(page.getByTestId("game-card-windows:the-witcher-3-wild-hunt")).toBeVisible();

  // Open details, verify hero + PLAY, switch default target Steam → GOG
  await page.getByTestId("game-card-windows:the-witcher-3-wild-hunt").click();
  await expect(page.getByTestId("game-details-view")).toBeVisible();
  await expect(page.getByTestId("details-play-btn")).toBeVisible();

  // Details hero plays the snap behind the scrims
  await expect(page.getByTestId("video-snap")).toBeVisible();

  // Details page plays the game's background music (mock procedural WAV)
  await expect(page.getByTestId("background-music")).toBeAttached();
  await page.getByTestId("details-tab-your-stuff").click();
  await page.getByTestId("target-btn-gog:1207664643").click();
  await expect(page.getByTestId("toast-message")).toContainText("Default launch version updated");
  if (shotDir) await page.screenshot({ path: `${shotDir}/03-bigpicture-details.png` });

  // Game Properties → BYO-key scrape action
  await page.getByTestId("details-properties-btn").click();
  await expect(page.getByTestId("properties-modal")).toBeVisible();
  await page.getByTestId("props-scrape-btn").click();
  await expect(page.getByTestId("toast-message")).toContainText("Scrape complete");

  // Per-target launch hooks editor (pre/post commands) on the versions page
  await page.getByTestId("props-nav-versions").click();
  await page.getByTestId("hooks-pre-steam:292030").fill("echo pre-launch");
  await page.getByTestId("hooks-post-steam:292030").fill("echo post-exit");
  await page.getByTestId("hooks-save-steam:292030").click();
  await expect(page.getByTestId("toast-message")).toContainText("Launch hooks updated");

  await page.keyboard.press("Escape");
  await expect(page.getByTestId("properties-modal")).not.toBeVisible();

  // Add a custom PC game from the Library toolbar
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await page.getByTestId("open-left-menu-btn").click();
  await page.getByTestId("menu-open-library").click();
  await page.getByTestId("topbar-add-game-btn").click();
  await expect(page.getByTestId("add-custom-game-modal")).toBeVisible();
  await page.getByTestId("add-game-browse-btn").click();
  await expect(page.getByTestId("add-game-title-input")).toHaveValue("hollow knight");
  await page.getByTestId("add-game-title-input").fill("Hollow Knight");
  if (shotDir) await page.screenshot({ path: `${shotDir}/04-add-custom-game.png` });
  await page.getByTestId("add-game-submit-btn").click();
  await expect(page.getByTestId("toast-message")).toContainText('Added "Hollow Knight" to Library');
  await expect(page.getByTestId("game-details-view")).toBeVisible();
  await expect(page.getByTestId("details-play-btn")).toBeVisible();

  // Quick Access: power confirm box + Kiosk PIN lock
  await page.keyboard.press("Escape");
  await page.getByTestId("open-notifications-btn").click();
  await expect(page.getByTestId("right-quick-access")).toBeVisible();
  await page.getByTestId("power-btn-sleep").click();
  await expect(page.getByTestId("power-confirm-box")).toBeVisible();
  await page.getByTestId("power-confirm-box").getByRole("button", { name: "Cancel" }).click();

  // Set a 4-digit Kiosk PIN ("1234") → Kiosk Mode locks
  await page.getByTestId("quick-kiosk-set").click();
  await expect(page.getByTestId("kiosk-pin-modal")).toBeVisible();
  for (const key of ["1", "2", "3", "4"]) {
    await page.getByTestId(`pin-key-${key}`).click();
  }
  await expect(page.getByTestId("kiosk-locked-badge")).toBeVisible();

  // Opening Settings while locked prompts for the PIN; unlocking succeeds
  await page.keyboard.press("Escape");
  await page.getByTestId("open-left-menu-btn").click();
  await page.getByTestId("menu-open-settings").click();
  await expect(page.getByTestId("kiosk-pin-modal")).toBeVisible();
  for (const key of ["1", "2", "3", "4"]) {
    await page.getByTestId(`pin-key-${key}`).click();
  }
  await expect(page.getByTestId("settings-view")).toBeVisible();
  if (shotDir) await page.screenshot({ path: `${shotDir}/05-bigpicture-settings.png` });

  // System page exposes the scrape-after-import toggle
  await expect(page.getByTestId("settings-scrape-after-import-toggle")).toBeVisible();

  // Power page exposes the launch-at-startup toggle
  await page.getByTestId("settings-nav-power").click();
  await expect(page.getByTestId("settings-launch-at-startup-toggle")).toBeVisible();

  // Back on System: RetroAchievements credentials (zero-keyring mock) + honest provider state
  await page.getByTestId("settings-nav-system").click();
  await page.getByTestId("ra-username-input").fill("couchplayer");
  await page.getByTestId("ra-api-key-input").fill("mock-ra-key");
  await page.getByTestId("ra-save-credentials-btn").click();
  await expect(page.getByTestId("toast-message")).toContainText("RetroAchievements credentials saved");

  // Customization: token-only theme switching applies <html> tokens
  await page.getByTestId("settings-nav-customization").click();
  await expect(page.getByTestId("theme-option-neon-arcade")).toBeVisible();
  await page.getByTestId("theme-option-neon-arcade").click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "neon-arcade");
  await page.getByTestId("theme-option-steam-dark").click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "steam-dark");

  // Idle 90s (virtual clock) → full-screen attract showcase; any input exits
  await page.clock.runFor(91_000);
  await expect(page.getByTestId("attract-mode-view")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("attract-mode-view")).not.toBeVisible();
});
