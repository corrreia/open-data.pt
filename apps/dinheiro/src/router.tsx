import { type ComponentProps, useSyncExternalStore } from "react";
import { otherHost } from "./language.ts";

const listeners = new Set<() => void>();

function changed(): void {
  for (const listener of listeners) listener();
}

addEventListener("popstate", changed);

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const usePath = (): string => useSyncExternalStore(subscribe, () => location.pathname);

/** What was searched and chosen is in the address, so going back from a page finds it as it was. */
export const useInAddress = (name: string): string => useSyncExternalStore(subscribe, () => new URLSearchParams(location.search).get(name) ?? "");

/** Puts something in the address, so that it is there when the page is shared or read in the other language. */
export function setInAddress(name: string, value: string): void {
  const search = new URLSearchParams(location.search);
  if (value === "") search.delete(name);
  else search.set(name, value);
  history.replaceState(null, "", search.size === 0 ? location.pathname : `${location.pathname}?${search}`);
  changed();
}

/** This page at the address of the other language. */
export const useOtherAddress = (): string => useSyncExternalStore(subscribe, () => `${location.protocol}//${otherHost(location.host)}${location.pathname}${location.search}`);

/** Where the last link was followed from, so a page can say what the money was being followed from. */
let from: { href: string; title: string } | undefined;
export const cameFrom = (): typeof from => from;
addEventListener("popstate", () => {
  from = undefined;
});

export function Link({ href, ...rest }: ComponentProps<"a"> & { href: string }) {
  return (
    <a
      {...rest}
      href={href}
      onClick={(event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        const target = new URL(href, location.href);
        // A place on this same page: the browser goes there by itself.
        if (target.hash !== "" && target.pathname === location.pathname && target.search === location.search) return;
        event.preventDefault();
        from = { href: location.pathname + location.search, title: document.title.replace(/ · [^·]*$/, "") };
        history.pushState(null, "", href);
        changed();
        scrollTo(0, 0);
        document.getElementById("conteudo")?.focus({ preventScroll: true });
      }}
    />
  );
}
