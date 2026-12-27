import { type ComponentProps, useSyncExternalStore } from "react";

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

/** The search is in the address, so going back from a page finds the results as they were. */
export const useQuery = (): string => useSyncExternalStore(subscribe, () => new URLSearchParams(location.search).get("q") ?? "");

export function setQuery(query: string): void {
  history.replaceState(null, "", query === "" ? location.pathname : `${location.pathname}?q=${encodeURIComponent(query)}`);
  changed();
}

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
