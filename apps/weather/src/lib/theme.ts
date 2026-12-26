import { useSyncExternalStore } from "react";
import { load, save } from "./store.ts";

/** Light, dark, or whatever the reader's device is set to. index.html sets a stored choice before the first paint. */
export type Theme = "light" | "dark" | "system";

const system = window.matchMedia("(prefers-color-scheme: dark)");
const listeners = new Set<() => void>();
const stored = load("theme");
let theme: Theme = stored === "light" || stored === "dark" ? stored : "system";

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  system.addEventListener("change", listener);
  return () => {
    listeners.delete(listener);
    system.removeEventListener("change", listener);
  };
}

export function setTheme(next: Theme): void {
  theme = next;
  save("theme", next === "system" ? undefined : next);
  if (next === "system") delete document.documentElement.dataset["theme"];
  else document.documentElement.dataset["theme"] = next;
  for (const listener of listeners) listener();
}

export const useTheme = (): Theme => useSyncExternalStore(subscribe, () => theme);
/** Whether the page is dark now, whoever decided it. */
export const useDark = (): boolean => useSyncExternalStore(subscribe, () => (theme === "system" ? system.matches : theme === "dark"));
