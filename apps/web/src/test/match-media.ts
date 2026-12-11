interface MediaEnvironment {
  width: number;
  prefersDark?: boolean;
}

type Listener = (event: MediaQueryListEvent) => void;

/**
 * Installs a window.matchMedia stub that evaluates min-width/max-width and
 * prefers-color-scheme queries against the given environment.
 */
export function installMatchMedia(environment: MediaEnvironment): void {
  const evaluate = (query: string): boolean => {
    const min = /min-width:\s*(\d+)px/.exec(query);
    if (min?.[1] !== undefined)
      return environment.width >= Number.parseInt(min[1], 10);
    const max = /max-width:\s*(\d+)px/.exec(query);
    if (max?.[1] !== undefined)
      return environment.width <= Number.parseInt(max[1], 10);
    if (query.includes("prefers-color-scheme: dark"))
      return environment.prefersDark ?? false;
    return false;
  };

  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: (query: string): MediaQueryList => {
      const listeners = new Set<Listener>();
      return {
        media: query,
        get matches() {
          return evaluate(query);
        },
        onchange: null,
        addEventListener: (_type: string, listener: Listener) => {
          listeners.add(listener);
        },
        removeEventListener: (_type: string, listener: Listener) => {
          listeners.delete(listener);
        },
        addListener: (listener: Listener) => {
          listeners.add(listener);
        },
        removeListener: (listener: Listener) => {
          listeners.delete(listener);
        },
        dispatchEvent: () => true,
      } as unknown as MediaQueryList;
    },
  });
}

/** Common viewport widths used by layout tests. */
export const viewports = { phone: 390, tablet: 768, desktop: 1280 } as const;
