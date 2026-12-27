import { say } from "../language.ts";
import { ChevronDownIcon, ListIcon, MaximizeIcon, XIcon } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Failed, Nothing } from "../components/ui.tsx";
import { Button } from "../components/ui/button.tsx";
import { Drawer } from "../components/ui/drawer.tsx";
import { Segmented } from "../components/ui/segmented.tsx";
import { format, lisbonToday } from "../format.ts";
import { cn } from "../lib/cn.ts";
import { useRead } from "../lib/data.ts";
import { go } from "../lib/router.tsx";
import { useWide } from "../lib/useWide.ts";
import { LAYERS } from "./layers.tsx";
import type { Drawn, MapMark } from "./layer.ts";
import { Marks } from "./Marks.tsx";
import { nameOf, REGIONS, type Region, regionOf } from "../regions.ts";
import type { Place } from "../places.ts";
import { useWorld } from "../world/Stage.tsx";

/** A layer over the whole country: one thing at a time, by day where there are days, with everything it shows also in a list. */

const BLANK: Drawn = { marks: [], legend: null, empty: "" };

function Chosen(props: { mark: MapMark; onClose: () => void }) {
  return (
    <section aria-label={props.mark.name} className="pane grid gap-1 rounded-3xl p-4">
      <div className="flex items-start gap-3">
        <div className="grid min-w-0 flex-1">
          <h2 className="font-semibold">{props.mark.name}</h2>
          <p className="text-2xl font-bold tabular-nums">{props.mark.value}</p>
        </div>
        <Button variant="ghost" size="icon" aria-label={say("Fechar", "Close")} className="-mt-2 -mr-2" onClick={props.onClose}>
          <XIcon />
        </Button>
      </div>
      <div className="text-sm text-white/80">{props.mark.more?.()}</div>
    </section>
  );
}

/** One mark in the list. What more there is of it is read only when it is opened. */
function Row(props: { mark: MapMark }) {
  const { mark } = props;
  const [open, setOpen] = useState(false);
  const line = (
    <>
      <span className="min-w-0 flex-1 font-medium">{mark.name}</span>
      <span className="shrink-0 text-right font-semibold tabular-nums">{mark.value}</span>
    </>
  );
  if (mark.more === undefined) return <li className="flex min-h-12 items-center gap-3 border-t border-white/15 py-2 text-sm">{line}</li>;
  return (
    <li className="border-t border-white/15 text-sm">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-12 w-full cursor-pointer items-center gap-3 py-2 text-left">
        {line}
        <ChevronDownIcon aria-hidden="true" className={cn("size-4 shrink-0 text-white/70 transition-transform motion-reduce:transition-none", open && "rotate-180")} />
      </button>
      {open ? <div className="pb-4 text-white/80">{mark.more()}</div> : null}
    </li>
  );
}

export function LayerView(props: { layer: string | undefined; place: Place }) {
  const layer = LAYERS.find((each) => each.slug === props.layer) ?? LAYERS[0];
  if (layer === undefined) throw new Error("the map has no layers");
  const world = useWorld();
  const wide = useWide();
  const today = lisbonToday();
  const read = useRead(`layer:${layer.slug}`, () => layer.load());
  const [wanted, setWanted] = useState<string>();
  const [region, setRegion] = useState<Region>(regionOf(props.place.longitude));
  const [visits, setVisits] = useState(0);
  const [listing, setListing] = useState(false);
  const [chosenId, setChosenId] = useState<string>();

  const loaded = read.state === "ready" ? read.data : undefined;
  const dates = loaded?.dates ?? [];
  const date = wanted !== undefined && dates.includes(wanted) ? wanted : dates[0];
  const drawn = useMemo(() => loaded?.draw(date) ?? BLANK, [loaded, date]);
  const chosen = drawn.marks.find((mark) => mark.id === chosenId);
  const { paint } = drawn;
  // The part of the country shown can be empty while another is not: that has to be said, or nothing seems to be there.
  const elsewhere = REGIONS.filter((each) => drawn.marks.some((mark) => regionOf(mark.longitude) === each));

  useEffect(() => world?.paint(paint), [world, paint]);
  // On a phone the header stands over the map's top, and its controls over its foot.
  useEffect(() => world?.setCover(wide ? 70 : 120, wide ? 60 : 130), [world, wide]);
  // Asking again for the part already shown brings back a map that was moved.
  useEffect(() => world?.show(region), [world, region, visits]);
  useEffect(() => setChosenId(undefined), [layer.slug]);

  const show = (next: Region): void => {
    setRegion(next);
    setVisits((count) => count + 1);
  };

  return (
    <main id="conteudo" tabIndex={-1} className="outline-none">
      <h1 className="sr-only">
        {say("Mapa", "Map")}: {layer.name}
      </h1>
      <Marks marks={drawn.marks} chosen={chosenId} onChoose={setChosenId} />

      <div className="pointer-events-none fixed inset-x-0 top-0 z-20 grid justify-items-start gap-2 pt-[calc(0.75rem+env(safe-area-inset-top))] pr-17 pl-3 sm:pl-5 *:pointer-events-auto">
        <Button className="max-w-full pr-3 text-base" onClick={() => go("/")}>
          <layer.Icon aria-hidden="true" />
          <span className="truncate">{layer.name}</span>
          <XIcon />
          <span className="sr-only">{say(", voltar ao tempo", ", back to the weather")}</span>
        </Button>
        {dates.length < 2 || date === undefined ? null : (
          <Segmented label={say("Dia", "Day")} segments={dates.map((each) => ({ value: each, label: format.dayWord(each, today) }))} value={date} onChange={setWanted} />
        )}
      </div>

      <div className="pointer-events-none fixed inset-x-0 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-20 mx-auto grid max-w-xl gap-2 px-3 *:pointer-events-auto lg:right-auto lg:bottom-4 lg:left-4 lg:mx-0 lg:w-80 lg:px-0">
        {read.state === "failed" ? (
          <div className="pane rounded-3xl p-2">
            <Failed what={layer.name.toLowerCase()} message={read.message} retry={read.retry} />
          </div>
        ) : null}
        {chosen === undefined ? null : <Chosen key={chosen.id} mark={chosen} onClose={() => setChosenId(undefined)} />}
        {chosen !== undefined && !wide ? null : (
          <>
            <div role="status" className="px-1 text-xs font-medium text-shadow-sky">
              {read.state === "loading"
                ? say("A ler os dados…", "Loading the data…")
                : drawn.marks.length === 0
                  ? drawn.empty
                  : elsewhere.includes(region)
                    ? drawn.legend
                    : `${say("Nada nesta parte do país. Há em", "Nothing in this part of the country. There is in")}: ${elsewhere.map(nameOf).join(say(" e ", " and "))}.`}
            </div>
            <div className="flex items-center gap-2">
              <Segmented
                label={say("Parte do país", "Part of the country")}
                segments={REGIONS.map((each) => ({ value: each, label: nameOf(each) }))}
                value={region}
                onChange={(next) => {
                  const found = REGIONS.find((each) => each === next);
                  if (found !== undefined) show(found);
                }}
                className="min-w-0"
              />
              <Button variant="glass" size="icon" className="ml-auto" aria-label={say("Ver tudo", "Show all")} title={say("Ver tudo", "Show all")} onClick={() => show(region)}>
                <MaximizeIcon />
              </Button>
              <Button variant="glass" size="icon" aria-label={say("Ver em lista", "Show as a list")} title={say("Ver em lista", "Show as a list")} onClick={() => setListing(true)}>
                <ListIcon />
              </Button>
            </div>
          </>
        )}
      </div>

      <Drawer
        open={listing}
        onOpenChange={setListing}
        wide={wide}
        title={layer.name}
        description={`${date === undefined ? "" : `${format.day(date, today)}. `}${say("Tudo o que está no mapa, em lista.", "Everything on the map, as a list.")}`}
      >
        {drawn.marks.length === 0 ? <Nothing>{drawn.empty}</Nothing> : null}
        <ul>
          {drawn.marks.map((mark) => (
            <Row key={mark.id} mark={mark} />
          ))}
        </ul>
      </Drawer>
    </main>
  );
}
