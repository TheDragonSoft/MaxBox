import "@testing-library/jest-dom/vitest";

// jsdom does not implement scrollIntoView; the spatial focus engine calls it
// after every focus move, so stub it out for unit tests.
if (typeof HTMLElement !== "undefined" && typeof HTMLElement.prototype.scrollIntoView !== "function") {
  Object.defineProperty(HTMLElement.prototype, "scrollIntoView", {
    value: () => {},
    configurable: true,
    writable: true,
  });
}

// jsdom lacks matchMedia in some environments; guard any future usage.
if (typeof window !== "undefined" && typeof window.matchMedia !== "function") {
  Object.defineProperty(window, "matchMedia", {
    value: () => ({
      matches: false,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
    }),
    configurable: true,
  });
}
