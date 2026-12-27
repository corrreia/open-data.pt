import { ORIGINS, SITE, titleOf } from "../worker/language.ts";
import { LANGUAGE, say } from "./language.ts";
import { ChevronDownIcon, ChevronUpIcon, SearchIcon } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Days } from "./components/Days.tsx";
import { Details, TABS } from "./components/Details.tsx";
import { Now } from "./components/Now.tsx";
import { PlaceSearch } from "./components/PlaceSearch.tsx";
import type { Pretence } from "./components/Pretend.tsx";
import { Tools } from "./components/Tools.tsx";
import { Button } from "./components/ui/button.tsx";
import { burningAt } from "./fires.ts";
import { useHere } from "./here.ts";
import { locate } from "./lib/locate.ts";
import { go, usePath } from "./lib/router.tsx";
import { load, save } from "./lib/store.ts";
import { LayerView } from "./map/LayerView.tsx";
import { LAYERS } from "./map/layers.tsx";
import { Places } from "./map/Places.tsx";
import { FIRST_PLACE, nearest, type Place, PLACES } from "./places.ts";
import { middayOf, weatherNow, weatherOn } from "./scene.ts";
import { sunPosition, sunTimes } from "./sun.ts";
import { setAir, thunder } from "./world/sound.ts";
import { Stage, useWorld } from "./world/Stage.tsx";
import type { Weather } from "./world/world.ts";

/** The map is the site: it fills the screen and is there to be moved, and the few things written over it are what one came to know. */

const placeNamed = (slug: string | null | undefined): Place | undefined => PLACES.find((place) => place.slug === slug);
/** A tap farther from every municipality than this was at the sea. */
const TAPPED_KM = 40;
/** A fire this near is worth saying. */
const SMELT_KM = 60;
/** How long the first flight takes, from over the whole country down to the place. */
const ARRIVAL_SECONDS = 4.5;

function Site() {
  const path = usePath();
  const world = useWorld();
  const [first, second] = path.split("/").filter((part) => part !== "");
  const layer = first === "mapa" ? (LAYERS.find((each) => each.slug === second)?.slug ?? LAYERS[0]?.slug) : undefined;
  const linked = first === "local" ? placeNamed(second) : undefined;
  const tab = TABS.find((each) => each.value === first)?.value;
  const [kept, setKept] = useState(() => linked ?? placeNamed(load("place")));
  /** Where the reader is, or chose; none until either is known. */
  const known = linked ?? kept;
  const here = useHere(known ?? FIRST_PLACE);
  const { place } = here;

  const [searching, setSearching] = useState(false);
  const [reading, setReading] = useState(tab !== undefined);
  const [pretence, setPretence] = useState<Pretence>();
  const [chosenDay, setChosenDay] = useState<string>();
  const [locating, setLocating] = useState(false);
  const [hint, setHint] = useState<string>();
  /** The place the map last flew to, so that it does not fly again to where it is. */
  const flown = useRef<Place>(undefined);
  /** How many times a place has been settled on, so that an answer can tell whether another came before it. */
  const choices = useRef(0);
  const drawn = useRef(world);
  drawn.current = world;

  const settle = useCallback(
    (chosen: Place, located: boolean): void => {
      choices.current++;
      save("place", chosen.slug);
      save("located", located ? "yes" : undefined);
      setKept(chosen);
      setHint(undefined);
      if (window.location.pathname.startsWith("/local/")) go(`/local/${chosen.slug}`);
    },
    [setKept],
  );
  const find = useCallback(
    (asked: boolean): void => {
      setLocating(true);
      const before = choices.current;
      locate()
        .then(
          (found) => {
            // A place chosen by hand in the meantime is what the reader wants.
            if (choices.current !== before) return;
            // Whoever is asked for by a press is flown to again, wherever the map had been taken. An answer nobody pressed for moves no map that a hand has moved.
            if (asked) flown.current = undefined;
            else if (drawn.current?.held === true) flown.current = found;
            settle(found, true);
            if (asked && window.location.pathname.startsWith("/mapa")) go("/");
          },
          (error: Error) => {
            if (asked) setHint(error.message);
          },
        )
        .finally(() => setLocating(false));
    },
    [settle],
  );

  // Asked at once, as the page opens: by whoever has never said where they are, and by whoever last said "here", who may have moved.
  const asked = useRef(false);
  useEffect(() => {
    if (asked.current) return;
    asked.current = true;
    if (linked === undefined && (kept === undefined || load("located") !== null)) find(false);
  }, [linked, kept, find]);

  // An address of its own opens the drawer, also when it is come back to.
  useEffect(() => setReading(tab !== undefined), [tab]);

  // The day to come that is shown, for as long as it is one.
  const day = here.days.find((each) => each.forecastDate === chosenDay && each.forecastDate > here.today);
  const weather = pretence?.weather ?? (day === undefined ? weatherNow(here) : weatherOn(day));
  const written = JSON.stringify(weather);
  useEffect(() => {
    // SAFETY: the same weather, written out above so that an equal one is not set again.
    const next = JSON.parse(written) as Partial<Weather>;
    world?.setWeather(next);
    setAir(next.rain ?? 0, next.wind ?? 10);
  }, [world, written]);

  // Sunshine at night would be a poor show: it is moved to the last good light of the day.
  const dark = pretence?.sunny === true && sunPosition(here.now, place.longitude, place.latitude).elevation < 6;
  const at = dark ? sunTimes(here.now, place.longitude, place.latitude).set.getTime() - 100 * 60_000 : (day === undefined ? here.now : middayOf(day.forecastDate)).getTime();
  useEffect(() => world?.setTime(new Date(at)), [world, at]);

  // Real fires have no place in made-up weather, nor in a day that has yet to come.
  const real = pretence === undefined && day === undefined;
  const fires = useMemo(() => (real ? burningAt(here.sightings, here.now.getTime()) : []), [here.sightings, here.now, real]);
  useEffect(() => world?.setFires(fires), [world, fires]);
  const fire = nearest(place, fires);

  useEffect(() => world?.setPlace(place), [world, place]);
  const layered = layer !== undefined;
  useEffect(() => world?.setLayered(layered), [world, layered]);
  useEffect(() => {
    if (world === undefined) return;
    if (layered) {
      flown.current = undefined;
      return;
    }
    if (known === undefined || flown.current === known) return;
    // The long flight down is for whoever is only watching: a place that was tapped is gone to at once.
    const arriving = flown.current === undefined && !world.held;
    flown.current = known;
    world.goTo(known, arriving ? ARRIVAL_SECONDS : undefined);
  }, [world, known, layered]);

  useEffect(() => {
    if (world === undefined) return;
    world.onStrike = thunder;
    world.onTap = (position) => {
      if (position === undefined || window.location.pathname.startsWith("/mapa")) return;
      const found = nearest({ longitude: position[0], latitude: position[1] }, PLACES);
      if (found !== undefined && found.km < TAPPED_KM) settle(found.item, false);
    };
  }, [world, settle]);

  useEffect(() => {
    document.title = layered ? `${say("Mapa", "Map")} · ${SITE[LANGUAGE].title}` : known === undefined ? SITE[LANGUAGE].title : titleOf(LANGUAGE, known.name);
  }, [layered, known]);

  return (
    <>
      <a
        href="#conteudo"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-full focus:bg-white focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-slate-900"
      >
        {say("Saltar para o conteúdo", "Skip to content")}
      </a>
      {layered ? (
        <LayerView layer={layer} place={place} />
      ) : (
        <main id="conteudo" tabIndex={-1} className="outline-none">
          <Places here={here} chosen={known} day={day?.forecastDate} pretending={pretence !== undefined} onChoose={(chosen) => settle(chosen, false)} />
          {/* A breath of shade behind the words, for when what is behind them is snow or a cloud in the sun. */}
          <div
            aria-hidden="true"
            className="pointer-events-none fixed top-0 left-0 z-10 h-[26rem] w-[34rem] max-w-full bg-[radial-gradient(ellipse_at_0%_0%,rgb(8_24_48/0.5),rgb(8_24_48/0.22)_45%,transparent_72%)]"
          />
          <div className="pointer-events-none fixed inset-x-0 top-0 z-20 grid justify-items-start gap-3 pt-[calc(0.75rem+env(safe-area-inset-top))] pr-17 pl-3 sm:pl-5">
            <Button className="pointer-events-auto max-w-full text-base" onClick={() => setSearching(true)}>
              {known === undefined ? <SearchIcon /> : null}
              <span className="truncate">{known?.name ?? say("Escolher um sítio", "Choose a place")}</span>
              {known === undefined ? null : <ChevronDownIcon />}
              <span className="sr-only">{say(", mudar de concelho", ", change municipality")}</span>
            </Button>
            {known === undefined ? (
              <p data-over-map className="max-w-[18ch] pl-1.5 text-2xl leading-tight font-bold text-shadow-sky">
                {locating ? say("À procura de onde está…", "Finding where you are…") : say("Toque num sítio para ver o tempo lá.", "Tap a place to see its weather.")}
              </p>
            ) : (
              <Now here={here} day={day} pretence={pretence} fire={fire !== undefined && fire.km < SMELT_KM ? fire : undefined} onReal={() => setPretence(undefined)} />
            )}
            <p role="status" className="max-w-[34ch] pl-1.5 text-sm font-semibold text-shadow-sky empty:hidden">
              {hint}
            </p>
          </div>
          {known === undefined ? null : (
            <div className="pointer-events-none fixed inset-x-0 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-20 mx-auto grid max-w-xl justify-items-center gap-2 px-3">
              <Button size="sm" className="pointer-events-auto pr-3" aria-expanded={reading} onClick={() => setReading(true)}>
                {say("Mais", "More")}
                <span className="sr-only">{say(" sobre o tempo, o mar e os sismos", " about the weather, the sea and earthquakes")}</span>
                <ChevronUpIcon />
              </Button>
              {pretence === undefined ? <Days days={here.days} today={here.today} chosen={day?.forecastDate} onChoose={setChosenDay} /> : null}
            </div>
          )}
          <Details
            here={here}
            first={tab}
            open={reading}
            onOpenChange={(open) => {
              setReading(open);
              if (!open && tab !== undefined) go("/");
            }}
          />
        </main>
      )}
      <Tools
        layer={layer}
        locating={locating}
        elsewhere={`${ORIGINS[LANGUAGE === "en" ? "pt" : "en"]}${path === "/" && known !== undefined ? `/local/${known.slug}` : path}`}
        onLocate={() => find(true)}
        pretence={pretence}
        onPretend={(chosen) => {
          setPretence(chosen);
          setChosenDay(undefined);
        }}
      />

      <PlaceSearch
        open={searching}
        onOpenChange={setSearching}
        onChoose={(chosen, located) => {
          flown.current = undefined;
          settle(chosen, located);
        }}
      />
    </>
  );
}

export function App() {
  return (
    <Stage>
      <Site />
    </Stage>
  );
}
