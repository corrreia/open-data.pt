import { type CSSProperties, useEffect, useMemo } from "react";
import type { SeriesPoint } from "../api.ts";
import { brief } from "../brief.ts";
import { Figure } from "../components/Figure.tsx";
import type { Pretence } from "../components/Pretend.tsx";
import { Timeline } from "../components/Timeline.tsx";
import { Failed } from "../components/ui.tsx";
import { burningAt } from "../fires.ts";
import { COMPASS, format } from "../format.ts";
import type { Here } from "../here.ts";
import { Link } from "../lib/router.tsx";
import { nearest } from "../places.ts";
import { known } from "../regions.ts";
import { css, WARNING_LEVELS } from "../scales.ts";
import { sunPosition } from "../sun.ts";
import { inForce } from "../warnings.ts";
import { useWorld } from "../world/Stage.tsx";
import { setAir } from "../world/sound.ts";
import { type Measured, skyAt } from "../world/weather.ts";
import type { Weather } from "../world/world.ts";

/** The top of the page: the sky over the place, and time to pull it through. */

/** A reading this far from the moment asked for still speaks for it. */
const APART_MS = 50 * 60_000;

function closest(points: readonly SeriesPoint[], at: number): SeriesPoint | undefined {
  let best: SeriesPoint | undefined;
  for (const point of points) if (best === undefined || Math.abs(Date.parse(point.eventTime) - at) < Math.abs(Date.parse(best.eventTime) - at)) best = point;
  return best !== undefined && Math.abs(Date.parse(best.eventTime) - at) < APART_MS ? best : undefined;
}

const dateOf = (at: Date): string => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Lisbon" }).format(at);
/** A fire this near is worth saying. */
const SMELT_KM = 60;
/** What IPMA's words for the wind's strength come to, in kilometres an hour. */
const BLOWS = new Map([
  ["Fraco", 9],
  ["Moderado", 25],
  ["Forte", 45],
  ["Muito forte", 65],
]);

interface Scene {
  /** What the number says, and of when and where. */
  figure: { text: string; value: number | undefined };
  title: string;
  note: string;
  weather: Partial<Weather>;
}

function sceneOf(here: Here, moment: Date | undefined): Scene {
  const at = moment ?? here.now;
  const { place, readings, past } = here;
  const sun = sunPosition(at, place.longitude, place.latitude);
  const date = dateOf(at);
  const day = here.days.find((each) => each.forecastDate === date);
  const wind = readings.get("wind-speed");
  const blowing = { wind: wind?.value ?? 10, windFrom: COMPASS.get(wind?.station.windDirection ?? "")?.degrees ?? 300 };

  if (at.getTime() <= here.now.getTime()) {
    const temperature = moment === undefined ? undefined : closest(past.temperature, at.getTime());
    const reading = readings.get("temperature");
    const value = moment === undefined ? reading?.value : temperature?.value;
    const [rain, radiation] = [closest(past.precipitation, at.getTime()), closest(past.radiation, at.getTime())];
    const measured: Measured = {
      rain: moment === undefined ? readings.get("precipitation")?.value : rain?.value,
      radiation: moment === undefined ? readings.get("radiation")?.value : radiation?.value,
      temperature: value,
    };
    // Radiation is a sum over the hour that ends at its reading: it is weighed against the sun of the middle of that hour.
    const lit = Date.parse((moment === undefined ? readings.get("radiation")?.station.observationTime : radiation?.eventTime) ?? at.toISOString()) - 30 * 60_000;
    const wet = known(measured.rain) && measured.rain > 0 ? `${format.measure(measured.rain, "mm")} de chuva numa hora` : undefined;
    return {
      figure: { text: format.degrees(value ?? null), value },
      title: moment === undefined ? (day?.weatherType ?? "") : (wet ?? (value === undefined ? "Sem leitura desta hora" : "Sem chuva")),
      note:
        reading === undefined || value === undefined
          ? ""
          : `Medido às ${format.hour(moment === undefined ? reading.station.observationTime : (temperature?.eventTime ?? ""), place.longitude)} em ${reading.station.stationName}, ${format.away(reading.km)}`,
      weather: {
        ...skyAt(day?.weatherTypeId, measured, sunPosition(new Date(lit), place.longitude, place.latitude), moment === undefined && here.lightning),
        temperature: value ?? 15,
        ...blowing,
      },
    };
  }
  const maximum = day?.maximumTemperature ?? undefined;
  return {
    figure: { text: format.degrees(maximum ?? null), value: maximum },
    title: day?.weatherType ?? "",
    note:
      day === undefined
        ? ""
        : `Máxima prevista para ${format.dayWord(day.forecastDate, here.today).toLowerCase()} em ${day.city}. Mínima de ${format.degrees(day.minimumTemperature)}`,
    weather: {
      ...skyAt(day?.weatherTypeId, undefined, sun, false),
      temperature: maximum ?? 15,
      wind: BLOWS.get(day?.windSpeedClass ?? "") ?? blowing.wind,
      windFrom: COMPASS.get(day?.windDirection ?? "")?.degrees ?? blowing.windFrom,
    },
  };
}

export function Sky(props: {
  here: Here;
  moment: Date | undefined;
  onMoment: (moment: Date | undefined) => void;
  pretence: Pretence | undefined;
  onReal: () => void;
  hint: string | undefined;
}) {
  const { here, moment, pretence } = props;
  const world = useWorld();
  const real = sceneOf(here, moment);
  const scene: Scene =
    pretence === undefined
      ? real
      : {
          figure: { text: format.degrees(pretence.weather.temperature ?? null), value: pretence.weather.temperature },
          title: pretence.name,
          note: "Simulação, só para ver o efeito. Não é a previsão nem o tempo que faz.",
          weather: pretence.weather,
        };
  const day = here.days.find((each) => each.forecastDate === here.today);

  const shown = JSON.stringify(scene.weather);
  useEffect(() => {
    // SAFETY: the same weather, written out above so that an equal one is not set again.
    const weather = JSON.parse(shown) as Partial<Weather>;
    world?.setWeather(weather);
    setAir(weather.rain ?? 0, weather.wind ?? 10);
  }, [world, shown]);
  // SAFETY: React passes custom properties through, though its types do not name them.
  const shade = { "--shade": (scene.weather.cover ?? 0) > 0.6 ? "18 27 42" : "16 66 128" } as CSSProperties;
  const at = (moment ?? here.now).getTime();
  useEffect(() => world?.setTime(new Date(at)), [world, at]);
  // Real fires have no place in made-up weather, nor in a day that has yet to come.
  const pretended = pretence !== undefined;
  const fires = useMemo(() => (pretended ? [] : burningAt(here.sightings, at)), [here.sightings, at, pretended]);
  useEffect(() => world?.setFires(fires), [world, fires]);
  const fire = nearest(here.place, fires);

  return (
    <section
      aria-label={`O céu em ${here.place.name}`}
      className="flex min-h-svh flex-col pt-[calc(4.75rem+env(safe-area-inset-top))] pb-[calc(5rem+env(safe-area-inset-bottom))] text-shadow-sky"
    >
      <div className="mx-auto grid w-full max-w-6xl gap-1 px-5 sm:px-8">
        <h1 className="sr-only">O tempo em {here.place.name}</h1>
        <Figure text={scene.figure.text} value={scene.figure.value} />
        <div
          role="status"
          // A breath of shade behind the words, for when what is behind them is white: blue in a blue sky, slate under cloud.
          style={shade}
          className="relative grid w-fit gap-1.5 pt-2 before:absolute before:-inset-x-44 before:-inset-y-36 before:-z-10 before:bg-[radial-gradient(closest-side,rgb(var(--shade)/0.42),rgb(var(--shade)/0.28)_40%,rgb(var(--shade)/0.09)_72%,transparent)]"
        >
          <p className="text-2xl leading-tight font-bold sm:text-3xl">{scene.title}</p>
          {moment === undefined && pretence === undefined && day !== undefined ? (
            <p className="max-w-[40ch] text-base font-semibold sm:text-lg">
              Hoje entre {format.degrees(day.minimumTemperature)} e {format.degrees(day.maximumTemperature)}.{" "}
              {brief(
                day,
                here.days.find((each) => each.forecastDate > here.today),
              )}
            </p>
          ) : null}
          <p className="max-w-[46ch] text-sm font-semibold text-white/90">{scene.note}</p>
          {pretence === undefined ? null : (
            <button type="button" onClick={props.onReal} className="mt-1 h-11 w-fit cursor-pointer rounded-full bg-white px-4 text-sm font-semibold text-slate-900">
              Voltar ao tempo real
            </button>
          )}
          {props.hint === undefined ? null : <p className="max-w-[46ch] text-sm font-semibold text-white/90">{props.hint}</p>}
        </div>
        {here.forecastRead.state === "failed" ? <Failed what="a previsão" message={here.forecastRead.message} retry={here.forecastRead.retry} /> : null}
        {here.warnings.length === 0 || pretence !== undefined ? null : (
          <ul className="mt-3 grid max-w-xl gap-1.5">
            {here.warnings.slice(0, 2).map((warning) => {
              const level = WARNING_LEVELS.get(warning.level);
              return (
                <li key={`${warning.type}:${warning.startTime}`}>
                  <Link href="/mapa/avisos" className="pane flex items-center gap-3 rounded-full py-2 pr-4 pl-3 text-sm">
                    <span
                      aria-hidden="true"
                      className="size-3.5 shrink-0 rounded-full"
                      style={level === undefined ? undefined : { background: css(level.colour), boxShadow: `0 0 14px 3px ${css(level.colour)}` }}
                    />
                    <span>
                      <b className="font-bold">
                        Aviso {level?.name.toLowerCase()}: {warning.type.toLowerCase()}
                      </b>
                      , {inForce(warning, here.now.getTime()) ? "" : `de ${format.when(warning.startTime, here.place.longitude)} `}até{" "}
                      {format.when(warning.endTime, here.place.longitude)}
                    </span>
                  </Link>
                </li>
              );
            })}
            {here.warnings.length > 2 ? (
              <li>
                <Link href="/mapa/avisos" className="px-3 text-sm font-semibold underline underline-offset-4">
                  Mais {here.warnings.length - 2} para esta zona
                </Link>
              </li>
            ) : null}
          </ul>
        )}
        {fire === undefined || fire.km > SMELT_KM ? null : (
          <Link href="/mapa/fogos" className="pane mt-1.5 flex w-fit max-w-xl items-center gap-3 rounded-full py-2 pr-4 pl-3 text-sm">
            <span aria-hidden="true" className="size-3.5 shrink-0 rounded-full bg-[#ff7a2e] shadow-[0_0_14px_3px_#ff7a2e]" />
            <span>
              <b className="font-bold">
                {fire.item.sure ? "Provável incêndio" : "Possível incêndio"} {format.away(fire.km)}
              </b>
              , visto por satélite às {format.hour(fire.item.seenAt, here.place.longitude)}
            </span>
          </Link>
        )}
      </div>
      <div className="mt-auto pt-14">
        <Timeline here={here} moment={moment} onMoment={props.onMoment} />
      </div>
    </section>
  );
}
