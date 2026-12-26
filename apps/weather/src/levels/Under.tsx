import { useEffect, useState } from "react";
import { type Earthquake, readDischarges, readEarthquakes, readLightningHours } from "../api.ts";
import { Chart } from "../components/Chart.tsx";
import { Loaded, Nothing } from "../components/ui.tsx";
import { Button } from "../components/ui/button.tsx";
import { Segmented } from "../components/ui/segmented.tsx";
import { format } from "../format.ts";
import { dataOf } from "../here.ts";
import { useRead } from "../lib/data.ts";
import { Link } from "../lib/router.tsx";
import { known, regionOf } from "../regions.ts";
import { useWorld } from "../world/Stage.tsx";

/** Under the ground: the last month's earthquakes, each where it broke, and after them the last lightning. */

const DAY_MS = 86_400_000;
/** A list longer than this is opened a page at a time. */
const SHOWN = 12;

/** IPMA says whether an earthquake was felt as a flag or as a word. */
export const felt = (quake: Earthquake): boolean => quake.sensed === true || quake.sensed === "true";
export const placeOf = (quake: Earthquake): string => quake.region ?? regionOf(quake.longitude);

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
  return (
    <section className="grid gap-4">
      <h3 className="text-2xl font-bold [font-stretch:112%]">Do mais recente para o mais antigo</h3>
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
      <ul className="grid gap-x-16 lg:grid-cols-2">
        {kept.slice(0, shown).map((quake) => (
          <li key={quake.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-t border-white/20 py-3">
            <span className="grid gap-0.5">
              <span className="font-semibold">
                {placeOf(quake)}
                {felt(quake) ? <span className="text-ember">, sentido</span> : null}
              </span>
              <span className="text-sm text-white/75 tabular-nums">
                {format.when(quake.time)}
                {known(quake.depth) ? `, a ${format.number(quake.depth)} km de profundidade` : ""}
              </span>
            </span>
            <span className="text-3xl font-bold tabular-nums [font-stretch:80%]">
              <span className="sr-only">Magnitude </span>
              {known(quake.magnitude) ? format.number(quake.magnitude) : "–"}
            </span>
          </li>
        ))}
      </ul>
      {kept.length > shown ? (
        <Button variant="glass" className="w-fit" onClick={() => setShown(shown + SHOWN * 3)}>
          Mostrar mais ({kept.length - shown})
        </Button>
      ) : null}
    </section>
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
    <section className="grid gap-4">
      <h3 className="text-2xl font-bold [font-stretch:112%]">Trovoada</h3>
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
                <p className="text-white/80">Nenhuma descarga elétrica localizada nas últimas 24 horas.</p>
              ) : (
                <p>
                  {recent.length} descargas nas últimas 24 horas.{" "}
                  <Link href="/mapa/trovoada" className="font-semibold underline underline-offset-4">
                    Ver no mapa
                  </Link>
                </p>
              )}
              {mainland.some((point) => point.value > 0) && mainland.length > 1 ? (
                <Chart
                  series={[{ name: "Descargas", colour: "var(--chart-warm)", points: mainland }]}
                  bars
                  unit="descargas"
                  name="Descargas nuvem-solo por hora, no continente"
                  time={format.when}
                />
              ) : null}
            </>
          );
        }}
      </Loaded>
    </section>
  );
}

export function Under() {
  const world = useWorld();
  const read = useRead("quakes", readEarthquakes);
  const quakes = dataOf(read);
  useEffect(() => {
    if (quakes === undefined) return;
    const now = Date.now();
    world?.setQuakes(
      quakes.map((quake) => ({
        longitude: quake.longitude,
        latitude: quake.latitude,
        depth: quake.depth ?? 0,
        magnitude: quake.magnitude ?? 0.5,
        recent: Math.max(0, 1 - (now - Date.parse(quake.time)) / (30 * DAY_MS)),
      })),
    );
  }, [world, quakes]);
  const strongest = Math.max(0, ...(quakes ?? []).flatMap((quake) => (known(quake.magnitude) ? [quake.magnitude] : [])));

  return (
    <div className="mx-auto w-full max-w-6xl px-5 text-shadow-sky sm:px-8">
      <div className="flex min-h-svh flex-col justify-end pt-[45svh] pb-28">
        <h2 className="text-6xl font-extrabold tracking-tight [font-stretch:125%] max-sm:text-5xl sm:text-7xl">Subsolo</h2>
        {quakes === undefined ? (
          <p className="pt-2 text-lg font-medium">A ler os sismos…</p>
        ) : (
          <p className="max-w-[44ch] pt-2 text-lg font-medium">
            {quakes.length === 0
              ? "O IPMA não registou sismos nos últimos trinta dias."
              : `${quakes.length} sismos no país em 30 dias, vistos de baixo. Cada luz está onde a terra se moveu, e as mais vivas são as mais recentes. O maior teve magnitude ${format.number(strongest)}, e ${quakes.filter(felt).length === 1 ? "um foi sentido" : `${quakes.filter(felt).length} foram sentidos`} pela população.`}
          </p>
        )}
      </div>
      <div className="grid gap-14 pb-10">
        <Loaded read={read} what="os sismos" height="h-96">
          {(all) => (all.length === 0 ? null : <Quakes quakes={all} />)}
        </Loaded>
        <Lightning />
      </div>
    </div>
  );
}
