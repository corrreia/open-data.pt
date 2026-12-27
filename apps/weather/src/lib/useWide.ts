import { useSyncExternalStore } from "react";

const wide = window.matchMedia("(min-width: 64rem)");

function subscribe(listener: () => void): () => void {
  wide.addEventListener("change", listener);
  return () => wide.removeEventListener("change", listener);
}

/** Whether there is room for things side by side: Tailwind's `lg`. */
export const useWide = (): boolean => useSyncExternalStore(subscribe, () => wide.matches);
