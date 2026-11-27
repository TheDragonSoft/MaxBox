import { test, expect } from "@playwright/test";

const shotDir =
  (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env
    ?.MEGABOX_SCREENSHOT_DIR ?? "";

test("pure Steam Big Picture user flow: Home Hero & Posters, Spatial Nav, Library Tabs, Add Custom Game, Details & Kiosk PIN", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByTestId("home-hub-view")).toBeVisible();
  await expect(page.getByTestId("home-spotlight-title")).toContainText("The Witcher 3: Wild Hunt");
  // Confirm real artwork img renders on the lead Home card
  const leadCard = page.getByTestId("home-lead-card-windows:the-witcher-3-wild-hunt");
  await expect(leadCard.locator("img")).toBeVisible();
  if (shotDir) await page.screenshot({ path: `${shotDir}/01-steam-home.png` });

  // Verify 10-foot keyboard/D-pad spatial focus moves smoothly across Recent Games shelf
  await leadCard.focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByTestId("home-spotlight-title")).toContainText("Hades");

  // Navigate to Library & verify LB/RB category tabs
  await page.getByTestId("nav-tab-library").click();
  await expect(page.getByTestId("library-view")).toBeVisible();
  await expect(page.getByTestId("library-poster-grid")).toBeVisible();
  if (shotDir) await page.screenshot({ path: `${shotDir}/02-steam-library.png` });

  // Switch to Custom / Non-Steam tab via tab bar
  await page.getByTestId("library-tab-custom").click();
  await expect(page.getByTestId("game-card-windows:celeste")).toBeVisible();

  // Switch back to All Games and search via 10-foot OSK
  await page.getByTestId("library-tab-all").click();
  await page.getByTestId("open-osk-btn").click();
  await expect(page.getByTestId("osk-modal")).toBeVisible();
  await page.getByTestId("osk-modal").locator("input").fill("Witcher");
  await page.getByTestId("osk-modal").getByRole("button", { name: "Done" }).click();

  // Open The Witcher 3 details, verify Steam Green PLAY + Hero art + Steam <-> GOG version switcher
  await page.getByTestId("game-card-windows:the-witcher-3-wild-hunt").click();
  await expect(page.getByTestId("game-details-view")).toBeVisible();
  await expect(page.getByTestId("details-play-btn")).toBeVisible();
  await page.getByTestId("target-btn-gog:1207664643").click();
  await expect(page.getByTestId("toast-message")).toContainText("Default launch version updated");
  if (shotDir) await page.screenshot({ path: `${shotDir}/03-steam-details.png` });

  // Open Add Custom Game modal, capture screenshot, and add a custom PC game
  await page.getByTestId("topbar-add-game-btn").click();
  await expect(page.getByTestId("add-custom-game-modal")).toBeVisible();
  await page.getByTestId("add-game-browse-btn").click();
  await expect(page.getByTestId("add-game-title-input")).toHaveValue("hollow knight");
  await page.getByTestId("add-game-title-input").fill("Hollow Knight");
  if (shotDir) await page.screenshot({ path: `${shotDir}/04-add-custom-game.png` });
  await page.getByTestId("add-game-submit-btn").click();
  await expect(page.getByTestId("toast-message")).toContainText('Added "Hollow Knight" to Library');
  await expect(page.getByTestId("details-play-btn")).toBeVisible();

  // Open Quick Access: verify 2-step Power Menu & Kiosk PIN lock
  await page.getByTestId("open-quick-access-btn").click();
  await expect(page.getByTestId("right-quick-access")).toBeVisible();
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
