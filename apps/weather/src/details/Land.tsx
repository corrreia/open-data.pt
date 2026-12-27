import { say } from "../language.ts";
import { type ReactNode, useState } from "react";
import { readMunicipalMonth, type StationReading } from "../api.ts";
import { Chart } from "../components/Chart.tsx";
import { StationDay } from "../components/StationDay.tsx";
import { Fold } from "../components/Fold.tsx";
import { Loaded, Nothing } from "../components/ui.tsx";
import { Segmented } from "../components/ui/segmented.tsx";
import { COMPASS, format } from "../format.ts";
import { type Here, NEAR_KM } from "../here.ts";
import { useRead } from "../lib/data.ts";
import { Link } from "../lib/router.tsx";
import { MEASURES } from "../measures.ts";
import type { Place } from "../places.ts";
import { known, regionOf } from "../regions.ts";
import { sunTimes } from "../sun.ts";

/** On land: what is measured there now, line by line, and what the last day and month were like. */

/** One thing known of the place: its name, its value as large as it matters, and where that comes from. */
export function Line(props: { name: string; value: ReactNode; unit?: string; note?: ReactNode; children?: ReactNode }) {
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-x-4 border-t border-white/15 py-3 first:border-t-0">
      <span className="grid gap-0.5 self-center">
        <span className="font-semibold">{props.name}</span>
        {props.note === undefined ? null : <span className="text-sm text-white/75">{props.note}</span>}
      </span>
      <span className="flex items-center gap-3">
        {props.children}
        <span className="text-right text-4xl leading-none font-bold tabular-nums [font-stretch:88%] [word-spacing:0.08em]">
          {props.value}
          {props.unit === undefined ? null : <span className="ml-1 text-base font-semibold tracking-normal [font-stretch:100%]">{props.unit}</span>}
        </span>
      </span>
    </li>
  );
}

function Heading(props: { title: string; about?: ReactNode }) {
  return (
    <header className="grid gap-1">
      <h3 className="text-xl font-bold">{props.title}</h3>
      {props.about === undefined ? null : <p className="max-w-[56ch] text-sm text-white/80">{props.about}</p>}
    </header>
  );
}

/** The last day at the nearest station, one measure at a time. */
function LastDay(props: { here: Here }) {
  const measured = MEASURES.filter((measure) => (props.here.readings.get(measure.key)?.km ?? Infinity) < NEAR_KM);
  const [key, setKey] = useState("temperature");
  const measure = measured.find((each) => each.key === key) ?? measured[0];
  const reading = measure === undefined ? undefined : props.here.readings.get(measure.key);
  if (measure === undefined || reading === undefined) return null;
  return (
    <div className="grid min-w-0 gap-3">
      <Heading
        title={say("Últimas 24 horas", "Last 24 hours")}
        about={`${measure.name} ${say("em", "in")} ${measure.unit}, ${say("na estação", "at the station")} ${reading.station.stationName}, ${format.away(reading.km)}.`}
      />
      <Segmented label={say("Medida", "Measure")} segments={measured.map((each) => ({ value: each.key, label: each.short }))} value={measure.key} onChange={setKey} />
      <StationDay station={reading.station} measure={measure} />
    </div>
  );
}

/** The last thirty days in the municipality. IPMA publishes them for the mainland only. */
function LastMonth(props: { place: Place }) {
  const month = useRead(props.place.code, () => readMunicipalMonth(props.place.code));
  return (
    <div className="grid min-w-0 gap-3">
      <Loaded read={month} what={say("os últimos trinta dias", "the last thirty days")} height="h-[430px]">
        {({ highs, lows, rain }) => {
          if (highs.length < 2 && rain.length < 2)
            return <Nothing>{say("O IPMA não tem valores diários recentes para este concelho.", "IPMA has no recent daily values for this municipality.")}</Nothing>;
          const total = rain.reduce((sum, day) => sum + day.value, 0);
          return (
            <div className="grid gap-5">
              <Chart
                series={[
                  { name: say("Máxima, °C", "High, °C"), colour: "var(--chart-warm)", points: highs },
                  { name: say("Mínima, °C", "Low, °C"), colour: "var(--chart-cool)", points: lows },
                ]}
                unit="°C"
                name={say("Temperatura máxima e mínima por dia", "Highest and lowest temperature by day")}
                time={format.shortDate}
              />
              <div className="grid gap-2">
                <h4 className="text-sm font-semibold">
                  {say("Chuva", "Rain")}: {format.measure(total, "mm")} {say("no total", "in all")}
                </h4>
                <Chart
                  series={[{ name: say("Chuva", "Rain"), colour: "var(--chart-cool)", points: rain }]}
                  bars
                  unit="mm"
                  name={say("Chuva por dia", "Rain by day")}
                  time={format.shortDate}
                />
              </div>
            </div>
          );
        }}
      </Loaded>
    </div>
  );
}

/** Where in the country it is warmest, coldest, windiest and wettest right now. */
function Extremes(props: { stations: readonly StationReading[] }) {
  const best = (key: string, sign: 1 | -1): { station: StationReading; value: number } | undefined => {
    const measure = MEASURES.find((each) => each.key === key);
    return props.stations
      .flatMap((station) => {
        const value = measure?.of(station);
        return known(value) ? [{ station, value }] : [];
      })
      .toSorted((a, b) => sign * (b.value - a.value))[0];
  };
  const rain = best("precipitation", 1);
  const rows = [
    { name: say("Mais quente", "Warmest"), found: best("temperature", 1), unit: "°C", layer: "temperatura" },
    { name: say("Mais frio", "Coldest"), found: best("temperature", -1), unit: "°C", layer: "temperatura" },
    { name: say("Mais vento", "Windiest"), found: best("wind-speed", 1), unit: "km/h", layer: "vento" },
    { name: say("Mais chuva numa hora", "Most rain in an hour"), found: rain !== undefined && rain.value > 0 ? rain : undefined, unit: "mm", layer: "chuva" },
  ];
  return (
    <ul>
      {rows.map(({ name, found, unit, layer }) =>
        found === undefined ? null : (
          <li key={name} className="border-t border-white/15">
            <Link href={`/mapa/${layer}`} className="group flex min-h-14 items-center gap-3 py-2">
              <span className="grid min-w-0 flex-1">
                <span className="text-sm text-white/75">{name}</span>
                <span className="truncate font-semibold group-hover:underline">{found.station.stationName}</span>
              </span>
              <span className="text-xl font-bold whitespace-nowrap tabular-nums">{format.measure(found.value, unit)}</span>
            </Link>
          </li>
        ),
      )}
    </ul>
  );
}

/** What the numbers are of: where each was measured, and which town the forecast is for. */
export function Sources(props: { here: Here }) {
  const { place, readings, city, now } = props.here;
  const { rise, set } = sunTimes(now, place.longitude, place.latitude);
  const warmth = readings.get("temperature");
  const wind = readings.get("wind-speed");
  const from = COMPASS.get(wind?.station.windDirection ?? "");
  return (
    <div className="grid gap-1.5 text-sm text-white/80">
      <p>
        {say("O sol nasce às", "The sun rises at")} {format.hour(rise.toISOString(), place.longitude)} {say("e põe-se às", "and sets at")}{" "}
        {format.hour(set.toISOString(), place.longitude)}.{from === undefined ? null : ` ${say("O vento vem de", "The wind is from")} ${from.name}.`}
      </p>
      <p>
        {warmth === undefined
          ? null
          : `${say("Temperatura medida às", "Temperature measured at")} ${format.hour(warmth.station.observationTime, place.longitude)} ${say("em", "at")} ${warmth.station.stationName}, ${format.away(warmth.km)}. `}
        {city === undefined ? null : `${say("A previsão mais próxima do IPMA é a de", "IPMA's nearest forecast is for")} ${city.item.city}, ${format.away(city.km)}.`}
      </p>
    </div>
  );
}

export function Land(props: { here: Here }) {
  const { here } = props;
  return (
    <>
      <Loaded read={here.stationRead} what={say("as estações", "the stations")} height="h-80">
        {() => <LastDay here={here} />}
      </Loaded>
      <div>
        {regionOf(here.place.longitude) === "Continente" ? (
          <Fold
            title={say("Últimos 30 dias", "Last 30 days")}
            about={`${say("Temperatura e chuva de cada dia, em média no concelho de", "Each day's temperature and rain, on average over the municipality of")} ${here.place.name}.`}
          >
            <LastMonth place={here.place} />
          </Fold>
        ) : null}
        {here.stations.length === 0 ? null : (
          <Fold title={say("Agora, no país", "Now, across the country")} about={say("Onde está mais calor, mais frio e mais vento.", "Where it is warmest, coldest and windiest.")}>
            <Extremes stations={here.stations} />
          </Fold>
        )}
      </div>
    </>
  );
}
