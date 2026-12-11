import { useCallback, useSyncExternalStore } from "react";

/** Subscribes to a CSS media query; evaluated synchronously on first render. */
export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const list = window.matchMedia(query);
      list.addEventListener("change", onChange);
      return () => {
        list.removeEventListener("change", onChange);
      };
    },
    [query],
  );
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false,
  );
}

/** Tailwind `lg` breakpoint: the sidebar layout starts here. */
export const LG_QUERY = "(min-width: 1024px)";
