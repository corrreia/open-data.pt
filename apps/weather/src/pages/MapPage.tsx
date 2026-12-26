import { ChevronDownIcon, ListIcon, MaximizeIcon, XIcon } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Failed, Nothing } from "../components/ui.tsx";
import { Button } from "../components/ui/button.tsx";
import { Drawer } from "../components/ui/drawer.tsx";
import { Segmented } from "../components/ui/segmented.tsx";
import { format, lisbonToday } from "../format.ts";
import { cn } from "../lib/cn.ts";
import { useRead } from "../lib/data.ts";
import { Link } from "../lib/router.tsx";
import { useWide } from "../lib/useWide.ts";
import { LAYERS } from "../map/layers.tsx";
import { MapView } from "../map/MapView.tsx";
import type { Drawn, MapMark } from "../map/layer.ts";
import { REGIONS, type Region } from "../regions.ts";

/** The whole country on one map: one thing at a time, by day where there are days, with everything it shows also in a list. */

const BLANK: Drawn = { marks: [], legend: null, empty: "" };

function Chosen(props: { mark: MapMark; onClose: () => void }) {
  return (
    <section aria-label={props.mark.name} className="grid gap-2 rounded-2xl border bg-card p-4 shadow-lg">
      <div className="flex items-start gap-3">
        <div className="grid min-w-0 flex-1">
          <h2 className="font-semibold">{props.mark.name}</h2>
          <p className="text-xl font-semibold tracking-tight tabular-nums">{props.mark.value}</p>
        </div>
        <Button variant="ghost" size="icon" aria-label="Fechar" className="-mt-2 -mr-2" onClick={props.onClose}>
          <XIcon />
        </Button>
      </div>
      <div className="text-sm text-muted-foreground">{props.mark.more?.()}</div>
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
  if (mark.more === undefined) return <li className="flex min-h-12 items-center gap-3 py-2 text-sm">{line}</li>;
  return (
    <li className="text-sm">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-12 w-full cursor-pointer items-center gap-3 rounded-lg py-2 text-left">
        {line}
        <ChevronDownIcon aria-hidden="true" className={cn("size-4 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none", open && "rotate-180")} />
      </button>
      {open ? <div className="pb-4 text-muted-foreground">{mark.more()}</div> : null}
    </li>
  );
}

export function MapPage(props: { shown: boolean; layer: string | undefined }) {
  // While another page is shown the map keeps the layer it had.
  const [slug, setSlug] = useState(props.layer);
  if (props.shown && props.layer !== slug) setSlug(props.layer);
  const layer = LAYERS.find((each) => each.slug === slug) ?? LAYERS[0];
  if (layer === undefined) throw new Error("the map has no layers");

  const wide = useWide();
  const today = lisbonToday();
  const read = useRead(`layer:${layer.slug}`, () => layer.load());
  const [wanted, setWanted] = useState<string>();
  const [region, setRegion] = useState<Region>("Continente");
  const [visits, setVisits] = useState(0);
  const [listing, setListing] = useState(false);
  const [chosenId, setChosenId] = useState<string>();
  const chips = useRef<HTMLElement>(null);

  const loaded = read.state === "ready" ? read.data : undefined;
  const dates = loaded?.dates ?? [];
  const date = wanted !== undefined && dates.includes(wanted) ? wanted : dates[0];
  const drawn = useMemo(() => loaded?.draw(date) ?? BLANK, [loaded, date]);
  const chosen = drawn.marks.find((mark) => mark.id === chosenId);

  useEffect(() => {
    setChosenId(undefined);
    chips.current?.querySelector("[aria-current]")?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [layer.slug, props.shown]);

  const show = (next: Region): void => {
    setRegion(next);
    setVisits((count) => count + 1);
  };

  const days =
    dates.length < 2 || date === undefined ? null : (
      <Segmented
        label="Dia"
        segments={dates.map((each) => ({ value: each, label: format.dayWord(each, today) }))}
        value={date}
        onChange={setWanted}
        className="border bg-card/90 shadow-sm backdrop-blur-md [&_[data-state=on]]:bg-secondary [&_[data-state=on]]:shadow-none"
      />
    );

  return (
    <div
      className={cn(
        "h-[calc(100dvh-3.5rem-1px-4rem-env(safe-area-inset-top)-env(safe-area-inset-bottom))] flex-col lg:h-[calc(100dvh-3.5rem-1px)] lg:flex-row",
        props.shown ? "flex" : "hidden",
      )}
    >
      <h1 className="sr-only">Mapa: {layer.name}</h1>
      <nav
        ref={chips}
        aria-label="O que o mapa mostra"
        className="scrollbar-none flex shrink-0 gap-2 overflow-x-auto border-b bg-background px-4 py-2 lg:w-52 lg:flex-col lg:gap-0.5 lg:overflow-y-auto lg:border-r lg:border-b-0 lg:p-3"
      >
        {LAYERS.map((each) => (
          <Link
            key={each.slug}
            href={`/mapa/${each.slug}`}
            aria-current={each === layer ? "true" : undefined}
            className={cn(
              "flex h-10 shrink-0 items-center gap-2 rounded-full border px-3.5 text-sm font-medium whitespace-nowrap -outline-offset-2 transition-colors lg:rounded-lg lg:border-transparent [&_svg]:size-4",
              each === layer ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:bg-accent lg:bg-transparent",
            )}
          >
            <each.Icon aria-hidden="true" />
            {each.name}
          </Link>
        ))}
      </nav>

      <div className="relative isolate min-h-0 flex-1">
        <MapView drawn={drawn} region={region} visits={visits} chosen={chosenId} onChoose={setChosenId} />

        <div className="pointer-events-none absolute inset-x-3 top-3 z-10 flex flex-wrap items-start justify-between gap-2 *:pointer-events-auto">
          {days ?? <span />}
          <Button variant="outline" size="icon" aria-label="Ver tudo" title="Ver tudo" onClick={() => show(region)}>
            <MaximizeIcon />
          </Button>
        </div>

        <div className="pointer-events-none absolute inset-x-3 bottom-3 z-10 grid gap-2 *:pointer-events-auto lg:right-auto lg:w-[26rem]">
          {read.state === "failed" ? (
            <div className="rounded-2xl bg-card shadow-lg">
              <Failed what={layer.name.toLowerCase()} message={read.message} retry={read.retry} />
            </div>
          ) : null}
          {chosen === undefined ? null : <Chosen key={chosen.id} mark={chosen} onClose={() => setChosenId(undefined)} />}
          <div className={cn("items-center gap-2 lg:flex", chosen === undefined ? "flex" : "hidden")}>
            <Segmented
              label="Parte do país"
              segments={REGIONS.map((each) => ({ value: each, label: each }))}
              value={region}
              onChange={(next) => {
                const found = REGIONS.find((each) => each === next);
                if (found !== undefined) show(found);
              }}
              className="border bg-card/90 shadow-sm backdrop-blur-md [&_[data-state=on]]:bg-secondary [&_[data-state=on]]:shadow-none"
            />
            <Button variant="outline" className="ml-auto h-11 lg:ml-0" onClick={() => setListing(true)}>
              <ListIcon /> Lista
            </Button>
          </div>
          {chosen !== undefined && !wide ? null : (
            <div role="status" className="rounded-xl border bg-card/90 px-3 py-2 text-xs shadow-sm backdrop-blur-md">
              {read.state === "loading" ? "A ler os dados…" : drawn.marks.length === 0 ? drawn.empty : drawn.legend}
            </div>
          )}
        </div>
      </div>

      <Drawer
        open={listing}
        onOpenChange={setListing}
        wide={wide}
        title={layer.name}
        description={date === undefined ? "Tudo o que está no mapa, em lista." : `${format.day(date, today)}. Tudo o que está no mapa, em lista.`}
      >
        {drawn.marks.length === 0 ? <Nothing>{drawn.empty}</Nothing> : null}
        <ul className="divide-y">
          {drawn.marks.map((mark) => (
            <Row key={mark.id} mark={mark} />
          ))}
        </ul>
      </Drawer>
    </div>
  );
}
