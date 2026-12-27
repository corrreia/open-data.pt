import { type ComponentProps, useSyncExternalStore } from "react";

/** The site's addresses: real paths, so a place or a layer of the map can be sent to someone. */

const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  window.addEventListener("popstate", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("popstate", listener);
  };
}

export const usePath = (): string => useSyncExternalStore(subscribe, () => window.location.pathname);

/** Goes to an address. One that only keeps up with what is on the screen takes the place of the last, so that Back does not walk through each. */
export function go(path: string, kept = true): void {
  if (path !== window.location.pathname) window.history[kept ? "pushState" : "replaceState"](null, "", path);
  for (const listener of listeners) listener();
}

/** A link within the site. Opening it in a new tab, or with a key held, is left to the browser. */
export function Link({ href, onClick, ...props }: ComponentProps<"a"> & { href: string }) {
  return (
    // The words come with the props.
    // eslint-disable-next-line jsx-a11y/anchor-has-content
    <a
      href={href}
      onClick={(event) => {
        onClick?.(event);
        if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        go(href);
        window.scrollTo({ top: 0 });
      }}
      {...props}
    />
  );
}
