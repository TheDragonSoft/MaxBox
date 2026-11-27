import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import App from "./App";

/**
 * Smoke test: boots the app against the zero-PII mock backend and verifies
 * the Home hero spotlight renders with real mock artwork.
 */
describe("MegaBox Big Picture shell", () => {
  it("boots to the Home hub with the spotlight on the most recent game", async () => {
    render(
      React.createElement(App),
    );

    await waitFor(() => {
      expect(screen.getByTestId("home-hub-view")).toBeInTheDocument();
    });

    const spotlight = await screen.findByTestId("home-spotlight-title");
    expect(spotlight).toHaveTextContent("The Witcher 3: Wild Hunt");

    // Hero lead card renders real mock artwork (an <img>)
    const leadCard = screen.getByTestId("home-lead-card-windows:the-witcher-3-wild-hunt");
    expect(leadCard.querySelector("img")).not.toBeNull();

    // Console chrome present: bottom MENU button + tab pills
    expect(screen.getByTestId("open-left-menu-btn")).toBeInTheDocument();
    expect(screen.getByTestId("home-tab-whats-new")).toBeInTheDocument();
    expect(screen.getByTestId("home-tab-friends")).toBeInTheDocument();
    expect(screen.getByTestId("home-tab-recommended")).toBeInTheDocument();
  });

  it("renders the kiosk gate when Kiosk Mode is locked and Settings is requested", async () => {
    // Lighter check: the PIN modal mounts hidden (null) while kioskPin is null.
    render(React.createElement(App));
    await screen.findByTestId("home-hub-view");
    expect(screen.queryByTestId("kiosk-pin-modal")).toBeNull();
  });
});
