import "@testing-library/jest-dom/vitest";

// Worker tests run in a plain Node environment without a DOM; only install
// the browser stubs when one exists.
const hasDom = typeof window !== "undefined";

if (hasDom)
  Object.defineProperty(window, "scrollTo", {
    writable: true,
    value: () => {},
  });

if (hasDom)
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => {},
    }),
  });

// Radix primitives probe these APIs; jsdom does not implement them.
if (!("ResizeObserver" in globalThis)) {
  class ResizeObserverStub {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  Object.defineProperty(globalThis, "ResizeObserver", {
    writable: true,
    configurable: true,
    value: ResizeObserverStub,
  });
}

if (hasDom && !Element.prototype.scrollIntoView) {
  Object.defineProperty(Element.prototype, "scrollIntoView", {
    writable: true,
    configurable: true,
    value: () => {},
  });
}

if (hasDom && !Element.prototype.hasPointerCapture) {
  Object.defineProperty(Element.prototype, "hasPointerCapture", {
    writable: true,
    configurable: true,
    value: () => false,
  });
}

if (hasDom && !Element.prototype.releasePointerCapture) {
  Object.defineProperty(Element.prototype, "releasePointerCapture", {
    writable: true,
    configurable: true,
    value: () => {},
  });
}
