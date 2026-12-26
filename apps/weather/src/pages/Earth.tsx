import { ArrowRightIcon, ZapIcon } from "lucide-react";
import { useState } from "react";
import { type Earthquake, readDischarges, readEarthquakes, readLightningHours } from "../api.ts";
import { Chart } from "../components/Chart.tsx";
import { Loaded, Nothing, Page } from "../components/ui.tsx";
import { Badge } from "../components/ui/badge.tsx";
import { Button } from "../components/ui/button.tsx";
import { Card, CardDescription, CardHeader, CardTitle } from "../components/ui/card.tsx";
import { Segmented } from "../components/ui/segmented.tsx";
import { format } from "../format.ts";
import { useRead } from "../lib/data.ts";
import { Link } from "../lib/router.tsx";
import { known, regionOf } from "../regions.ts";

/** What IPMA's networks detected: the earthquakes of the last thirty days and the lightning of the last day. */

const DAY_MS = 86_400_000;
/** A list longer than this is opened a page at a time. */
const SHOWN = 25;

/** IPMA says whether an earthquake was felt as a flag or as a word. */
export const felt = (quake: Earthquake): boolean => quake.sensed === true || quake.sensed === "true";
export const placeOf = (quake: Earthquake): string => quake.region ?? regionOf(quake.longitude);

function Figure(props: { value: string; name: string }) {
  return (
    <div className="grid content-start gap-0.5 rounded-2xl border bg-card p-4 shadow-xs">
      <dd className="order-first text-2xl font-semibold tracking-tight tabular-nums sm:text-3xl">{props.value}</dd>
      <dt className="text-sm text-muted-foreground">{props.name}</dt>
    </div>
  );
}

const FILTERS: { value: string; label: string; keeps: (quake: Earthquake) => boolean }[] = [
  { value: "all", label: "Todos", keeps: () => true },
  { value: "strong", label: "Magnitude 3 ou mais", keeps: (quake) => (quake.magnitude ?? 0) >= 3 },
  { value: "felt", label: "Sentidos", keeps: felt },
];

function Quakes(props: { quakes: readonly Earthquake[] }) {
  const quakes = props.quakes.toSorted((a, b) => b.time.localeCompare(a.time));
  const [filter, setFilter] = useState("all");
  const [shown, setShown] = useState(SHOWN);
  const kept = quakes.filter(FILTERS.find((each) => each.value === filter)?.keeps ?? (() => true));
  const strongest = Math.max(0, ...quakes.flatMap((quake) => (known(quake.magnitude) ? [quake.magnitude] : [])));
  if (quakes.length === 0) return <Nothing>O IPMA não registou sismos nos últimos trinta dias.</Nothing>;
  return (
    <>
      <dl className="grid grid-cols-3 gap-3 sm:gap-4">
        <Figure value={`${quakes.length}`} name="sismos em 30 dias" />
        <Figure value={format.number(strongest)} name="maior magnitude" />
        <Figure value={`${quakes.filter(felt).length}`} name="sentidos pela população" />
      </dl>
      <Card>
        <CardHeader>
          <CardTitle>Do mais recente para o mais antigo</CardTitle>
          <Button variant="outline" size="sm" asChild>
            <Link href="/mapa/sismos">
              Ver no mapa <ArrowRightIcon />
            </Link>
          </Button>
        </CardHeader>
        <Segmented
          label="Mostrar"
          segments={FILTERS}
          value={filter}
          onChange={(value) => {
            setFilter(value);
            setShown(SHOWN);
          }}
        />
        {kept.length === 0 ? <Nothing>Nenhum sismo assim nos últimos trinta dias.</Nothing> : null}
        <ul className="divide-y">
          {kept.slice(0, shown).map((quake) => (
            <li key={quake.id} className="grid grid-cols-[3rem_minmax(0,1fr)] items-center gap-3 py-2.5">
              <span className="grid size-12 place-items-center">
                <span className="col-start-1 row-start-1 rounded-full bg-bad/20" style={{ width: 14 + (quake.magnitude ?? 0) * 8, height: 14 + (quake.magnitude ?? 0) * 8 }} />
                <span className="col-start-1 row-start-1 font-semibold tabular-nums">
                  <span className="sr-only">Magnitude </span>
                  {known(quake.magnitude) ? format.number(quake.magnitude) : "–"}
                </span>
              </span>
              <span className="grid gap-0.5">
                <span className="flex flex-wrap items-center gap-2 font-medium">
                  {placeOf(quake)} {felt(quake) ? <Badge>Sentido</Badge> : null}
                </span>
                <span className="text-sm text-muted-foreground tabular-nums">
                  {format.when(quake.time)}
                  {known(quake.depth) ? `, a ${format.number(quake.depth)} km de profundidade` : ""}
                </span>
              </span>
            </li>
          ))}
        </ul>
        {kept.length > shown ? (
          <Button variant="outline" onClick={() => setShown(shown + SHOWN * 2)}>
            Mostrar mais ({kept.length - shown})
          </Button>
        ) : null}
      </Card>
    </>
  );
}

async function readLightning() {
  const [discharges, hours] = await Promise.all([readDischarges(), readLightningHours()]);
  return { discharges, hours };
}

function Lightning() {
  const read = useRead("lightning", readLightning);
  const now = Date.now();
  return (
    <Card>
      <div className="grid gap-1">
        <CardTitle>
          <ZapIcon aria-hidden="true" /> Trovoada
        </CardTitle>
        <CardDescription>As descargas elétricas que a rede do IPMA localizou.</CardDescription>
      </div>
      <Loaded read={read} what="a trovoada" height="h-40">
        {({ discharges, hours }) => {
          const recent = discharges.filter((each) => now - Date.parse(each.occurredAt) < DAY_MS);
          // Cloud-to-ground strikes over the mainland, hour by hour, for the last two days.
          const mainland = hours
            .filter((point) => point.seriesKey === "mainland:cloud-to-ground" && now - Date.parse(point.eventTime) < 2 * DAY_MS)
            .toSorted((a, b) => a.eventTime.localeCompare(b.eventTime));
          return (
            <>
              {recent.length === 0 ? (
                <Nothing>Nenhuma descarga elétrica localizada nas últimas 24 horas.</Nothing>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="font-medium">{recent.length} descargas nas últimas 24 horas</p>
                  <Button variant="outline" size="sm" asChild>
                    <Link href="/mapa/trovoada">
                      Ver no mapa <ArrowRightIcon />
                    </Link>
                  </Button>
                </div>
              )}
              {mainland.some((point) => point.value > 0) && mainland.length > 1 ? (
                <div className="grid gap-2">
                  <h3 className="text-sm font-medium">Descargas nuvem-solo por hora, no continente</h3>
                  <Chart
                    series={[{ name: "Descargas", colour: "var(--chart-warm)", points: mainland }]}
                    bars
                    unit="descargas"
                    name="Descargas nuvem-solo por hora"
                    time={format.when}
                  />
                </div>
              ) : null}
            </>
          );
        }}
      </Loaded>
    </Card>
  );
}

export function Earth() {
  const read = useRead("quakes", readEarthquakes);
  return (
    <Page title="Sismos e trovoada" about="O que as redes do IPMA detetaram no continente, nos Açores e na Madeira.">
      <Loaded read={read} what="os sismos" height="h-96">
        {(quakes) => <Quakes quakes={quakes} />}
      </Loaded>
      <Lightning />
    </Page>
  );
}
