import { say } from "../language.ts";
import { useState } from "react";
import { type Earthquake, readDischarges, readEarthquakes, readLightningHours } from "../api.ts";
import { Chart } from "../components/Chart.tsx";
import { Loaded, Nothing } from "../components/ui.tsx";
import { Button } from "../components/ui/button.tsx";
import { Segmented } from "../components/ui/segmented.tsx";
import { format } from "../format.ts";
import { useRead } from "../lib/data.ts";
import { Link } from "../lib/router.tsx";
import { known, nameOf, regionOf } from "../regions.ts";

/** The last month's earthquakes, and after them the last lightning. */

const DAY_MS = 86_400_000;
/** A list longer than this is opened a page at a time. */
const SHOWN = 12;

/** IPMA says whether an earthquake was felt as a flag or as a word. */
export const felt = (quake: Earthquake): boolean => quake.sensed === true || quake.sensed === "true";
export const placeOf = (quake: Earthquake): string => quake.region ?? nameOf(regionOf(quake.longitude));

const FILTERS: { value: string; label: string; keeps: (quake: Earthquake) => boolean }[] = [
  { value: "all", label: say("Todos", "All"), keeps: () => true },
  { value: "strong", label: say("Magnitude 3 ou mais", "Magnitude 3 or more"), keeps: (quake) => (quake.magnitude ?? 0) >= 3 },
  { value: "felt", label: say("Sentidos", "Felt"), keeps: felt },
];

const feltOf = (count: number): string =>
  count === 0
    ? say("Nenhum foi sentido.", "None was felt.")
    : count === 1
      ? say("Um foi sentido pela população.", "One was felt by people.")
      : say(`${count} foram sentidos pela população.`, `${count} were felt by people.`);

function List(props: { quakes: readonly Earthquake[] }) {
  const quakes = props.quakes.toSorted((a, b) => b.time.localeCompare(a.time));
  const [filter, setFilter] = useState("all");
  const [shown, setShown] = useState(SHOWN);
  const kept = quakes.filter(FILTERS.find((each) => each.value === filter)?.keeps ?? (() => true));
  return (
    <section className="grid gap-4">
      <Segmented
        label={say("Mostrar", "Show")}
        segments={FILTERS}
        value={filter}
        onChange={(value) => {
          setFilter(value);
          setShown(SHOWN);
        }}
      />
      {kept.length === 0 ? <Nothing>{say("Nenhum sismo assim nos últimos trinta dias.", "No such earthquake in the last thirty days.")}</Nothing> : null}
      <ul className="grid">
        {kept.slice(0, shown).map((quake) => (
          <li key={quake.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-t border-white/20 py-3">
            <span className="grid gap-0.5">
              <span className="font-semibold">
                {placeOf(quake)}
                {felt(quake) ? <span className="text-ember">{say(", sentido", ", felt")}</span> : null}
              </span>
              <span className="text-sm text-white/75 tabular-nums">
                {format.when(quake.time)}
                {known(quake.depth) ? say(`, a ${format.number(quake.depth)} km de profundidade`, `, ${format.number(quake.depth)} km deep`) : ""}
              </span>
            </span>
            <span className="text-2xl font-bold tabular-nums">
              <span className="sr-only">Magnitude </span>
              {known(quake.magnitude) ? format.number(quake.magnitude) : "–"}
            </span>
          </li>
        ))}
      </ul>
      {kept.length > shown ? (
        <Button variant="glass" className="w-fit" onClick={() => setShown(shown + SHOWN * 3)}>
          {say("Mostrar mais", "Show more")} ({kept.length - shown})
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
      <h3 className="text-xl font-bold">{say("Trovoada", "Lightning")}</h3>
      <Loaded read={read} what={say("a trovoada", "the lightning")} height="h-40">
        {({ discharges, hours }) => {
          const recent = discharges.filter((each) => now - Date.parse(each.occurredAt) < DAY_MS);
          // Cloud-to-ground strikes over the mainland, hour by hour, for the last two days.
          const mainland = hours
            .filter((point) => point.seriesKey === "mainland:cloud-to-ground" && now - Date.parse(point.eventTime) < 2 * DAY_MS)
            .toSorted((a, b) => a.eventTime.localeCompare(b.eventTime));
          return (
            <>
              {recent.length === 0 ? (
                <p className="text-white/80">{say("Nenhuma descarga elétrica localizada nas últimas 24 horas.", "No lightning located in the last 24 hours.")}</p>
              ) : (
                <p>
                  {recent.length} {say("descargas nas últimas 24 horas.", "strikes in the last 24 hours.")}{" "}
                  <Link href="/mapa/trovoada" className="font-semibold underline underline-offset-4">
                    {say("Ver no mapa", "See on the map")}
                  </Link>
                </p>
              )}
              {mainland.some((point) => point.value > 0) && mainland.length > 1 ? (
                <Chart
                  series={[{ name: say("Descargas", "Strikes"), colour: "var(--chart-warm)", points: mainland }]}
                  bars
                  unit={say("descargas", "strikes")}
                  name={say("Descargas nuvem-solo por hora, no continente", "Cloud-to-ground strikes by the hour, on the mainland")}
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

export function Quakes() {
  const read = useRead("quakes", readEarthquakes);
  return (
    <div className="grid gap-12">
      <Loaded read={read} what={say("os sismos", "the earthquakes")} height="h-96">
        {(quakes) => {
          if (quakes.length === 0)
            return <Nothing>{say("O IPMA não registou sismos nos últimos trinta dias.", "IPMA has recorded no earthquakes in the last thirty days.")}</Nothing>;
          const strongest = Math.max(0, ...quakes.flatMap((quake) => (known(quake.magnitude) ? [quake.magnitude] : [])));
          return (
            <div className="grid gap-5">
              <p>
                {quakes.length} {say("sismos em 30 dias, o maior de magnitude", "earthquakes in 30 days, the largest of magnitude")} {format.number(strongest)}.{" "}
                {feltOf(quakes.filter(felt).length)}{" "}
                <Link href="/mapa/sismos" className="font-semibold underline underline-offset-4">
                  {say("Ver no mapa", "See on the map")}
                </Link>
              </p>
              <List quakes={quakes} />
            </div>
          );
        }}
      </Loaded>
      <Lightning />
    </div>
  );
}
