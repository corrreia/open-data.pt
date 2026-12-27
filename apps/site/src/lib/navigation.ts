/**
 * Moving between the site's pages without loading a new one. The kernel serves every page as the same
 * HTML shell, with that page's title, description and link-preview tags written in, which is what a
 * crawler, a link preview or a fresh tab reads; the shell then draws the page its address names.
 * Once a page is open, following a link to another of the site's pages swaps the page in place, so
 * what lives beside the pages — the header, the agent's panel and an answer it is still writing, the
 * cached API reads — carries on.
 *
 * A link is followed in place only when a plain click would have loaded another of the site's pages
 * in this tab. A click with a modifier key, a link to a new tab, a download, a link to a section of
 * the same page, and every address outside the site's pages (/docs, /api/…, another site) are the
 * browser's, as they always were. So is a link to a page in the other language: every word on screen
 * changes with it, the header's and the agent's panel's too, so the site loads anew.
 */
import { PAGE_VIEW_HEADER, SITE_PAGES as PAGES, pagePath } from "@open-data-pt/api";
import { useSyncExternalStore, type ComponentType } from "react";
import type { Section } from "../components/Shell";
import { LOCALE, englishPath, localHref, pageInLocale } from "./locale";

export interface PageModule {
  default: ComponentType;
}

interface SitePage {
  /** The document title the kernel writes for the page, in this tab's language; a page that names what it shows sets its own once it knows. */
  title: string;
  /** Where the header marks the visitor as being. */
  section: Section;
  load: () => Promise<PageModule>;
}

const LOADERS = new Map<string, { section: Section; load: () => Promise<PageModule> }>([
  ["/", { section: "home", load: () => import("../pages/home") }],
  ["/catalog/", { section: "catalog", load: () => import("../pages/catalog") }],
  ["/publisher/", { section: "publishers", load: () => import("../pages/publisher") }],
  ["/licence/", { section: "licences", load: () => import("../pages/licence") }],
  ["/product/", { section: "product", load: () => import("../pages/product") }],
  ["/start/", { section: "start", load: () => import("../pages/start") }],
  ["/status/", { section: "status", load: () => import("../pages/status") }],
  ["/analytics/", { section: "analytics", load: () => import("../pages/analytics") }],
  ["/operations/", { section: "operations", load: () => import("../pages/operations") }],
  ["/contribute/", { section: "contribute", load: () => import("../pages/contribute") }],
  ["/aup/", { section: "aup", load: () => import("../pages/aup") }],
  ["/privacy/", { section: "privacy", load: () => import("../pages/privacy") }],
]);

/** The site's pages by their English path, whichever language the tab is in, each loaded the first time someone goes to it. */
export const SITE_PAGES = new Map<string, SitePage>(
  PAGES.flatMap((page) => {
    const loader = LOADERS.get(page.path);
    return loader ? [[page.path, { title: LOCALE === "pt" ? page.pt.title : page.title, ...loader }]] : [];
  }),
);

/**
 * The site page an address opens in place, by its English path, or undefined for an address that is
 * not one of them or is in the other language. "/catalog" is "/catalog/", as the kernel would
 * redirect it: a link written without the slash still opens in place.
 */
export function sitePageOf(url: URL, origin: string): string | undefined {
  return url.origin === origin ? pageInLocale(url.pathname) : undefined;
}

/** The site page a tab's address is at, by its English path: what `SITE_PAGES` is keyed by. */
export const pageOf = (pathname: string) => pagePath(englishPath(pathname));

/**
 * A link someone else wrote — the agent's model — as an address on this site when it is one. Models
 * write "product/?slug=x" as often as "/product/?slug=x", and the first would resolve against
 * whatever page is open; a link to https://open-data.pt/… is this site's, wherever this copy runs.
 * One to a page of the site opens it in this page's language, whichever the conversation began in.
 */
export function siteHref(href: string): string {
  const absolute = /^https:\/\/open-data\.pt(\/.*)?$/.exec(href);
  if (!absolute && /^([a-z][a-z0-9+.-]*:|\/\/|#|\?)/i.test(href)) return href;
  const path = absolute ? (absolute[1] ?? "/") : href.startsWith("/") ? href : `/${href}`;
  const [, english = "/"] = /^(?:\/pt(?=\/|$))?(.*)$/.exec(path) ?? [];
  return localHref(english || "/");
}

/** Loads every page the tab has not opened yet, so the next link opens at once, and still opens after a deploy has replaced the site's files. */
export function preloadPages() {
  for (const page of SITE_PAGES.values()) void page.load().catch(() => undefined);
}

/* ---------- Where the tab is ---------- */

/**
 * How the tab reached the address it is at: its first load, a link, the back and forward buttons, or
 * the page rewriting its own address (a filter, a tab) without becoming another page.
 */
export type Arrival = "load" | "link" | "history" | "replace";

export interface SiteLocation {
  pathname: string;
  search: string;
  hash: string;
  /** One page: the same path and query is the same page, whatever its fragment. */
  page: string;
  arrival: Arrival;
  /** Counts the links followed and the history entries visited, so following a link to this very page still opens it anew. */
  entry: number;
  /** Where the window was scrolled when the visitor last left this entry, for the back and forward buttons. */
  scroll: number;
}

interface EntryState {
  /** Names the entry, so where it was scrolled can be kept while it is the current one. */
  id?: string;
  scroll?: number;
}

/** What this site keeps in the current history entry; anything else there is someone else's. */
function entryState(): EntryState {
  // SAFETY: entries are written by this module, or by the browser as null.
  const state = window.history.state as EntryState | null;
  return state ?? {};
}

/**
 * How far down each entry of this tab was last scrolled, kept as the visitor scrolls. The back and
 * forward buttons change the entry before the site hears of it, too late to note where the one being
 * left was; this already knows.
 */
const positions = new Map<string, number>();

let entries = 0;

function read(arrival: Arrival): SiteLocation {
  const { pathname, search, hash } = window.location;
  const state = entryState();
  const kept = state.id === undefined ? undefined : positions.get(state.id);
  const scroll = kept ?? (Number.isFinite(state.scroll) ? (state.scroll ?? 0) : 0);
  if (arrival === "link" || arrival === "history") entries += 1;
  return { pathname, search, hash, page: `${pagePath(pathname)}${search}`, arrival, scroll, entry: entries };
}

const listeners = new Set<() => void>();
let current: SiteLocation | undefined;

function settle(arrival: Arrival) {
  current = read(arrival);
  for (const listener of listeners) listener();
}

function locationNow(): SiteLocation {
  current ??= read("load");
  return current;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The address the tab is at, which changes without a new page loading. */
export const useSiteLocation = () => useSyncExternalStore(subscribe, locationNow);

/** Writes how far down this entry was read into the entry itself, which outlives the page: a reload, or leaving the site and coming back. */
function keepScroll() {
  window.history.replaceState({ ...window.history.state, scroll: window.scrollY }, "");
}

const newEntry = (): EntryState => ({ id: crypto.randomUUID(), scroll: 0 });

/**
 * Goes to an address: one of the site's pages in place, anything else as a normal page load.
 * `replace` takes the current history entry's place, as for a redirect.
 */
export function navigate(href: string, replace = false) {
  const url = new URL(href, window.location.href);
  const page = sitePageOf(url, window.location.origin);
  if (!page) {
    window.location.assign(url.href);
    return;
  }
  url.pathname = localHref(page);
  keepScroll();
  if (isMalformed(url.hash)) url.hash = "";
  if (replace) window.history.replaceState(newEntry(), "", url.href);
  else window.history.pushState(newEntry(), "", url.href);
  settle("link");
}

/**
 * Rewrites this page's own address, as a filter or a tab does, without a new history entry and
 * without opening the page anew; the back button and a shared link then find it as it was left.
 */
export function replaceAddress(href: string) {
  window.history.replaceState(window.history.state, "", href);
  settle("replace");
}

/** Whether a click on a link is one the browser would follow by loading another page in this tab. */
function followsInPlace(event: MouseEvent, link: HTMLAnchorElement): boolean {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return false;
  if ((link.target && link.target !== "_self") || link.hasAttribute("download")) return false;
  const url = new URL(link.href);
  if (!sitePageOf(url, window.location.origin)) return false;
  // A link to a section of this same page only scrolls, as it always has.
  return !(url.pathname === window.location.pathname && url.search === window.location.search && url.hash);
}

let started = false;

/** Starts following the site's links in place. Once per tab; the address bar, back and forward keep working. */
export function startNavigation() {
  if (started) return;
  started = true;
  // The site puts the window where it belongs once a page has drawn; the browser would do it too early.
  window.history.scrollRestoration = "manual";
  dropMalformedFragment();
  if (entryState().id === undefined) window.history.replaceState({ ...window.history.state, id: crypto.randomUUID() }, "");
  window.addEventListener(
    "scroll",
    () => {
      const { id } = entryState();
      if (id !== undefined) positions.set(id, window.scrollY);
    },
    { passive: true },
  );
  document.addEventListener("click", (event) => {
    const link = event.target instanceof Element ? event.target.closest("a") : null;
    if (!link || !followsInPlace(event, link)) return;
    event.preventDefault();
    navigate(link.href);
  });
  // A search form that sends its words to one of the site's pages, as the home page's does, opens it in place too.
  document.addEventListener("submit", (event) => {
    const form = event.target;
    if (event.defaultPrevented || !(form instanceof HTMLFormElement) || form.method !== "get" || (form.target && form.target !== "_self")) return;
    const url = new URL(form.action);
    if (!sitePageOf(url, window.location.origin)) return;
    event.preventDefault();
    url.search = "";
    for (const [name, value] of new FormData(form, event.submitter)) if (!(value instanceof File)) url.searchParams.append(name, value);
    navigate(url.href);
  });
  window.addEventListener("popstate", () => {
    dropMalformedFragment();
    settle("history");
  });
  // Leaving the site, or reloading, the entry keeps where the visitor was.
  window.addEventListener("pagehide", keepScroll);
}

/**
 * Loads this address afresh, once: a deploy replaces the site's files, and a tab opened before it
 * cannot fetch the old ones. Returns false when it already tried for this address, so a file missing
 * for another reason does not reload the tab forever.
 */
export function reloadForUpdate(): boolean {
  try {
    if (sessionStorage.getItem("reloaded-for-update") === window.location.href) return false;
    sessionStorage.setItem("reloaded-for-update", window.location.href);
  } catch {
    return false;
  }
  window.location.reload();
  return true;
}

/* ---------- Arriving ---------- */

/** How long a page is given to grow tall enough for the place it is scrolled to. */
const SCROLL_PATIENCE_MS = 1500;

/** What the visitor does that means they are scrolling on their own, and placing the window stops. */
const VISITOR_INPUT = ["wheel", "touchmove", "keydown"] as const;

/** Stops the placing still trying, when a newer page arrives before it is done. */
let cancelPlacement: () => void = () => undefined;

/**
 * Puts the window where the visitor expects it on a page that has just drawn: at the section a link
 * names, back where they were with the back and forward buttons, or at the top. Pages draw what they
 * read as it arrives, so this tries again for a moment until the page is tall enough or the section
 * exists, and stops as soon as the visitor scrolls on their own.
 */
export function placeWindow(location: SiteLocation) {
  cancelPlacement();
  // Back where the visitor was with the back and forward buttons; at the section a link names, or the top, otherwise.
  const returning = location.arrival === "history";
  const section = returning ? "" : sectionOf(location.hash);
  const target = returning ? location.scroll : 0;
  const deadline = Date.now() + SCROLL_PATIENCE_MS;
  let frame = 0;
  const done = () => {
    cancelAnimationFrame(frame);
    for (const input of VISITOR_INPUT) window.removeEventListener(input, done);
    cancelPlacement = () => undefined;
  };
  cancelPlacement = done;
  for (const input of VISITOR_INPUT) window.addEventListener(input, done, { passive: true });
  const attempt = () => {
    const element = section ? document.getElementById(section) : null;
    if (element) element.scrollIntoView({ block: "start" });
    else window.scrollTo(0, section ? 0 : target);
    const placed = section ? element !== null : Math.abs(window.scrollY - target) < 2;
    if (placed || Date.now() >= deadline) done();
    else frame = requestAnimationFrame(attempt);
  };
  attempt();
}

/**
 * A fragment that is not valid percent-encoding names nothing, and code that decodes it throws: Kumo's
 * table of contents does, on the start page. The site drops one from the address before any page reads it.
 */
const isMalformed = (hash: string) => hash.length > 1 && sectionOf(hash) === "";

function dropMalformedFragment() {
  if (isMalformed(window.location.hash)) window.history.replaceState(window.history.state, "", `${window.location.pathname}${window.location.search}`);
}

/** The element a fragment names, or none for a fragment that is not valid percent-encoding. */
export function sectionOf(hash: string): string {
  try {
    return decodeURIComponent(hash.slice(1));
  } catch {
    return "";
  }
}

/**
 * Counts a page shown in place as the visit it is. The kernel counts page views as it serves a
 * page's file and leaves the site's own reads of the API out; this asks for the page's headers only,
 * marked as a page view, so a visit counts the same however the visitor got there.
 */
export function countPageView() {
  void fetch(window.location.href, { method: "HEAD", headers: { [PAGE_VIEW_HEADER]: "1" }, keepalive: true }).catch(() => undefined);
}
