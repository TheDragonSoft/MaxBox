import "@testing-library/jest-dom/vitest";

// Prevent noisy jsdom "Not implemented: HTMLCanvasElement.prototype.getContext" stderr
// while exercising Box3DCanvas's real graceful WebGL-unavailable fallback path.
if (typeof HTMLCanvasElement !== "undefined") {
  Object.defineProperty(HTMLCanvasElement.prototype, "getContext", {
    value: () => null,
    configurable: true,
  });
}
