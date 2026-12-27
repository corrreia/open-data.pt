import { ChevronDownIcon, LocateFixedIcon, LoaderCircleIcon, SearchIcon, SparklesIcon, Volume2Icon, VolumeXIcon } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Depth, LEVELS } from "./components/Depth.tsx";
import { PlaceSearch } from "./components/PlaceSearch.tsx";
import { type Pretence, Pretend } from "./components/Pretend.tsx";
import { Button } from "./components/ui/button.tsx";
import { type Here, useHere } from "./here.ts";
import { Land } from "./levels/Land.tsx";
import { MapLevel } from "./levels/Map.tsx";
import { Sea } from "./levels/Sea.tsx";
import { Sky } from "./levels/Sky.tsx";
import { Under } from "./levels/Under.tsx";
import { cn } from "./lib/cn.ts";
import { locate } from "./lib/locate.ts";
import { go, usePath } from "./lib/router.tsx";
import { load, save } from "./lib/store.ts";
import { FIRST_PLACE, type Place, PLACES } from "./places.ts";
import { sunPosition, sunTimes } from "./sun.ts";
import { setSound, thunder } from "./world/sound.ts";
import { Stage, useWorld } from "./world/Stage.tsx";

const placeNamed = (slug: string | null | undefined): Place | undefined => PLACES.find((place) => place.slug === slug);
/** How long the eye waits in orbit for the reader's answer before it comes down on Lisbon anyway. */
const PATIENCE_MS = 6000;

/** Follows the page down: the world is told how deep it is, and the light in the navigation slides along. */
function useDepth(mapped: boolean, sections: React.RefObject<(HTMLElement | null)[]>, light: React.RefObject<HTMLSpanElement | null>): number {
  const world = useWorld();
  const [level, setLevel] = useState(0);
  useEffect(() => {
    const read = (): void => {
      if (mapped) {
        if (light.current !== null) {
          delete light.current.dataset["live"];
          light.current.style.transform = "translateX(0%)";
        }
        return;
      }
      const height = window.innerHeight;
      const deep = sections.current.slice(1).reduce((sum, section) => {
        const top = section?.getBoundingClientRect().top ?? height;
        return sum + Math.max(0, Math.min(1, (height - top) / (height * 0.86)));
      }, 0);
      setLevel(deep);
      world?.setLevel(deep);
      if (light.current !== null) light.current.style.transform = `translateX(${(1 + deep) * 100}%)`;
    };
    read();
    // Once the light has travelled from the map it keeps to the finger.
    const timer = setTimeout(() => {
      if (!mapped) light.current?.setAttribute("data-live", "");
    }, 600);
    window.addEventListener("scroll", read, { passive: true });
    window.addEventListener("resize", read);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("scroll", read);
      window.removeEventListener("resize", read);
    };
  }, [world, mapped, sections, light]);
  return level;
}

function Descent(props: {
  here: Here;
  pretence: Pretence | undefined;
  hint: string | undefined;
  moment: Date | undefined;
  onMoment: (moment: Date | undefined) => void;
  onReal: () => void;
  sections: React.RefObject<(HTMLElement | null)[]>;
}) {
  const { here, sections } = props;
  return (
    <main id="conteudo" tabIndex={-1} className="relative z-10 overflow-x-clip outline-none">
      <div ref={(element) => void (sections.current[0] = element)}>
        <Sky here={here} moment={props.moment} onMoment={props.onMoment} pretence={props.pretence} onReal={props.onReal} hint={props.hint} />
      </div>
      {/* Air between the sky and the land, to fall through. */}
      <div aria-hidden="true" className="h-[30svh]" />
      <section aria-label="Terra" ref={(element) => void (sections.current[1] = element)}>
        <Land here={here} />
      </section>
      <section aria-label="Mar" ref={(element) => void (sections.current[2] = element)}>
        <Sea here={here} />
      </section>
      <section aria-label="Subsolo" ref={(element) => void (sections.current[3] = element)}>
        <Under />
        <footer className="mx-auto grid max-w-6xl gap-2 px-5 pt-6 pb-[calc(6rem+env(safe-area-inset-bottom))] text-sm text-white/75 sm:px-8 [&_a]:font-semibold [&_a]:text-white [&_a]:underline [&_a]:underline-offset-4">
          <p className="max-w-[70ch]">
            Dados do Instituto Português do Mar e da Atmosfera, lidos em <a href="https://open-data.pt/pt/">open-data.pt</a>. O céu desenhado é uma interpretação desses dados. Este
            site não é do IPMA: para decisões que dependam do tempo, consulte <a href="https://www.ipma.pt/">ipma.pt</a>.
          </p>
          <p>
            <a href="/credits/">Fontes e créditos</a>
          </p>
        </footer>
      </section>
    </main>
  );
}

function Site() {
  const path = usePath();
  const world = useWorld();
  const [first, second] = path.split("/").filter((part) => part !== "");
  const mapped = first === "mapa";
  const linked = first === "local" ? placeNamed(second) : undefined;
  const [kept, setKept] = useState(() => placeNamed(load("place")));
  const place = linked ?? kept ?? FIRST_PLACE;
  const here = useHere(place);

  const [searching, setSearching] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [pretence, setPretence] = useState<Pretence>();
  const [moment, setMoment] = useState<Date>();
  const [sound, setLoud] = useState(false);
  /** Whether the reader is still being asked where they are. */
  const [asking, setAsking] = useState(false);
  const [hint, setHint] = useState<string>();

  const sections = useRef<(HTMLElement | null)[]>([]);
  const light = useRef<HTMLSpanElement>(null);
  const level = useDepth(mapped, sections, light);

  const settle = useCallback((chosen: Place, located: boolean): void => {
    save("place", chosen.slug);
    save("located", located ? "yes" : undefined);
    setKept(chosen);
    setHint(undefined);
    setMoment(undefined);
    if (window.location.pathname.startsWith("/local/")) go(`/local/${chosen.slug}`);
  }, []);

  // Asked at once, as the page opens: by whoever has never said where they are, and by whoever last said "here", who may have moved.
  const asked = useRef(false);
  useEffect(() => {
    if (asked.current) return;
    asked.current = true;
    if (linked !== undefined || (kept !== undefined && load("located") === null)) return;
    setAsking(true);
    const timer = setTimeout(() => setAsking(false), PATIENCE_MS);
    locate()
      .then(
        (found) => settle(found, true),
        () => {
          if (kept === undefined) setHint("Sem a sua localização, começamos por Lisboa. Toque no nome para escolher outro concelho.");
        },
      )
      .finally(() => {
        clearTimeout(timer);
        setAsking(false);
      });
  }, [linked, kept, settle]);

  const waiting = asking && kept === undefined;
  useEffect(() => {
    if (!waiting && !mapped) world?.arrive();
  }, [world, waiting, mapped]);
  useEffect(() => world?.setPlace(place), [world, place]);
  const wasMapped = useRef(mapped);
  useEffect(() => {
    if (mapped || wasMapped.current) world?.setMapped(mapped);
    wasMapped.current = mapped;
  }, [world, mapped]);
  useEffect(() => {
    if (world === undefined) return;
    world.onStrike = thunder;
  }, [world]);

  useEffect(() => {
    document.title = mapped ? "Mapa · Tempo em Portugal" : `Tempo em ${place.name}`;
  }, [mapped, place]);

  const dive = useCallback((to: number, smooth: boolean): void => {
    const section = sections.current[to];
    if (section === null || section === undefined) return;
    // The land starts under a stretch of air, which is where its level is reached.
    const top = to === 0 ? 0 : section.getBoundingClientRect().top + window.scrollY - (to === 1 ? 20 : 0);
    window.scrollTo({ top, behavior: smooth && !window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "smooth" : "instant" });
  }, []);

  // An address says how deep to start. What fills the levels arrives later and pushes them down, so the page holds on to its level for a while.
  const target = LEVELS.findIndex((each) => each.path === `/${first ?? ""}`);
  const [holding, setHolding] = useState(target > 0);
  useLayoutEffect(() => {
    if (mapped || target <= 0 || !holding) return;
    dive(target, false);
    const watch = new ResizeObserver(() => dive(target, false));
    for (const section of sections.current) if (section !== null) watch.observe(section);
    const release = (): void => setHolding(false);
    for (const touch of ["wheel", "touchstart", "keydown", "pointerdown"] as const) window.addEventListener(touch, release, { once: true, passive: true });
    return () => {
      watch.disconnect();
      for (const touch of ["wheel", "touchstart", "keydown", "pointerdown"] as const) window.removeEventListener(touch, release);
    };
  }, [mapped, target, holding, dive]);

  const descend = (to: number): void => {
    setHolding(false);
    if (mapped || first === "local") {
      go(linked === undefined ? "/" : `/local/${place.slug}`);
      requestAnimationFrame(() => dive(to, !mapped));
    } else dive(to, true);
  };

  const pretend = (chosen: Pretence | undefined): void => {
    setPretence(chosen);
    if (chosen === undefined) return setMoment(undefined);
    // Sunshine at night would be a poor show: it is moved to the last good light of the day.
    if (chosen.sunny && sunPosition(here.now, place.longitude, place.latitude).elevation < 6) {
      setMoment(new Date(sunTimes(here.now, place.longitude, place.latitude).set.getTime() - 100 * 60_000));
    }
    setPlaying(false);
    dive(0, true);
  };

  return (
    <>
      <a
        href="#conteudo"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-full focus:bg-white focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-slate-900"
      >
        Saltar para o conteúdo
      </a>
      <header className="fixed inset-x-0 top-0 z-30 grid gap-2 px-3 pt-[calc(0.75rem+env(safe-area-inset-top))] sm:px-5">
        <div className="flex items-center gap-2">
          <Button className="mr-auto min-w-0 shrink pr-3 text-base" onClick={() => setSearching(true)}>
            {asking ? <LoaderCircleIcon aria-label="À procura de onde está" className="animate-spin" /> : null}
            <span className="truncate">{waiting ? "Onde está?" : place.name}</span>
            <ChevronDownIcon />
            <span className="sr-only">, mudar de concelho</span>
          </Button>
          <Button
            size="icon"
            aria-label="Usar a minha localização"
            title="Usar a minha localização"
            onClick={() => {
              setAsking(true);
              locate()
                .then(
                  (found) => settle(found, true),
                  (error: Error) => setHint(error.message),
                )
                .finally(() => setAsking(false));
            }}
          >
            <LocateFixedIcon />
          </Button>
          <Button size="icon" className="max-sm:hidden" aria-label="Procurar um concelho" title="Procurar um concelho" onClick={() => setSearching(true)}>
            <SearchIcon />
          </Button>
          <Button
            size="icon"
            aria-pressed={sound}
            aria-label={sound ? "Desligar o som" : "Ligar o som"}
            title={sound ? "Desligar o som" : "Ligar o som"}
            onClick={() => {
              setSound(!sound);
              setLoud(!sound);
            }}
          >
            {sound ? <Volume2Icon /> : <VolumeXIcon />}
          </Button>
          {mapped ? null : (
            <Button
              size="icon"
              aria-expanded={playing}
              aria-label="Brincar com o tempo"
              title="Brincar com o tempo"
              className={cn(playing && "bg-white text-slate-900 hover:bg-white")}
              onClick={() => setPlaying(!playing)}
            >
              <SparklesIcon />
            </Button>
          )}
        </div>
        {playing && !mapped ? (
          <div className="animate-in justify-self-end duration-200 fade-in-0 slide-in-from-top-2 max-sm:w-full">
            <Pretend chosen={pretence} onChoose={pretend} />
          </div>
        ) : null}
      </header>

      {mapped ? (
        <MapLevel layer={second} place={place} />
      ) : (
        <Descent here={here} pretence={pretence} hint={hint} moment={moment} onMoment={setMoment} onReal={() => pretend(undefined)} sections={sections} />
      )}
      <Depth mapped={mapped} level={level} light={light} onLevel={descend} />

      <PlaceSearch
        open={searching}
        onOpenChange={setSearching}
        onChoose={(chosen, located) => {
          settle(chosen, located);
          if (mapped) go("/");
          window.scrollTo({ top: 0 });
        }}
      />
    </>
  );
}

export function App() {
  const mapped = usePath().startsWith("/mapa");
  return (
    <Stage mapped={mapped}>
      <Site />
    </Stage>
  );
}
