import {
  ArrowRightIcon,
  CloudRainIcon,
  DropletsIcon,
  FlameIcon,
  GaugeIcon,
  MapPinIcon,
  SunIcon,
  SunriseIcon,
  TriangleAlertIcon,
  UmbrellaIcon,
  WavesIcon,
  WindIcon,
  ChevronDownIcon,
} from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { type CityForecast, readFireRiskAt, readForecasts, readMunicipalMonth, readSea, readStations, readUvAt, readWarnings, type StationReading } from "../api.ts";
import { brief } from "../brief.ts";
import { Chart } from "../components/Chart.tsx";
import { Sky } from "../components/Sky.tsx";
import { StationDay } from "../components/StationDay.tsx";
import { Dot, From, Later, Loaded, Nothing } from "../components/ui.tsx";
import { Button } from "../components/ui/button.tsx";
import { Card, CardDescription, CardHeader, CardTitle } from "../components/ui/card.tsx";
import { Segmented } from "../components/ui/segmented.tsx";
import { Skeleton } from "../components/ui/skeleton.tsx";
import { COMPASS, format, lisbonToday } from "../format.ts";
import { type Read, useRead } from "../lib/data.ts";
import { Link } from "../lib/router.tsx";
import { fresh, MEASURES, type Measure } from "../measures.ts";
import { nearest, type Place } from "../places.ts";
import { known, regionOf } from "../regions.ts";
import { css, FIRE_COLOURS, uvColour, uvName, WARNING_LEVELS } from "../scales.ts";
import { sunPosition, sunTimes } from "../sun.ts";
import { AREAS, inForce, standing } from "../warnings.ts";
import { WeatherIcon, weatherOf } from "../WeatherIcon.tsx";

/** The weather where the reader is: now, the next days, and what the last day and month were like. */

/** Past this the sea is somebody else's. */
const COAST_KM = 40;
/** The mountain observatory's forecast is for 1,400 metres up: only the municipality around it is like it. */
const SUMMIT = { city: "Penhas Douradas", reachKm: 10 };

const dataOf = <Data,>(read: Read<Data>): Data | undefined => (read.state === "ready" ? read.data : undefined);

/** The time now, moved on every minute: the sun, the warnings and "today" all follow it. */
function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

/** The nearest station that measured something in the last hours, for each thing measured: many stations measure only some. */
function nearestReading(place: Place, stations: readonly StationReading[], measure: Measure): { station: StationReading; km: number; value: number } | undefined {
  const found = nearest(
    place,
    stations.filter((station) => known(measure.of(station))),
  );
  const value = found === undefined ? undefined : measure.of(found.item);
  return found === undefined || !known(value) ? undefined : { station: found.item, km: found.km, value };
}

function Tile(props: { title: string; Icon: typeof SunIcon; value: ReactNode; note: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 rounded-2xl border bg-card p-4 shadow-xs">
      <h3 className="flex items-center gap-1.5 text-sm font-medium text-muted-foreground">
        <props.Icon aria-hidden="true" className="size-4 shrink-0" />
        {props.title}
      </h3>
      <p className="text-2xl font-semibold tracking-tight tabular-nums">{props.value}</p>
      {props.children}
      <p className="mt-auto pt-1 text-xs text-muted-foreground">{props.note}</p>
    </div>
  );
}

/** Where the wind comes from, on a dial. */
function Dial(props: { point: string | null }) {
  const from = COMPASS.get(props.point ?? "");
  if (from === undefined) return null;
  return (
    <svg viewBox="0 0 64 64" role="img" aria-label={`Vento de ${from.name}`} className="absolute top-4 right-4 size-14 text-muted-foreground">
      <circle cx="32" cy="32" r="29" fill="none" stroke="var(--border)" strokeWidth="2" />
      <path d="M32 3v5M32 56v5M3 32h5M56 32h5" stroke="currentColor" strokeWidth="1.5" />
      <g transform={`rotate(${from.degrees} 32 32)`} stroke="var(--primary)" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" fill="none">
        <path d="M32 14v34M24.5 40.5l7.5 8 7.5-8" />
      </g>
    </svg>
  );
}

/** The sun's way across the day, and where on it it now is. */
function SunPath(props: { rise: Date; set: Date; now: Date }) {
  const share = (props.now.getTime() - props.rise.getTime()) / (props.set.getTime() - props.rise.getTime());
  const up = share >= 0 && share <= 1;
  const angle = Math.PI * (1 - share);
  return (
    <svg viewBox="0 0 120 50" aria-hidden="true" className="my-1 h-14 w-full max-w-44">
      <path d="M10 44A50 40 0 0 1 110 44" fill="none" stroke="var(--border)" strokeWidth="2.5" />
      <path d="M2 44h116" stroke="var(--border)" strokeWidth="1.5" />
      {up ? <circle cx={60 + 50 * Math.cos(angle)} cy={44 - 40 * Math.sin(angle)} r="6" fill="var(--sun)" stroke="var(--card)" strokeWidth="2" /> : null}
    </svg>
  );
}

function Alerts(props: { place: Place; now: number }) {
  const warnings = dataOf(useRead("warnings", readWarnings));
  const mine = standing(warnings ?? [], props.now).filter((warning) => warning.areaCode === props.place.area);
  if (mine.length === 0) return null;
  return (
    <ul className="grid gap-2">
      {mine.map((warning) => {
        const level = WARNING_LEVELS.get(warning.level);
        return (
          <li key={`${warning.type}:${warning.startTime}`}>
            <Link
              href="/avisos"
              className="flex items-start gap-3 rounded-2xl p-4 shadow-xs"
              style={level === undefined ? undefined : { background: css(level.colour), color: level.ink }}
            >
              <TriangleAlertIcon aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
              <span className="grid gap-0.5">
                <b className="font-semibold">
                  Aviso {level?.name.toLowerCase()}: {warning.type.toLowerCase()}
                </b>
                {warning.text === null ? null : <span className="text-sm">{warning.text}</span>}
                <span className="text-sm">
                  {AREAS.get(warning.areaCode)}, {inForce(warning, props.now) ? "em vigor" : `de ${format.when(warning.startTime, props.place.longitude)}`} até{" "}
                  {format.when(warning.endTime, props.place.longitude)}
                </span>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function DayRow(props: { day: CityForecast; today: string; low: number; high: number }) {
  const { day } = props;
  const { minimumTemperature: min, maximumTemperature: max } = day;
  const wind = COMPASS.get(day.windDirection ?? "");
  const share = (value: number): number => ((value - props.low) / Math.max(1, props.high - props.low)) * 100;
  return (
    <li className="grid grid-cols-[5.5rem_2.25rem_minmax(0,1fr)] items-center gap-x-3 gap-y-1 py-3 sm:grid-cols-[6rem_2.25rem_minmax(0,1fr)_minmax(0,1.1fr)]">
      <span className="font-semibold">{format.dayWord(day.forecastDate, props.today)}</span>
      <WeatherIcon id={day.weatherTypeId} className="size-9" />
      <span className="flex items-center gap-2 tabular-nums">
        <span className="w-8 text-right text-muted-foreground">
          <span className="sr-only">mínima </span>
          {format.degrees(min)}
        </span>
        <span aria-hidden="true" className="relative h-1.5 min-w-10 flex-1 rounded-full bg-muted">
          {known(min) && known(max) ? (
            <span
              className="absolute inset-y-0 rounded-full bg-linear-to-r from-[var(--chart-cool)] to-[var(--chart-warm)]"
              style={{ left: `${share(min)}%`, right: `${100 - share(max)}%` }}
            />
          ) : null}
        </span>
        <span className="w-8 font-semibold">
          <span className="sr-only">máxima </span>
          {format.degrees(max)}
        </span>
      </span>
      <span className="col-span-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground sm:col-span-1">
        <span className="basis-full text-foreground">{day.weatherType}</span>
        {known(day.precipitationProbability) ? (
          <span className="flex items-center gap-1">
            <UmbrellaIcon role="img" aria-label="Probabilidade de chuva" className="size-3.5" /> {Math.round(day.precipitationProbability)} %
          </span>
        ) : null}
        {wind === undefined ? null : (
          <span className="flex items-center gap-1">
            <From point={day.windDirection} className="size-3.5" /> {day.windSpeedClass?.toLowerCase()} de {wind.name}
          </span>
        )}
      </span>
    </li>
  );
}

/** The last day at the nearest station, one measure at a time. */
function LastDay(props: { place: Place; stations: readonly StationReading[] }) {
  const measured = MEASURES.filter((measure) => (nearestReading(props.place, props.stations, measure)?.km ?? Infinity) < COAST_KM);
  const [key, setKey] = useState("temperature");
  const measure = measured.find((each) => each.key === key) ?? measured[0];
  const reading = measure === undefined ? undefined : nearestReading(props.place, props.stations, measure);
  if (measure === undefined || reading === undefined) return null;
  return (
    <Card>
      <CardHeader>
        <div className="grid gap-1">
          <CardTitle>Últimas 24 horas</CardTitle>
          <CardDescription>
            {measure.name} em {measure.unit}, na estação {reading.station.stationName}, {format.away(reading.km)}.
          </CardDescription>
        </div>
      </CardHeader>
      <Segmented label="Medida" segments={measured.map((each) => ({ value: each.key, label: each.short }))} value={measure.key} onChange={setKey} />
      <StationDay station={reading.station} measure={measure} />
    </Card>
  );
}

/** The last thirty days in the municipality. IPMA publishes them for the mainland only. */
function LastMonth(props: { place: Place }) {
  const month = useRead(props.place.code, () => readMunicipalMonth(props.place.code));
  return (
    <Card>
      <div className="grid gap-1">
        <CardTitle>Últimos 30 dias</CardTitle>
        <CardDescription>A temperatura e a chuva de cada dia, em média no concelho de {props.place.name}.</CardDescription>
      </div>
      <Loaded read={month} what="os últimos trinta dias" height="h-[430px]">
        {({ highs, lows, rain }) => {
          const total = rain.reduce((sum, day) => sum + day.value, 0);
          if (highs.length < 2 && rain.length < 2) return <Nothing>O IPMA não tem valores diários recentes para este concelho.</Nothing>;
          return (
            <div className="grid gap-5">
              <div className="grid gap-2">
                <h3 className="text-sm font-medium">Temperatura, °C</h3>
                <Chart
                  series={[
                    { name: "Máxima", colour: "var(--chart-warm)", points: highs },
                    { name: "Mínima", colour: "var(--chart-cool)", points: lows },
                  ]}
                  unit="°C"
                  name="Temperatura máxima e mínima por dia"
                  time={format.shortDate}
                />
              </div>
              <div className="grid gap-2">
                <h3 className="text-sm font-medium">Chuva, {format.measure(total, "mm")} no total</h3>
                <Chart series={[{ name: "Chuva", colour: "var(--chart-cool)", points: rain }]} bars unit="mm" name="Chuva por dia" time={format.shortDate} />
              </div>
            </div>
          );
        }}
      </Loaded>
    </Card>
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
    <Card className="gap-2 max-lg:order-4">
      <CardTitle>Agora, no país</CardTitle>
      <ul className="divide-y">
        {rows.map(({ name, found, unit, layer }) =>
          found === undefined ? null : (
            <li key={name}>
              <Link href={`/mapa/${layer}`} className="group flex min-h-14 items-center gap-3 py-2">
                <span className="grid min-w-0 flex-1">
                  <span className="text-sm text-muted-foreground">{name}</span>
                  <span className="truncate font-medium group-hover:underline">{found.station.stationName}</span>
                </span>
                <span className="text-lg font-semibold whitespace-nowrap tabular-nums">{format.measure(found.value, unit)}</span>
              </Link>
            </li>
          ),
        )}
      </ul>
      <Button variant="outline" asChild>
        <Link href="/mapa/temperatura">
          Ver no mapa <ArrowRightIcon />
        </Link>
      </Button>
    </Card>
  );
}

export function Today(props: { place: Place; chosen: boolean; onSearch: () => void }) {
  const { place } = props;
  const now = useNow();
  const today = lisbonToday();
  const forecastRead = useRead("forecasts", readForecasts);
  const stationRead = useRead("stations", readStations);
  const seaRead = useRead("sea", readSea);
  const mainland = regionOf(place.longitude) === "Continente";
  const fireRead = useRead(`fire:${place.code}`, () => (mainland ? readFireRiskAt(place.code) : Promise.resolve([])));

  const forecasts = (dataOf(forecastRead) ?? []).filter((each) => each.forecastDate >= today);
  const summit = forecasts.find((each) => each.city === SUMMIT.city);
  const nearSummit = summit !== undefined && (nearest(place, [summit])?.km ?? Infinity) < SUMMIT.reachKm;
  const city = nearest(
    place,
    forecasts.filter((each) => nearSummit || each.city !== SUMMIT.city),
  );
  const days = forecasts.filter((each) => each.cityId === city?.item.cityId).toSorted((a, b) => a.forecastDate.localeCompare(b.forecastDate));
  const day = days.find((each) => each.forecastDate === today);

  const cityId = city?.item.cityId;
  const uvRead = useRead(`uv:${cityId ?? ""}`, () => (cityId === undefined ? Promise.resolve([]) : readUvAt(cityId)));
  const uv = dataOf(uvRead)?.find((each) => each.date === today);
  const fire = dataOf(fireRead)?.find((each) => each.forecastDate === today);

  const stations = fresh(dataOf(stationRead) ?? [], now.getTime());
  const readings = new Map(MEASURES.map((measure) => [measure.key, nearestReading(place, stations, measure)]));
  const temperature = readings.get("temperature");
  const wind = readings.get("wind-speed");
  const rain = readings.get("precipitation");
  const humidity = readings.get("humidity");
  const pressure = readings.get("pressure");

  const coast = nearest(
    place,
    (dataOf(seaRead) ?? []).filter((each) => each.forecastDate === today),
  );
  const sea = coast !== undefined && coast.km < COAST_KM ? coast.item : undefined;

  const { elevation } = sunPosition(now, place.longitude, place.latitude);
  const { rise, set } = sunTimes(now, place.longitude, place.latitude);
  const daylight = Math.round((set.getTime() - rise.getTime()) / 60_000);
  const lows = days.flatMap((each) => (known(each.minimumTemperature) ? [each.minimumTemperature] : []));
  const highs = days.flatMap((each) => (known(each.maximumTemperature) ? [each.maximumTemperature] : []));
  const from = (km: number, station: StationReading): string => `${station.stationName}, ${format.away(km)}`;

  return (
    <>
      <section aria-label={`Agora em ${place.name}`} className="relative isolate text-white">
        <Sky elevation={elevation} weather={day === undefined ? "partly" : weatherOf(day.weatherTypeId)} />
        <div className="mx-auto grid w-full max-w-6xl justify-items-start gap-4 px-4 pt-5 pb-16 sm:px-6 lg:pt-10 lg:pb-20">
          <h1>
            <Button variant="glass" className="h-11 rounded-full pr-3 text-base" onClick={props.onSearch}>
              <MapPinIcon />
              {place.name}
              <ChevronDownIcon />
              <span className="sr-only">, mudar de concelho</span>
            </Button>
          </h1>
          {props.chosen ? null : <p className="text-sm">Ainda não escolheu um concelho. Toque no nome para procurar o seu ou usar a sua localização.</p>}
          <div className="flex w-full flex-wrap items-center gap-x-8 gap-y-3">
            <p className="text-8xl leading-none font-semibold tracking-tighter tabular-nums sm:text-9xl">
              {temperature === undefined ? (
                stationRead.state === "loading" ? (
                  <Skeleton className="h-24 w-40 bg-white/20" />
                ) : (
                  "–"
                )
              ) : (
                <>
                  <span className="sr-only">Agora </span>
                  {format.degrees(temperature.value)}
                </>
              )}
            </p>
            {day === undefined ? (
              forecastRead.state === "loading" ? (
                <Skeleton className="h-16 w-52 bg-white/20" />
              ) : null
            ) : (
              <div className="flex items-center gap-3">
                <WeatherIcon id={day.weatherTypeId} night={elevation < -0.833} className="size-16 sm:size-20" />
                <p className="grid">
                  <span className="text-xl font-semibold">{day.weatherType}</span>
                  <span className="text-lg tabular-nums">
                    Máx. {format.degrees(day.maximumTemperature)} · Mín. {format.degrees(day.minimumTemperature)}
                  </span>
                </p>
              </div>
            )}
          </div>
          {day === undefined ? null : (
            <p className="max-w-[46ch] text-lg">
              {brief(
                day,
                days.find((each) => each.forecastDate > today),
              )}
            </p>
          )}
          {temperature === undefined ? null : (
            <p className="text-sm">
              Medido às {format.hour(temperature.station.observationTime, place.longitude)} em {from(temperature.km, temperature.station)}
            </p>
          )}
        </div>
      </section>

      <div className="relative mx-auto -mt-10 grid w-full max-w-6xl gap-4 px-4 pb-10 sm:px-6">
        <Alerts place={place} now={now.getTime()} />
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          {/* On a phone the two columns fall into one, and today's conditions come before the charts. */}
          <div className="contents min-w-0 gap-4 lg:grid">
            <Card className="gap-1 max-lg:order-1">
              <CardTitle>Próximos dias</CardTitle>
              {city === undefined ? null : (
                <CardDescription>
                  Previsão do IPMA para {city.item.city}
                  {city.km < 8 ? "" : `, o local previsto mais próximo, ${format.away(city.km)}`}.
                </CardDescription>
              )}
              <Loaded read={forecastRead} what="a previsão" height="h-56">
                {() =>
                  days.length === 0 ? (
                    <Nothing>O IPMA ainda não publicou a previsão para hoje. Costuma sair de manhã cedo.</Nothing>
                  ) : (
                    <ul className="divide-y">
                      {days.map((each) => (
                        <DayRow key={each.forecastDate} day={each} today={today} low={Math.min(...lows)} high={Math.max(...highs)} />
                      ))}
                    </ul>
                  )
                }
              </Loaded>
            </Card>

            <div className="grid min-w-0 gap-4 max-lg:order-3">
              <Loaded read={stationRead} what="as estações" height="h-80">
                {() => (
                  <Later height="h-80">
                    <LastDay place={place} stations={stations} />
                  </Later>
                )}
              </Loaded>
              {mainland ? (
                <Later height="h-[36rem]">
                  <LastMonth place={place} />
                </Later>
              ) : null}
            </div>
          </div>

          <div className="contents min-w-0 gap-4 lg:grid">
            <h2 className="sr-only">Condições de hoje</h2>
            <div className="grid grid-cols-2 gap-3 max-lg:order-2 sm:gap-4">
              {wind === undefined ? null : (
                <div className="relative col-span-2 grid">
                  <Tile
                    title="Vento"
                    Icon={WindIcon}
                    value={format.measure(wind.value, "km/h")}
                    note={`${COMPASS.has(wind.station.windDirection ?? "") ? `De ${COMPASS.get(wind.station.windDirection ?? "")?.name}. ` : ""}${from(wind.km, wind.station)}`}
                  />
                  <Dial point={wind.station.windDirection} />
                </div>
              )}
              {rain === undefined ? null : (
                <Tile title="Chuva" Icon={CloudRainIcon} value={format.measure(rain.value, "mm")} note={`Na última hora, em ${from(rain.km, rain.station)}`} />
              )}
              {humidity === undefined ? null : <Tile title="Humidade" Icon={DropletsIcon} value={format.measure(humidity.value, "%")} note={from(humidity.km, humidity.station)} />}
              <Tile
                title="Sol"
                Icon={SunriseIcon}
                value={
                  <span className="text-xl">
                    {format.hour(rise.toISOString(), place.longitude)} – {format.hour(set.toISOString(), place.longitude)}
                  </span>
                }
                note={`${Math.floor(daylight / 60)} h ${daylight % 60} min de luz`}
              >
                <SunPath rise={rise} set={set} now={now} />
              </Tile>
              {uv === undefined ? null : (
                <Tile
                  title="Índice UV"
                  Icon={SunIcon}
                  value={format.number(uv.uvIndex)}
                  note={`Máximo de hoje${uv.period === null ? "" : `, entre as ${uv.period.replace("-", " e as ")}`}`}
                >
                  <p className="flex items-center gap-1.5 text-sm">
                    <Dot colour={uvColour(uv.uvIndex)} /> {uvName(uv.uvIndex)}
                  </p>
                </Tile>
              )}
              {fire === undefined ? null : (
                <Tile title="Incêndio" Icon={FlameIcon} value={<span className="text-xl">{fire.riskLabel}</span>} note="Perigo de incêndio rural hoje, no concelho">
                  <span aria-hidden="true" className="flex gap-1 py-1">
                    {FIRE_COLOURS.slice(1).map((colour, index) => (
                      <span
                        key={colour}
                        className="h-1.5 flex-1 rounded-full bg-muted"
                        style={index < fire.riskLevel ? { background: css(FIRE_COLOURS[fire.riskLevel] ?? colour) } : undefined}
                      />
                    ))}
                  </span>
                </Tile>
              )}
              {pressure === undefined ? null : <Tile title="Pressão" Icon={GaugeIcon} value={format.measure(pressure.value, "hPa")} note={from(pressure.km, pressure.station)} />}
              {sea === undefined || coast === undefined ? null : (
                <Link href="/mar" className="col-span-2 grid rounded-2xl">
                  <Tile
                    title="Mar"
                    Icon={WavesIcon}
                    value={format.range(sea.waveHeightMin, sea.waveHeightMax, "m")}
                    note={`Ondas previstas para hoje em ${sea.location.replace(/, costa$/iu, "")}, ${format.away(coast.km)}. Água a ${format.range(sea.seaSurfaceTemperatureMin, sea.seaSurfaceTemperatureMax, "°C")}.`}
                  />
                </Link>
              )}
            </div>
            {stations.length === 0 ? null : <Extremes stations={stations} />}
          </div>
        </div>
      </div>
    </>
  );
}
