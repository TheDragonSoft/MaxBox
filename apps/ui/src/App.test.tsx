import { describe, expect, it } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { applyThemeManifest } from "./themes/applyTheme";
import { App } from "./App";

describe("Theme sanitizer & MegaBox 10-foot shell", () => {
  it("applies safe --mb-* tokens and strips CSS injection attempts", () => {
    applyThemeManifest({
      id: "test-theme",
      name: "Test",
      description: "Test",
      built_in: false,
      tokens: {
        "--mb-accent": "#ff00aa",
        "--mb-bad": "url(https://evil.example/a.png)",
        "background": "red",
      },
      layout: {
        wheel_curve: "arcade",
        card_radius_px: 14,
        blur_strength_px: 10,
        show_video_backdrop: true,
      },
    });
    expect(document.documentElement.style.getPropertyValue("--mb-accent")).toBe("#ff00aa");
    expect(document.documentElement.style.getPropertyValue("--mb-bad")).toBe("");
    expect(document.documentElement.dataset.themeId).toBe("test-theme");
  });

  it("renders Home Hub, navigates to Library, switches views, and displays honest em-dash for missing metadata", async () => {
    render(<App />);
    await waitFor(() => expect(screen.getByTestId("home-hub-view")).toBeInTheDocument());

    fireEvent.click(screen.getByTestId("nav-tab-library"));
    await waitFor(() => expect(screen.getByTestId("game-browser-view")).toBeInTheDocument());
    expect(screen.getByTestId("view-mode-wheel")).toBeInTheDocument();

    // Switch to Cover Wall and Split List
    fireEvent.click(screen.getByTestId("view-switch-cover_wall"));
    expect(screen.getByTestId("view-mode-cover_wall")).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("view-switch-split_list"));
    expect(screen.getByTestId("view-mode-split_list")).toBeInTheDocument();

    // Open unscraped game and verify missing fields stay "—" (never fabricated)
    fireEvent.click(screen.getByTestId("game-row-switch:unscraped-indie-prototype"));
    await waitFor(() => expect(screen.getByTestId("game-details-view")).toBeInTheDocument());
    expect(screen.getByTestId("details-year")).toHaveTextContent("—");
    expect(screen.getByTestId("details-developer")).toHaveTextContent("—");
  });
});
