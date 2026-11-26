import { test, expect } from "@playwright/test";

const shotDir =
  (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env
    ?.MEGABOX_SCREENSHOT_DIR ?? "";

test("full 10-foot MegaBox user flow: Home, Platforms, Wheel/Cover/List, Details Versions, OSK, Themes, Kiosk PIN & Power", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByTestId("home-hub-view")).toBeVisible();
  if (shotDir) await page.screenshot({ path: `${shotDir}/01-home-hub.png` });

  // Navigate to Platforms -> Super Nintendo
  await page.getByTestId("nav-tab-platforms").click();
  await expect(page.getByTestId("platform-wheel-view")).toBeVisible();
  await page.getByTestId("platform-card-snes").click();
  await expect(page.getByTestId("game-browser-view")).toBeVisible();
  await expect(page.getByTestId("view-mode-wheel")).toBeVisible();
  if (shotDir) await page.screenshot({ path: `${shotDir}/02-bigbox-wheel-3d.png` });

  // Verify instant view switching
  await page.getByTestId("view-switch-cover_wall").click();
  await expect(page.getByTestId("view-mode-cover_wall")).toBeVisible();
  await page.getByTestId("view-switch-split_list").click();
  await expect(page.getByTestId("view-mode-split_list")).toBeVisible();
  await page.getByTestId("view-switch-wheel").click();

  // Open Library All -> OSK Search for "Witcher"
  await page.getByTestId("nav-tab-library").click();
  await page.getByTestId("open-osk-btn").click();
  await expect(page.getByTestId("osk-modal")).toBeVisible();
  await page.getByTestId("osk-modal").locator("input").fill("Witcher");
  await page.getByTestId("osk-modal").getByRole("button", { name: "Done" }).click();

  // Open The Witcher 3 details and switch Steam <-> GOG target version
  await page.getByTestId("game-row-windows:the-witcher-3-wild-hunt").click();
  await expect(page.getByTestId("game-details-view")).toBeVisible();
  await page.getByTestId("target-btn-gog:1207664643").click();
  await expect(page.getByTestId("toast-message")).toContainText("Default playable version updated");
  if (shotDir) await page.screenshot({ path: `${shotDir}/03-game-details-versions.png` });

  // Open Quick Access: switch theme to Neon Arcade, test 2-step Power Menu, and set Kiosk PIN Lock
  await page.getByTestId("open-quick-access-btn").click();
  await expect(page.getByTestId("right-quick-access")).toBeVisible();
  await page.getByTestId("theme-btn-neon-arcade").click();
  await expect(page.locator("html")).toHaveAttribute("data-theme-id", "neon-arcade");
  if (shotDir) await page.screenshot({ path: `${shotDir}/04-neon-arcade-quick-access.png` });

  // 2-step power confirmation prompt appears before dispatching
  await page.getByTestId("power-btn-sleep").click();
  await expect(page.getByTestId("power-confirm-box")).toBeVisible();
  await page.getByTestId("power-confirm-box").getByRole("button", { name: "Cancel" }).click();

  // Set 4-symbol Kiosk PIN ("1234") -> locks Kiosk Mode
  await page.getByTestId("quick-kiosk-lock").click();
  await expect(page.getByTestId("kiosk-pin-modal")).toBeVisible();
  for (const key of ["1", "2", "3", "4"]) {
    await page.getByTestId(`pin-key-${key}`).click();
  }
  await expect(page.getByTestId("kiosk-locked-badge")).toBeVisible();

  // Attempting to open Settings while locked prompts for PIN; unlocking with 1234 succeeds
  await page.getByTestId("open-left-menu-btn").click();
  await page.getByTestId("menu-open-settings").click();
  await expect(page.getByTestId("kiosk-pin-modal")).toBeVisible();
  for (const key of ["1", "2", "3", "4"]) {
    await page.getByTestId(`pin-key-${key}`).click();
  }
  await expect(page.getByTestId("settings-view")).toBeVisible();
});
