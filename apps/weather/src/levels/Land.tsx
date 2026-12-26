import { type ReactNode, useState } from "react";
import { readMunicipalMonth, type StationReading } from "../api.ts";
import { Chart } from "../components/Chart.tsx";
import { StationDay } from "../components/StationDay.tsx";
import { Tank } from "../components/Tank.tsx";
import { Later, Loaded, Nothing } from "../components/ui.tsx";
import { Segmented } from "../components/ui/segmented.tsx";
import { COMPASS, format } from "../format.ts";
import { type Here, NEAR_KM } from "../here.ts";
import { useRead } from "../lib/data.ts";
import { Link } from "../lib/router.tsx";
import { MEASURES } from "../measures.ts";
import { damOf } from "../reservoirs.ts";
import type { Place } from "../places.ts";
import { known, regionOf } from "../regions.ts";
import { css, FIRE_COLOURS, uvColour, uvName } from "../scales.ts";
import { sunTimes } from "../sun.ts";

/** The ground: what is measured there now, line by line, and what the last day and month were like. */

/** One thing known of the place: its name, its value as large as it matters, and where that comes from. */
export function Line(props: { name: string; value: ReactNode; unit?: string; note?: ReactNode; children?: ReactNode }) {
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-x-4 border-t border-white/25 py-3.5">
      <span className="grid gap-0.5 self-center">
        <span className="text-lg font-semibold">{props.name}</span>
        {props.note === undefined ? null : <span className="text-sm text-white/75">{props.note}</span>}
      </span>
      <span className="flex items-center gap-3">
        {props.children}
        <span className="text-right text-5xl leading-none font-bold tabular-nums [font-stretch:80%] [word-spacing:0.08em] sm:text-6xl">
          {props.value}
          {props.unit === undefined ? null : <span className="ml-1 text-lg font-semibold tracking-normal [font-stretch:100%]">{props.unit}</span>}
        </span>
      </span>
    </li>
  );
}

/** Steps lit up to where the value has got to. */
function Steps(props: { colours: readonly number[]; lit: number }) {
  return (
    <span aria-hidden="true" className="flex items-end gap-1">
      {props.colours.map((colour, index) => (
        <span
          key={colour}
          className="w-2 rounded-full bg-white/20"
          style={index < props.lit ? { height: 14 + index * 6, background: css(colour), boxShadow: `0 0 12px ${css(colour)}` } : { height: 14 + index * 6 }}
        />
      ))}
    </span>
  );
}

function Heading(props: { title: string; about?: ReactNode }) {
  return (
    <header className="grid gap-1">
      <h3 className="text-2xl font-bold [font-stretch:112%]">{props.title}</h3>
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
      <Heading title="Últimas 24 horas" about={`${measure.name} em ${measure.unit}, na estação ${reading.station.stationName}, ${format.away(reading.km)}.`} />
      <Segmented label="Medida" segments={measured.map((each) => ({ value: each.key, label: each.short }))} value={measure.key} onChange={setKey} />
      <StationDay station={reading.station} measure={measure} />
    </div>
  );
}

/** The last thirty days in the municipality. IPMA publishes them for the mainland only. */
function LastMonth(props: { place: Place }) {
  const month = useRead(props.place.code, () => readMunicipalMonth(props.place.code));
  return (
    <div className="grid min-w-0 gap-3">
      <Heading title="Últimos 30 dias" about={`A temperatura e a chuva de cada dia, em média no concelho de ${props.place.name}.`} />
      <Loaded read={month} what="os últimos trinta dias" height="h-[430px]">
        {({ highs, lows, rain }) => {
          if (highs.length < 2 && rain.length < 2) return <Nothing>O IPMA não tem valores diários recentes para este concelho.</Nothing>;
          const total = rain.reduce((sum, day) => sum + day.value, 0);
          return (
            <div className="grid gap-5">
              <Chart
                series={[
                  { name: "Máxima, °C", colour: "var(--chart-warm)", points: highs },
                  { name: "Mínima, °C", colour: "var(--chart-cool)", points: lows },
                ]}
                unit="°C"
                name="Temperatura máxima e mínima por dia"
                time={format.shortDate}
              />
              <div className="grid gap-2">
                <h4 className="text-sm font-semibold">Chuva: {format.measure(total, "mm")} no total</h4>
                <Chart series={[{ name: "Chuva", colour: "var(--chart-cool)", points: rain }]} bars unit="mm" name="Chuva por dia" time={format.shortDate} />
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
    { name: "Mais quente", found: best("temperature", 1), unit: "°C", layer: "temperatura" },
    { name: "Mais frio", found: best("temperature", -1), unit: "°C", layer: "temperatura" },
    { name: "Mais vento", found: best("wind-speed", 1), unit: "km/h", layer: "vento" },
    { name: "Mais chuva numa hora", found: rain !== undefined && rain.value > 0 ? rain : undefined, unit: "mm", layer: "chuva" },
  ];
  return (
    <div className="grid gap-3">
      <Heading title="Agora, no país" />
      <ul>
        {rows.map(({ name, found, unit, layer }) =>
          found === undefined ? null : (
            <li key={name} className="border-t border-white/25">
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
    </div>
  );
}

export function Land(props: { here: Here }) {
  const { here } = props;
  const { place, readings, uv, fire, reservoir, now } = here;
  const get = (key: string) => readings.get(key);
  const [wind, rain, humidity, pressure] = [get("wind-speed"), get("precipitation"), get("humidity"), get("pressure")];
  const from = COMPASS.get(wind?.station.windDirection ?? "");
  const { rise, set } = sunTimes(now, place.longitude, place.latitude);
  const daylight = Math.round((set.getTime() - rise.getTime()) / 60_000);
  const where = (reading: { km: number; station: StationReading }): string => `${reading.station.stationName}, ${format.away(reading.km)}`;
  return (
    <div className="mx-auto grid w-full max-w-6xl gap-14 px-5 pt-24 pb-16 text-shadow-sky sm:px-8 lg:grid-cols-2 lg:gap-x-16">
      <div className="grid content-start gap-3">
        <h2 className="text-6xl font-extrabold tracking-tight [font-stretch:125%] sm:text-7xl">Terra</h2>
        <ul>
          {wind === undefined ? null : (
            <Line name="Vento" value={format.number(wind.value)} unit="km/h" note={`${from === undefined ? "" : `De ${from.name}. `}${where(wind)}`}>
              {from === undefined ? null : (
                <svg viewBox="0 0 40 40" aria-hidden="true" className="size-10" style={{ rotate: `${from.degrees + 180}deg` }}>
                  <path d="M20 4l10 30-10-7-10 7z" fill="#fff" />
                </svg>
              )}
            </Line>
          )}
          {rain === undefined ? null : <Line name="Chuva" value={format.number(rain.value)} unit="mm" note={`Na última hora medida. ${where(rain)}`} />}
          {humidity === undefined ? null : <Line name="Humidade" value={Math.round(humidity.value)} unit="%" note={where(humidity)} />}
          {pressure === undefined ? null : <Line name="Pressão" value={format.number(pressure.value)} unit="hPa" note={where(pressure)} />}
          {uv === undefined ? null : (
            <Line name="Índice UV" value={format.number(uv.uvIndex)} note={`Máximo previsto para hoje: ${uvName(uv.uvIndex)}`}>
              <Steps colours={[1, 4, 7, 9, 11].map(uvColour)} lit={[0, 3, 6, 8, 11].filter((step) => uv.uvIndex >= step).length} />
            </Line>
          )}
          {fire === undefined ? null : (
            <Line name="Perigo de incêndio" value={fire.riskLevel} unit="de 5" note={`${fire.riskLabel}, previsto para hoje no concelho`}>
              <Steps colours={FIRE_COLOURS.slice(1)} lit={fire.riskLevel} />
            </Line>
          )}
          {reservoir === undefined ? null : (
            <Line
              name="Barragem"
              value={Math.round(reservoir.item.full * 100)}
              unit="% cheia"
              note={`${damOf(reservoir.item)}, ${format.away(reservoir.km)}. Lida a ${format.shortDate(reservoir.item.readAt)}`}
            >
              <Tank full={reservoir.item.full} className="size-10" />
            </Line>
          )}
          <Line
            name="Sol"
            value={`${Math.floor(daylight / 60)}:${String(daylight % 60).padStart(2, "0")}`}
            unit="h"
            note={`Nasce às ${format.hour(rise.toISOString(), place.longitude)}, põe-se às ${format.hour(set.toISOString(), place.longitude)}`}
          />
        </ul>
      </div>
      <div className="grid min-w-0 content-start gap-14 lg:pt-24">
        <Loaded read={here.stationRead} what="as estações" height="h-80">
          {() => (
            <Later height="h-80">
              <LastDay here={here} />
            </Later>
          )}
        </Loaded>
        {here.stations.length === 0 ? null : <Extremes stations={here.stations} />}
      </div>
      {regionOf(place.longitude) === "Continente" ? (
        <div className="min-w-0 lg:col-span-2">
          <Later height="h-[36rem]">
            <LastMonth place={place} />
          </Later>
        </div>
      ) : null}
    </div>
  );
}
