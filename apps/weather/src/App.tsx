import { ORIGINS, SITE, titleOf } from "../worker/language.ts";
import { LANGUAGE, say } from "./language.ts";
import { ChevronDownIcon, SearchIcon } from "lucide-react";
import { type ReactNode, startTransition, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Days } from "./components/Days.tsx";
import { Details, SECTIONS } from "./components/Details.tsx";
import { Foot } from "./components/Foot.tsx";
import { Now } from "./components/Now.tsx";
import { PlaceSearch } from "./components/PlaceSearch.tsx";
import { Tools } from "./components/Tools.tsx";
import { Button } from "./components/ui/button.tsx";
import { type Burning, burningAt } from "./fires.ts";
import { useHere } from "./here.ts";
import { locate } from "./lib/locate.ts";
import { go, usePath } from "./lib/router.tsx";
import { load, save } from "./lib/store.ts";
import { Card } from "./map/Card.tsx";
import { happening } from "./map/happening.tsx";
import { LayerView } from "./map/LayerView.tsx";
import { LAYERS } from "./map/layers.tsx";
import { Places } from "./map/Places.tsx";
import { distanceKm, FIRST_PLACE, nearest, type Place, PLACES } from "./places.ts";
import { middayOf, weatherNow, weatherOn } from "./scene.ts";
import { setAir, thunder } from "./world/sound.ts";
import { Stage, useWorld } from "./world/Stage.tsx";
import type { Weather } from "./world/world.ts";

/** The map is the site: it fills the screen and is there to be moved, and the few things written over it are what one came to know. */

const placeNamed = (slug: string | null | undefined): Place | undefined => PLACES.find((place) => place.slug === slug);
/** A tap farther from every municipality than this was at the sea. */
const TAPPED_KM = 40;
/** A fire this near is worth saying. */
const SMELT_KM = 60;
/** The place under the middle of the map changes when another is nearer by this much, so that between two of them it does not go back and forth. */
const NEARER_KM = 1.5;
/** How far the map has to be moved for it to have gone somewhere, as a share of how far off it is looked at from. */
const MOVED_SHARE = 0.04;
/** How often, at most, the weather catches up with a map that is being moved. */
const FOLLOW_MS = 250;
/** Nearer than this the map is left where it is when a layer is put away. */
const NEAR_KM = 130;
/** How the land is looked at when a layer is taken to a place: from high enough to see what is round it. */
const LAYER_VIEW = { distance: 140, tilt: 0.95 };
/** How long the first flight takes, from over the whole country down to the place. */
const ARRIVAL_SECONDS = 4.5;

function Site() {
  const path = usePath();
  const world = useWorld();
  const [first, second] = path.split("/").filter((part) => part !== "");
  const layer = first === "mapa" ? (LAYERS.find((each) => each.slug === second)?.slug ?? LAYERS[0]?.slug) : undefined;
  const linked = first === "local" ? placeNamed(second) : undefined;
  const tab = SECTIONS.find((each) => each === first);
  const [kept, setKept] = useState(() => linked ?? placeNamed(load("place")));
  /** Where the reader is, or chose; none until either is known. */
  const chosen = linked ?? kept;
  /** Where the map has been moved to since: its weather is the one that is shown. */
  const [followed, setFollowed] = useState<Place>();
  const known = followed ?? chosen;
  const [reading, setReading] = useState(tab !== undefined);
  const here = useHere(known ?? FIRST_PLACE, reading);
  const { place } = here;

  const [searching, setSearching] = useState(false);
  const [chosenDay, setChosenDay] = useState<string>();
  const [locating, setLocating] = useState(false);
  const [hint, setHint] = useState<string>();
  /** The place the map last flew to, so that it does not fly again to where it is. */
  const flown = useRef<Place>(undefined);
  /** How many times a place has been settled on, so that an answer can tell whether another came before it. */
  const choices = useRef(0);
  const [trips, setTrips] = useState(0);
  const drawn = useRef(world);
  drawn.current = world;

  const settle = useCallback((found: Place, located: boolean, flying = true): void => {
    choices.current++;
    save("place", found.slug);
    save("located", located ? "yes" : undefined);
    setKept(found);
    setHint(undefined);
    // The map goes there even when it is the place that was chosen before: it may have been moved away since.
    flown.current = flying ? undefined : found;
    if (flying) setFollowed(undefined);
    setTrips((count) => count + 1);
    if (window.location.pathname.startsWith("/local/")) go(`/local/${found.slug}`);
  }, []);
  const find = useCallback(
    (asked: boolean): void => {
      setLocating(true);
      const before = choices.current;
      locate()
        .then(
          (found) => {
            // A place chosen by hand in the meantime is what the reader wants.
            if (choices.current !== before) return;
            // An answer nobody pressed for moves no map that a hand has moved.
            settle(found, true, asked || drawn.current?.held !== true);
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

  // A place come to by its address is where the reader is, for as long as no other is chosen.
  useEffect(() => {
    if (linked === undefined) return;
    setKept(linked);
    setFollowed((before) => (before === linked ? before : undefined));
  }, [linked]);

  // An address of its own opens the drawer, also when it is come back to.
  useEffect(() => setReading(tab !== undefined), [tab]);

  // The day to come that is shown, for as long as it is one.
  const day = here.days.find((each) => each.forecastDate === chosenDay && each.forecastDate > here.today);
  const weather = day === undefined ? weatherNow(here) : weatherOn(day);
  const written = JSON.stringify(weather);
  useEffect(() => {
    // SAFETY: the same weather, written out above so that an equal one is not set again.
    const next = JSON.parse(written) as Partial<Weather>;
    world?.setWeather(next);
    setAir(next.rain ?? 0, next.wind ?? 10);
  }, [world, written]);

  const at = (day === undefined ? here.now : middayOf(day.forecastDate)).getTime();
  useEffect(() => world?.setTime(new Date(at)), [world, at]);

  // The fires that burn now have no place in a day that has yet to come.
  const real = day === undefined;
  const fires = useMemo(() => (real ? burningAt(here.sightings, here.now.getTime()) : []), [here.sightings, here.now, real]);
  useEffect(() => world?.setFires(fires), [world, fires]);
  const fire = nearest(place, fires);

  // What is happening stands on the map by itself, and says the rest when it is tapped.
  const { sightings, strikes, quakes, sea, now: moment, today } = here;
  const shownDate = day?.forecastDate ?? today;
  const events = useMemo(
    () => happening({ sightings, strikes, quakes, sea, now: moment.getTime(), date: shownDate, today: shownDate === today }),
    [sightings, strikes, quakes, sea, moment, shownDate, today],
  );
  const [openedId, setOpenedId] = useState<string>();
  const opened = events.find((event) => event.id === openedId);
  const close = useCallback(() => setOpenedId(undefined), []);
  const openFire = (burning: Burning): void => {
    const near = nearest(
      burning,
      events.filter((event) => event.id.startsWith("fire:")),
    )?.item;
    if (near === undefined) return;
    world?.goTo(near);
    setOpenedId(near.id);
  };

  useEffect(() => world?.setPlace(place), [world, place]);
  const layered = layer !== undefined;
  // A layer opens on the whole country, and the map is not to be taken from there to where it already was.
  const layeredBefore = useRef(false);
  const latest = useRef(known);
  latest.current = known;
  useEffect(() => {
    if (world === undefined) return;
    if (layered) {
      if (!layeredBefore.current) flown.current = chosen;
      layeredBefore.current = true;
    } else if (layeredBefore.current) {
      layeredBefore.current = false;
      flown.current = chosen;
      // Put away, it leaves the map over the place whose weather is told.
      if (latest.current !== undefined && (!world.held || world.distance > NEAR_KM)) world.goTo(latest.current);
      return;
    }
    if (chosen === undefined || flown.current === chosen) return;
    flown.current = chosen;
    if (layered) world.goTo(chosen, undefined, LAYER_VIEW);
    // The long flight down is for whoever is only watching: a place that was tapped is gone to at once.
    else world.goTo(chosen, world.held ? undefined : ARRIVAL_SECONDS);
  }, [world, chosen, trips, layered]);

  // The weather is that of wherever the map is taken: over Porto it is Porto's.
  useEffect(() => {
    if (world === undefined) return;
    let last = 0;
    /** Where the map stood when a hand took it: a touch or a zoom that leaves it there is no journey. */
    let from: { longitude: number; latitude: number } | undefined;
    return world.onMove(() => {
      const now = performance.now();
      if (now - last < FOLLOW_MS) return;
      last = now;
      const { looking } = world;
      if (looking === undefined) {
        from = undefined;
        return;
      }
      from ??= looking;
      if (distanceKm(looking, from) < world.distance * MOVED_SHARE) return;
      const under = nearest(looking, PLACES);
      // Out at sea, or over Spain, it stays that of the last place there was.
      if (under === undefined || under.km > TAPPED_KM || under.item === latest.current) return;
      if (latest.current !== undefined && (nearest(looking, [latest.current])?.km ?? Infinity) - under.km < NEARER_KM) return;
      latest.current = under.item;
      startTransition(() => setFollowed(under.item));
    });
  }, [world]);

  // An address that names a place keeps up with it, once the map has come to rest.
  useEffect(() => {
    if (followed === undefined || !window.location.pathname.startsWith("/local/")) return;
    const timer = setTimeout(() => {
      flown.current = followed;
      go(`/local/${followed.slug}`, false);
    }, 700);
    return () => clearTimeout(timer);
  }, [followed]);

  useEffect(() => {
    if (world === undefined) return;
    world.onStrike = thunder;
    world.onTap = (position) => {
      setOpenedId(undefined);
      if (position === undefined) return;
      const found = nearest({ longitude: position[0], latitude: position[1] }, PLACES);
      if (found !== undefined && found.km < TAPPED_KM) settle(found.item, false);
    };
  }, [world, settle]);

  useEffect(() => {
    document.title = layered ? `${say("Mapa", "Map")} · ${SITE[LANGUAGE].title}` : known === undefined ? SITE[LANGUAGE].title : titleOf(LANGUAGE, known.name);
  }, [layered, known]);

  const where = (
    <Button className="pointer-events-auto max-w-full text-base" onClick={() => setSearching(true)}>
      {known === undefined ? <SearchIcon /> : null}
      <span className="truncate">{known?.name ?? say("Escolher um sítio", "Choose a place")}</span>
      {known === undefined ? null : <ChevronDownIcon />}
      <span className="sr-only">{say(", mudar de concelho", ", change municipality")}</span>
    </Button>
  );
  const details = (listed: ReactNode): ReactNode => (
    <Details
      here={here}
      layer={layer}
      first={tab}
      open={reading}
      listed={listed}
      onLeave={() => setReading(false)}
      onOpenChange={(open) => {
        setReading(open);
        if (!open && tab !== undefined) go("/");
      }}
    />
  );
  return (
    <>
      <a
        href="#conteudo"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-full focus:bg-white focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-slate-900"
      >
        {say("Saltar para o conteúdo", "Skip to content")}
      </a>
      {/* A breath of shade behind the words, for when what is behind them is snow or a cloud in the sun. */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed top-0 left-0 z-10 h-[26rem] w-[34rem] max-w-full bg-[radial-gradient(ellipse_at_0%_0%,rgb(8_24_48/0.5),rgb(8_24_48/0.22)_45%,transparent_72%)]"
      />
      {layered ? (
        <LayerView
          layer={layer}
          place={place}
          where={where}
          day={chosenDay}
          onChooseDay={setChosenDay}
          onChoose={(found) => settle(found, false)}
          reading={reading}
          onRead={() => setReading(true)}
          details={details}
        />
      ) : (
        <main id="conteudo" tabIndex={-1} className="outline-none">
          <Places
            here={here}
            chosen={known}
            day={day?.forecastDate}
            onChoose={(found) => {
              setOpenedId(undefined);
              settle(found, false);
            }}
            events={events}
            opened={openedId}
            onOpen={setOpenedId}
          />
          {opened === undefined ? null : <Card mark={opened} onClose={close} />}
          <div className="pointer-events-none fixed inset-x-0 top-0 z-20 grid justify-items-start gap-3 pt-[calc(0.75rem+env(safe-area-inset-top))] pr-17 pl-3 sm:pl-5">
            {where}
            {known === undefined ? (
              <p data-over-map className="max-w-[18ch] pl-1.5 text-2xl leading-tight font-bold text-shadow-sky">
                {locating ? say("À procura de onde está…", "Finding where you are…") : say("Toque num sítio para ver o tempo lá.", "Tap a place to see its weather.")}
              </p>
            ) : (
              <Now here={here} day={day} fire={fire !== undefined && fire.km < SMELT_KM ? fire : undefined} onFire={openFire} />
            )}
            <p role="status" className="max-w-[34ch] pl-1.5 text-sm font-semibold text-shadow-sky empty:hidden">
              {hint}
            </p>
          </div>
          {known === undefined ? null : (
            <Foot name={known.name} open={reading} onOpen={() => setReading(true)}>
              <Days days={here.days} today={here.today} chosen={day?.forecastDate} onChoose={setChosenDay} />
            </Foot>
          )}
          {details(null)}
        </main>
      )}
      <Tools
        locating={locating}
        elsewhere={`${ORIGINS[LANGUAGE === "en" ? "pt" : "en"]}${path === "/" && known !== undefined ? `/local/${known.slug}` : path}`}
        onLocate={() => find(true)}
      />

      <PlaceSearch open={searching} onOpenChange={setSearching} onChoose={settle} />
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
