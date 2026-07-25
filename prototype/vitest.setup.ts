import "@testing-library/jest-dom/vitest";

/**
 * A minimal in-memory localStorage polyfill for the test environment.
 * This vitest/jsdom combination does not expose `window.localStorage` out
 * of the box (a known environment gap, not a jsdom API absence — the same
 * `jsdom` package provides it fine when constructed directly). Real browsers
 * always have `localStorage`; this shim only stands in for it in tests.
 */
if (typeof window !== "undefined" && !window.localStorage) {
  class MemoryStorage implements Storage {
    private store = new Map<string, string>();

    get length(): number {
      return this.store.size;
    }

    clear(): void {
      this.store.clear();
    }

    getItem(key: string): string | null {
      return this.store.has(key) ? (this.store.get(key) ?? null) : null;
    }

    key(index: number): string | null {
      return Array.from(this.store.keys())[index] ?? null;
    }

    removeItem(key: string): void {
      this.store.delete(key);
    }

    setItem(key: string, value: string): void {
      this.store.set(key, String(value));
    }
  }

  Object.defineProperty(window, "localStorage", { value: new MemoryStorage(), configurable: true });
}
