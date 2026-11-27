import { describe, expect, it } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { classifyGamepadId, claimInputAction } from "./input/useGamepadPoller";
import { App } from "./App";

describe("Steam Big Picture MegaBox shell & gamepad helpers", () => {
  it("classifies PlayStation, Nintendo, and Xbox controllers accurately and deduplicates rapid duplicate presses", () => {
    expect(classifyGamepadId("DualSense Wireless Controller (054c-0ce6)")).toBe("play_station");
    expect(classifyGamepadId("Nintendo Switch Pro Controller")).toBe("nintendo");
    expect(classifyGamepadId("Xbox Wireless Controller (STANDARD GAMEPAD)")).toBe("xbox");
    expect(claimInputAction("confirm")).toBe(true);
    expect(claimInputAction("confirm")).toBe(false);
  });

  it("renders Steam Big Picture Home, Library LB/RB tabs, Add Custom Game modal, and honest em-dash metadata", async () => {
    render(<App />);
    await waitFor(() => expect(screen.getByTestId("home-hub-view")).toBeInTheDocument());
    expect(screen.getByTestId("home-spotlight-title")).toHaveTextContent("The Witcher 3: Wild Hunt");

    // Navigate to Library and switch tabs
    fireEvent.click(screen.getByTestId("nav-tab-library"));
    await waitFor(() => expect(screen.getByTestId("library-view")).toBeInTheDocument());
    expect(screen.getByTestId("library-poster-grid")).toBeInTheDocument();

    // Open unscraped game and verify missing fields stay "—" (never fabricated)
    fireEvent.click(screen.getByTestId("game-card-switch:unscraped-indie-prototype"));
    await waitFor(() => expect(screen.getByTestId("game-details-view")).toBeInTheDocument());
    expect(screen.getByTestId("details-year")).toHaveTextContent("—");
    expect(screen.getByTestId("details-developer")).toHaveTextContent("—");

    // Open Add Custom Game modal and add a custom PC game
    fireEvent.click(screen.getByTestId("topbar-add-game-btn"));
    await waitFor(() => expect(screen.getByTestId("add-custom-game-modal")).toBeInTheDocument());
    fireEvent.change(screen.getByTestId("add-game-path-input"), {
      target: { value: "D:\\Games\\Balatro\\Balatro.exe" },
    });
    fireEvent.change(screen.getByTestId("add-game-title-input"), {
      target: { value: "Balatro" },
    });
    fireEvent.click(screen.getByTestId("add-game-submit-btn"));
    await waitFor(() => expect(screen.getByTestId("game-details-view")).toBeInTheDocument());
    expect(screen.getByTestId("toast-message")).toHaveTextContent('Added "Balatro" to Library');
  });
});
