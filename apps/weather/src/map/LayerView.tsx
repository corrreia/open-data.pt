import { ChevronDownIcon, ChevronUpIcon, XIcon } from "lucide-react";
import { type ReactNode, useEffect, useMemo, useState } from "react";
import { DayStrip } from "../components/DayStrip.tsx";
import { Look } from "../components/Look.tsx";
import { Dot, Failed, Nothing } from "../components/ui.tsx";
import { Button } from "../components/ui/button.tsx";
import { Drawer } from "../components/ui/drawer.tsx";
import { format, lisbonToday } from "../format.ts";
import { say } from "../language.ts";
import { cn } from "../lib/cn.ts";
import { useRead } from "../lib/data.ts";
import { go } from "../lib/router.tsx";
import { useWide } from "../lib/useWide.ts";
import { shortName } from "../measures.ts";
import { nearest, type Place, PLACES } from "../places.ts";
import { regionOf } from "../regions.ts";
import { useWorld } from "../world/Stage.tsx";
import { Label } from "./Label.tsx";
import { LAYERS } from "./layers.tsx";
import type { Drawn, MapMark, Pinned } from "./layer.ts";
import { Marks } from "./Marks.tsx";

/**
 * One thing at a time over the same land the weather is shown on, and laid out as the weather is:
 * what it comes to where the map is, large; the days, where there are days; and the rest in a drawer.
 */

const BLANK: Drawn = { marks: [], at: () => undefined, legend: null, empty: "" };

/** One mark in the list. What more there is of it is read only when it is opened. */
function Row(props: { mark: MapMark }) {
  const { mark } = props;
  const [open, setOpen] = useState(false);
  const line = (
    <>
      {mark.colour === undefined ? null : <Dot colour={mark.colour} />}
      <span className="min-w-0 flex-1 font-semibold">{mark.name}</span>
      <span className="shrink-0 text-right font-bold tabular-nums">{mark.value}</span>
    </>
  );
  const more = mark.more ?? (mark.node === undefined || mark.line === undefined ? undefined : (): ReactNode => <p>{mark.line}</p>);
  if (more === undefined) return <li className="flex min-h-12 items-center gap-3 border-t border-white/15 py-2 text-sm">{line}</li>;
  return (
    <li className="border-t border-white/15 text-sm">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-12 w-full cursor-pointer items-center gap-3 py-2 text-left">
        {line}
        <ChevronDownIcon aria-hidden="true" className={cn("size-4 shrink-0 text-white/70 transition-transform motion-reduce:transition-none", open && "rotate-180")} />
      </button>
      {open ? <div className="pb-4 text-white/80">{more()}</div> : null}
    </li>
  );
}

export function LayerView(props: {
  layer: string | undefined;
  place: Place;
  /** The button that says which place it is, and changes it. */
  where: ReactNode;
  day: string | undefined;
  onChooseDay: (date: string | undefined) => void;
  onChoose: (place: Place) => void;
}) {
  const { place } = props;
  const layer = LAYERS.find((each) => each.slug === props.layer) ?? LAYERS[0];
  if (layer === undefined) throw new Error("the map has no layers");
  const world = useWorld();
  const wide = useWide();
  const today = lisbonToday();
  const read = useRead(`layer:${layer.slug}`, () => layer.load());
  const [listing, setListing] = useState(false);
  const [chosenId, setChosenId] = useState<string>();

  const loaded = read.state === "ready" ? read.data : undefined;
  const dates = loaded?.dates ?? [];
  const date = props.day !== undefined && dates.includes(props.day) ? props.day : dates[0];
  const drawn = useMemo(() => loaded?.draw(date) ?? BLANK, [loaded, date]);
  const chosen = drawn.marks.find((mark) => mark.id === chosenId);
  const shown = chosen ?? drawn.at(place);
  const { paint } = drawn;

  // The mark that speaks for the place is the one that is drawn as its own.
  const own = drawn.marks.find((mark) => mark === shown)?.id;
  const marks = useMemo(
    () =>
      drawn.marks.map(({ node, ...mark }): Pinned => ({
        ...mark,
        node: node ?? <Label name={shortName(mark.name)} value={mark.colour === undefined ? mark.big : ""} icon={mark.icon} colour={mark.colour} own={mark.id === own} />,
      })),
    [drawn, own],
  );

  useEffect(() => {
    world?.paint(paint);
    return () => world?.paint(undefined);
  }, [world, paint]);
  // It opens on the whole of the part of the country the reader is in; from there the map is theirs.
  const region = regionOf(place.longitude);
  const [opened] = useState(region);
  useEffect(() => {
    // What is written stands over the map's top on a phone, and beside it where there is room.
    world?.setCover(wide ? 80 : 225, wide ? 165 : 180);
    world?.show(opened);
  }, [world, wide, opened, layer.slug]);
  // What was chosen by hand is let go of when the map moves on, or another layer comes.
  useEffect(() => setChosenId(undefined), [layer.slug, place]);

  const choose = (id: string | undefined): void => {
    const mark = drawn.marks.find((each) => each.id === id);
    if (layer.events || mark === undefined) return setChosenId(id);
    const found = PLACES.find((each) => each.code === mark.id) ?? nearest(mark, PLACES)?.item;
    if (found !== undefined) props.onChoose(found);
  };
  const days =
    dates.length < 2 || loaded === undefined
      ? []
      : dates.slice(0, 4).map((each) => {
          const there = loaded.draw(each).at(place);
          return {
            date: each,
            icon: there?.colour === undefined ? <layer.Icon aria-hidden="true" className="size-6 opacity-80" /> : <Dot colour={there.colour} className="size-4" />,
            value: there?.big ?? "–",
            minor: there?.unit ?? "",
            said: there?.name ?? "",
          };
        });

  return (
    <main id="conteudo" tabIndex={-1} className="outline-none">
      <Marks marks={marks} chosen={layer.events ? chosenId : undefined} first={own} onChoose={choose} />

      <div className="pointer-events-none fixed inset-x-0 top-0 z-20 grid justify-items-start gap-3 pt-[calc(0.75rem+env(safe-area-inset-top))] pr-17 pl-3 sm:pl-5">
        <div className="flex max-w-full flex-wrap gap-2">
          {props.where}
          <Button className="pointer-events-auto bg-white! pr-3 text-base text-slate-900" onClick={() => go("/")}>
            <layer.Icon aria-hidden="true" />
            {layer.name}
            <XIcon />
            <span className="sr-only">{say(", voltar ao tempo", ", back to the weather")}</span>
          </Button>
        </div>
        {read.state === "failed" ? (
          <div className="pane pointer-events-auto rounded-3xl p-2">
            <Failed what={layer.name.toLowerCase()} message={read.message} retry={read.retry} />
          </div>
        ) : read.state === "loading" ? (
          <p role="status" className="pl-1.5 text-lg font-bold text-shadow-sky">
            {say("A ler os dados…", "Loading the data…")}
          </p>
        ) : shown === undefined ? (
          <Look title={layer.name} value={drawn.marks.length === 0 ? say("Nada", "Nothing") : "–"}>
            <p className="max-w-[26ch] pl-1.5 text-base font-semibold">{drawn.marks.length === 0 ? drawn.empty : say("Sem dados perto daqui.", "No data near here.")}</p>
          </Look>
        ) : (
          <Look
            title={`${layer.name}, ${shown.name}`}
            value={shown.big}
            unit={shown.unit}
            icon={
              shown.icon ? (
                <span className="[&_svg]:size-12 sm:[&_svg]:size-16">{shown.icon}</span>
              ) : shown.colour === undefined ? null : (
                <Dot colour={shown.colour} className="size-9 border-2 border-white sm:size-11" />
              )
            }
          >
            <div className="grid max-w-[30ch] gap-0.5 pl-1.5">
              <p className="text-lg leading-tight font-bold">{shown.name}</p>
              {shown.line === undefined ? null : <p className="text-base leading-snug font-semibold">{shown.line}</p>}
            </div>
          </Look>
        )}
      </div>

      <div className="pointer-events-none fixed inset-x-0 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-20 mx-auto grid max-w-xl justify-items-center gap-2 px-3">
        <Button size="sm" className="pointer-events-auto pr-3" aria-expanded={listing} disabled={drawn.marks.length === 0} onClick={() => setListing(true)}>
          {say("Mais", "More")}
          <span className="sr-only">{say(", tudo o que está no mapa em lista", ", everything on the map as a list")}</span>
          <ChevronUpIcon />
        </Button>
        {drawn.legend === null ? null : (
          <div data-over-map className="pane pointer-events-auto grid w-full gap-2 rounded-[1.75rem] p-1.5">
            <div className={cn("px-3.5 text-xs font-semibold text-white/90", days.length === 0 ? "py-2.5" : "pt-2")}>{drawn.legend}</div>
            {days.length === 0 ? null : <DayStrip label={say("Dia", "Day")} days={days} today={today} chosen={date} onChoose={props.onChooseDay} />}
          </div>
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
