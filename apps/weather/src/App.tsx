import { CloudSunIcon, HouseIcon, MapIcon, MonitorIcon, MoonIcon, SearchIcon, SunIcon, TriangleAlertIcon, WavesIcon, ActivityIcon, type LucideIcon } from "lucide-react";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { PlaceSearch } from "./components/PlaceSearch.tsx";
import { Pending } from "./components/ui.tsx";
import { Button } from "./components/ui/button.tsx";
import { cn } from "./lib/cn.ts";
import { go, Link, usePath } from "./lib/router.tsx";
import { load, save } from "./lib/store.ts";
import { setTheme, type Theme, useTheme } from "./lib/theme.ts";
import { Earth } from "./pages/Earth.tsx";
import { Sea } from "./pages/Sea.tsx";
import { Today } from "./pages/Today.tsx";
import { Warnings } from "./pages/Warnings.tsx";
import { FIRST_PLACE, type Place, PLACES } from "./places.ts";

// The map brings three.js with it, most of what the site weighs: nothing else waits for it.
const MapPage = lazy(async () => ({ default: (await import("./pages/MapPage.tsx")).MapPage }));

/** The site's pages: few enough to stand in a row under a thumb. */
const PAGES: { path: string; name: string; Icon: LucideIcon }[] = [
  { path: "/", name: "Tempo", Icon: HouseIcon },
  { path: "/mapa", name: "Mapa", Icon: MapIcon },
  { path: "/avisos", name: "Avisos", Icon: TriangleAlertIcon },
  { path: "/mar", name: "Mar", Icon: WavesIcon },
  { path: "/sismos", name: "Sismos", Icon: ActivityIcon },
];

const placeNamed = (slug: string | null | undefined): Place | undefined => PLACES.find((place) => place.slug === slug);

const THEMES: { theme: Theme; name: string; Icon: LucideIcon }[] = [
  { theme: "system", name: "igual ao do dispositivo", Icon: MonitorIcon },
  { theme: "light", name: "claro", Icon: SunIcon },
  { theme: "dark", name: "escuro", Icon: MoonIcon },
];

/** Goes round the three themes. */
function ThemeButton() {
  const theme = useTheme();
  const at = THEMES.findIndex((each) => each.theme === theme);
  const now = THEMES[at] ?? { name: "", Icon: MonitorIcon };
  const next = THEMES[(at + 1) % THEMES.length];
  return (
    <Button variant="ghost" size="icon" aria-label={`Tema ${now.name}. Mudar para ${next?.name}`} title={`Tema ${now.name}`} onClick={() => setTheme(next?.theme ?? "system")}>
      <now.Icon />
    </Button>
  );
}

function Nav(props: { here: string; className: string; item: string; active: string }) {
  return (
    <nav aria-label="Páginas" className={props.className}>
      {PAGES.map(({ path, name, Icon }) => (
        <Link
          key={path}
          href={path}
          aria-current={path === props.here ? "page" : undefined}
          className={cn("-outline-offset-2 transition-colors", props.item, path === props.here ? props.active : "text-muted-foreground hover:text-foreground")}
        >
          <Icon aria-hidden="true" />
          {name}
        </Link>
      ))}
    </nav>
  );
}

export function App() {
  const path = usePath();
  const [first, second] = path.split("/").filter((part) => part !== "");
  const linked = first === "local" ? placeNamed(second) : undefined;
  const [kept, setKept] = useState(() => placeNamed(load("place")));
  const place = linked ?? kept ?? FIRST_PLACE;
  const here = PAGES.find((page) => page.path === `/${first ?? ""}`)?.path ?? "/";
  const onMap = here === "/mapa";
  const [searching, setSearching] = useState(false);
  // Once opened the map stays, out of sight, so that coming back to it is immediate.
  const [mapped, setMapped] = useState(onMap);
  if (onMap && !mapped) setMapped(true);
  const main = useRef<HTMLElement>(null);
  const opened = useRef(path);

  useEffect(() => {
    const name = PAGES.find((page) => page.path === here)?.name;
    document.title = here === "/" ? `Tempo em ${place.name}` : `${name} · Tempo em Portugal`;
  }, [here, place]);

  useEffect(() => {
    // Whoever is reading by ear or by key starts at the new page's top; the first page is already there.
    if (opened.current !== path) main.current?.focus({ preventScroll: true });
    opened.current = path;
  }, [path]);

  const choose = (chosen: Place): void => {
    save("place", chosen.slug);
    setKept(chosen);
    go(`/local/${chosen.slug}`);
    window.scrollTo({ top: 0 });
  };
  const search = (): void => setSearching(true);

  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#conteudo"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-card focus:px-3 focus:py-2 focus:text-sm focus:font-medium"
      >
        Saltar para o conteúdo
      </a>

      <header className="sticky top-0 z-30 border-b bg-background/85 pt-[env(safe-area-inset-top)] backdrop-blur-lg">
        <div className="mx-auto flex h-14 w-full max-w-6xl items-center gap-2 px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2 font-bold tracking-tight [font-stretch:112%]">
            <CloudSunIcon aria-hidden="true" className="size-5 text-primary" />
            <span className="max-[22rem]:sr-only">Tempo em Portugal</span>
          </Link>
          <Nav
            here={here}

            className="ml-6 hidden gap-1 lg:flex"
            item="flex h-9 items-center gap-2 rounded-lg px-3 text-sm font-medium [&_svg]:size-4"
            active="bg-secondary text-foreground"
          />
          <div className="ml-auto flex items-center gap-1">
            <Button variant="outline" size="sm" className="hidden text-muted-foreground lg:inline-flex" onClick={search}>
              <SearchIcon /> Procurar um concelho
            </Button>
            <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Procurar um concelho" onClick={search}>
              <SearchIcon />
            </Button>
            <ThemeButton />
          </div>
        </div>
      </header>

      <main id="conteudo" ref={main} tabIndex={-1} className="flex min-w-0 flex-1 flex-col outline-none">
        {here === "/" ? <Today key={place.code} place={place} chosen={linked !== undefined || kept !== undefined} onSearch={search} /> : null}
        {mapped ? (
          <Suspense fallback={onMap ? <Pending what="o mapa" className="h-[calc(100dvh-9rem)] rounded-none" /> : null}>
            <MapPage shown={onMap} layer={onMap ? second : undefined} />
          </Suspense>
        ) : null}
        {here === "/avisos" ? <Warnings place={place} /> : null}
        {here === "/mar" ? <Sea place={place} /> : null}
        {here === "/sismos" ? <Earth /> : null}
      </main>

      {onMap ? null : (
        <footer className="border-t">
          <div className="mx-auto flex w-full max-w-6xl flex-wrap justify-between gap-x-8 gap-y-2 px-4 py-6 text-sm text-muted-foreground sm:px-6 [&_a]:text-primary [&_a]:underline [&_a]:underline-offset-2">
            <p className="max-w-[70ch]">
              Dados do Instituto Português do Mar e da Atmosfera, lidos em <a href="https://open-data.pt/pt/">open-data.pt</a>. Este site não é do IPMA: para decisões que dependam
              do tempo, consulte <a href="https://www.ipma.pt/">ipma.pt</a>.
            </p>
            <a href="/credits/">Fontes e créditos</a>
          </div>
        </footer>
      )}

      {/* The bar stands over the page's end, and this keeps the end clear of it. */}
      <div aria-hidden="true" className="h-[calc(4rem+env(safe-area-inset-bottom))] shrink-0 lg:hidden" />
      <Nav
        here={here}

        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t bg-background/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-lg lg:hidden"
        item="flex h-16 flex-col items-center justify-center gap-1 text-xs font-medium [&_svg]:size-5"
        active="text-primary"
      />

      <PlaceSearch open={searching} onOpenChange={setSearching} onChoose={choose} />
    </div>
  );
}
