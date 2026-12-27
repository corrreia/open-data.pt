import { type ComponentProps, useState, useSyncExternalStore } from "react";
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
  history.replaceState(history.state, "", search.size === 0 ? location.pathname : `${location.pathname}?${search}`);
  changed();
}

/** This page at the address of the other language. */
export const useOtherAddress = (): string => useSyncExternalStore(subscribe, () => `${location.protocol}//${otherHost(location.host)}${location.pathname}${location.search}`);

/** What the browser's history remembers of a page, so that it is found as it was left. */
interface Visit {
  /** The page its link was followed from. */
  from?: { href: string; title: string };
  /** What was opened and chosen on it that is not worth an address. */
  kept?: Record<string, string>;
}
const visit = (): Visit => history.state ?? {};
export const cameFrom = (): Visit["from"] => visit().from;

/** State that is still there after going to another page and back. */
export function useKept(name: string, initial: string): [string, (value: string) => void] {
  const [value, setValue] = useState(() => visit().kept?.[name] ?? initial);
  return [
    value,
    (next) => {
      setValue(next);
      history.replaceState({ ...visit(), kept: { ...visit().kept, [name]: next } }, "");
    },
  ];
}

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
        const here = location.pathname + location.search;
        if (target.pathname + target.search !== here) {
          const from = { href: here, title: document.title.replace(/ · [^·]*$/, "") };
          history.pushState({ from } satisfies Visit, "", href);
          changed();
        }
        scrollTo(0, 0);
        document.getElementById("conteudo")?.focus({ preventScroll: true });
      }}
    />
  );
}

/** The way back. It goes back, instead of forward to the same page again: that would lead round in circles, and lose the place on it. */
export function BackLink({ href, children }: { href: string; children: string }) {
  return (
    <p className="trail">
      <Link
        href={href}
        onClickCapture={(event) => {
          if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || cameFrom()?.href !== href) return;
          event.preventDefault();
          event.stopPropagation();
          history.back();
        }}
      >
        <span aria-hidden="true">←</span>
        {children}
      </Link>
    </p>
  );
}
