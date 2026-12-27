import { say } from "../language.ts";
import {
  ActivityIcon,
  CloudRainIcon,
  CloudSunIcon,
  DropletsIcon,
  FlameKindlingIcon,
  FlameIcon,
  GaugeIcon,
  type LucideIcon,
  SunIcon,
  SunMediumIcon,
  ThermometerIcon,
  TriangleAlertIcon,
  WavesIcon,
  WindIcon,
  ZapIcon,
} from "lucide-react";
import type { ReactNode } from "react";
import { type CityForecast, readDischarges, readEarthquakes, readFireRisk, readFireSightings, readForecasts, readSea, readStations, readUv, readWarnings } from "../api.ts";
import { readAreas } from "../areas.ts";
import { Dot, From } from "../components/ui.tsx";
import { datesFrom } from "../dates.ts";
import { burningAt } from "../fires.ts";
import { COMPASS, format, lisbonToday } from "../format.ts";
import { fresh, MEASURES, type Measure } from "../measures.ts";
import { felt, placeOf } from "../details/Quakes.tsx";
import { coastOf } from "../details/Sea.tsx";
import { StationDay } from "../components/StationDay.tsx";
import { distanceKm, PLACES } from "../places.ts";
import { known } from "../regions.ts";
import { colourOn, css, FIRE_COLOURS, fireName, strip, uvColour, uvInk, uvName, WARNING_LEVELS } from "../scales.ts";
import { Heights, project } from "../terrain/geometry.ts";
import { AREAS, byArea, countOf, inForce, kindOf, longitudeOf, standing } from "../warnings.ts";
import { nameOf, WeatherIcon } from "../WeatherIcon.tsx";
import type { Layer } from "./layer.ts";

/** Everything the map can show, each with how it is read and drawn. */

const DAY_MS = 86_400_000;
/** Land no warning is for: pale enough for any level's colour to stand out on. */
const CALM = 0xdfe6df;

const CHIP = "flex items-center rounded-xl bg-slate-950/60 text-sm font-bold text-white tabular-nums ring-1 ring-white/25";
const ROUND = "grid h-7 min-w-7 place-items-center rounded-full border border-black/40 px-1.5 text-sm font-bold tabular-nums shadow-sm";

/** What each colour of a layer stands for. */
function Keys(props: { of: readonly (readonly [colour: number, name: string])[] }) {
  return (
    <ul className="flex flex-wrap gap-x-3 gap-y-1">
      {props.of.map(([colour, name]) => (
        <li key={name} className="flex items-center gap-1.5">
          <Dot colour={colour} /> {name}
        </li>
      ))}
    </ul>
  );
}

/** IPMA's words for the wind's strength, in English. */
const BLOWS = new Map([
  ["Fraco", "Light wind"],
  ["Moderado", "Moderate wind"],
  ["Forte", "Strong wind"],
  ["Muito forte", "Very strong wind"],
]);

function forecastMore(day: CityForecast): ReactNode {
  const wind = COMPASS.get(day.windDirection ?? "");
  return (
    <p>
      {nameOf(day)}.
      {known(day.precipitationProbability)
        ? say(` Chuva: ${Math.round(day.precipitationProbability)} % de probabilidade.`, ` ${Math.round(day.precipitationProbability)}% chance of rain.`)
        : ""}
      {wind === undefined ? "" : say(` Vento ${(day.windSpeedClass ?? "").toLowerCase()} de ${wind.name}.`, ` ${BLOWS.get(day.windSpeedClass ?? "") ?? "Wind"} from ${wind.name}.`)}
    </p>
  );
}

const forecast: Layer = {
  slug: "previsao",
  name: say("Previsão", "Forecast"),
  Icon: CloudSunIcon,
  async load() {
    const today = lisbonToday();
    const days = await readForecasts();
    // Where the country's people are comes first: on a small map not every capital has room.
    const first = ["Lisboa", "Porto", "Faro", "Bragança", "Évora", "Coimbra", "Funchal", "Ponta Delgada"];
    const order = (city: string): number => (first.includes(city) ? first.indexOf(city) : first.length);
    return {
      dates: datesFrom(
        days.map((day) => day.forecastDate),
        today,
      ),
      draw: (date) => ({
        legend: say("Tempo previsto e temperatura máxima.", "Forecast weather and highest temperature."),
        empty: say("O IPMA ainda não publicou a previsão.", "IPMA has not published the forecast yet."),
        marks: days
          .filter((day) => day.forecastDate === date)
          .toSorted((a, b) => order(a.city) - order(b.city))
          .map((day) => ({
            id: day.cityId,
            longitude: day.longitude,
            latitude: day.latitude,
            name: day.city,
            value: `${format.degrees(day.maximumTemperature)} / ${format.degrees(day.minimumTemperature)}`,
            more: () => forecastMore(day),
            node: (
              <span className={`${CHIP} flex-col px-1.5 py-0.5 leading-tight`}>
                <WeatherIcon id={day.weatherTypeId} className="size-7" />
                {format.degrees(day.maximumTemperature)}
              </span>
            ),
          })),
      }),
    };
  },
};

function observed(measure: Measure, Icon: LucideIcon): Layer {
  return {
    slug: measure.slug,
    name: measure.short,
    Icon,
    async load() {
      const stations = fresh(await readStations(), Date.now());
      const readings = stations
        .flatMap((station) => {
          const value = measure.of(station);
          return known(value) ? [{ station, value }] : [];
        })
        .toSorted((a, b) => b.value - a.value);
      // The land takes the measure's colour between stations. No station is near enough to another part of the country to reach it.
      const field = new Heights(40);
      for (const { station, value } of readings) field.add(project([station.longitude, station.latitude]), value);
      const { scale, unit } = measure;
      return {
        dates: [],
        draw: () => ({
          empty: say("Nenhuma estação mediu isto nas últimas horas.", "No station has measured this in the last hours."),
          legend: (
            <div className="grid gap-1">
              <span>
                {measure.name} {say("na última hora", "in the last hour")}, {unit}
              </span>
              <span aria-hidden="true" className="block h-2 rounded-full" style={{ background: strip(scale) }} />
              <span className="flex justify-between tabular-nums">
                {scale.map(([value]) => (
                  <span key={value}>{format.number(value)}</span>
                ))}
              </span>
            </div>
          ),
          paint: readings.length === 0 ? undefined : (point, into) => void into.setHex(colourOn(scale, field.at(point, 6, 12))),
          marks: readings.map(({ station, value }) => ({
            id: station.stationId,
            longitude: station.longitude,
            latitude: station.latitude,
            name: station.stationName,
            value: format.measure(value, unit),
            more: () => (
              <div className="grid gap-2">
                <p>
                  {say("Medido às", "Measured at")} {format.hour(station.observationTime, station.longitude)}
                  {measure.key === "wind-speed" && COMPASS.has(station.windDirection ?? "") ? `, ${say("de", "from")} ${COMPASS.get(station.windDirection ?? "")?.name}` : ""}.{" "}
                  {say("Últimas 24 horas", "Last 24 hours")}:
                </p>
                <StationDay station={station} measure={measure} />
              </div>
            ),
            node: (
              <span className={`${CHIP} gap-0.5 px-1.5 py-px text-xs`}>
                {measure.key === "wind-speed" ? <From point={station.windDirection} className="size-3" /> : null}
                {format.number(value)}
              </span>
            ),
          })),
        }),
      };
    },
  };
}

const warnings: Layer = {
  slug: "avisos",
  name: say("Avisos", "Warnings"),
  Icon: TriangleAlertIcon,
  async load() {
    const [all, areas] = await Promise.all([readWarnings(), readAreas()]);
    const now = Date.now();
    const warned = byArea(standing(all, now));
    const colours = areas.flatMap((area) => {
      const colour = WARNING_LEVELS.get(warned.get(area.code)?.[0]?.level ?? "")?.colour;
      return colour === undefined ? [] : [{ land: area.land, colour }];
    });
    return {
      dates: [],
      draw: () => ({
        empty: say("Não há avisos em vigor nem previstos.", "There are no warnings in force or ahead."),
        legend: <Keys of={[...WARNING_LEVELS.values()].map((level) => [level.colour, level.name] as const)} />,
        paint: (point, into) => void into.setHex(colours.find((area) => area.land.has(point))?.colour ?? CALM),
        marks: [...warned].flatMap(([code, list]) => {
          const level = WARNING_LEVELS.get(list[0]?.level ?? "");
          const towns = PLACES.filter((place) => place.area === code);
          if (level === undefined || towns.length === 0) return [];
          return [
            {
              id: code,
              longitude: towns.reduce((sum, place) => sum + place.longitude, 0) / towns.length,
              latitude: towns.reduce((sum, place) => sum + place.latitude, 0) / towns.length,
              name: AREAS.get(code) ?? code,
              value: `${countOf(list.length)}, ${level.name.toLowerCase()}`,
              more: () => (
                <ul className="grid gap-1">
                  {list.map((warning) => (
                    <li key={`${warning.type}:${warning.startTime}`}>
                      <b className="font-semibold">{kindOf(warning)}</b>,{" "}
                      {inForce(warning, now) ? say("em vigor", "in force") : `${say("de", "from")} ${format.when(warning.startTime, longitudeOf(warning.areaCode))}`}{" "}
                      {say("até", "until")} {format.when(warning.endTime, longitudeOf(warning.areaCode))}. <span lang="pt">{warning.text}</span>
                    </li>
                  ))}
                </ul>
              ),
              node: (
                <span className={ROUND} style={{ background: css(level.colour), color: level.ink }}>
                  {list.length}
                </span>
              ),
            },
          ];
        }),
      }),
    };
  },
};

const sea: Layer = {
  slug: "mar",
  name: say("Mar", "Sea"),
  Icon: WavesIcon,
  async load() {
    const all = await readSea();
    return {
      dates: datesFrom(
        all.map((each) => each.forecastDate),
        lisbonToday(),
      ),
      draw: (date) => ({
        empty: say("O IPMA ainda não publicou a previsão do mar.", "IPMA has not published the sea forecast yet."),
        legend: say("Altura máxima das ondas, e para onde vão.", "Highest waves, and where they are heading."),
        marks: all
          .filter((each) => each.forecastDate === date)
          .toSorted((a, b) => (b.waveHeightMax ?? 0) - (a.waveHeightMax ?? 0))
          .map((each) => ({
            id: each.locationId,
            longitude: each.longitude,
            latitude: each.latitude,
            name: coastOf(each),
            value: format.range(each.waveHeightMin, each.waveHeightMax, "m"),
            more: () => (
              <p>
                {COMPASS.has(each.waveDirection ?? "") ? `${say("Ondas de", "Waves from")} ${COMPASS.get(each.waveDirection ?? "")?.name}. ` : ""}
                {say("Período de", "Period of")} {format.range(each.wavePeriodMin, each.wavePeriodMax, "s")}. {say("Água a", "Water at")}{" "}
                {format.range(each.seaSurfaceTemperatureMin, each.seaSurfaceTemperatureMax, "°C")}.
              </p>
            ),
            node: (
              <span className={`${CHIP} gap-1 px-2 py-0.5`}>
                <From point={each.waveDirection} className="size-3.5 text-sky-300" />
                {format.measure(each.waveHeightMax, "m")}
              </span>
            ),
          })),
      }),
    };
  },
};

const uv: Layer = {
  slug: "uv",
  name: say("Índice UV", "UV index"),
  Icon: SunIcon,
  async load() {
    const all = await readUv();
    return {
      dates: datesFrom(
        all.map((each) => each.date),
        lisbonToday(),
      ),
      draw: (date) => ({
        empty: say("O IPMA não tem previsão do índice ultravioleta.", "IPMA has no forecast of the UV index."),
        legend: <Keys of={[1, 4, 7, 9, 11].map((index) => [uvColour(index), uvName(index)] as const)} />,
        marks: all
          .filter((each) => each.date === date)
          .toSorted((a, b) => b.uvIndex - a.uvIndex)
          .map((each) => ({
            id: each.locationId,
            longitude: each.longitude,
            latitude: each.latitude,
            name: each.location,
            value: `${format.number(each.uvIndex)}, ${uvName(each.uvIndex)}`,
            node: (
              <span className={ROUND} style={{ background: css(uvColour(each.uvIndex)), color: uvInk(each.uvIndex) }}>
                {Math.round(each.uvIndex)}
              </span>
            ),
          })),
      }),
    };
  },
};

const fire: Layer = {
  slug: "incendio",
  name: say("Perigo de incêndio", "Fire danger"),
  Icon: FlameIcon,
  async load() {
    const all = await readFireRisk();
    const names = new Map(PLACES.map((place) => [place.code, place]));
    const labels = new Map(all.map((each) => [each.riskLevel, fireName(each.riskLevel, each.riskLabel)]));
    return {
      dates: datesFrom(
        all.map((each) => each.forecastDate),
        lisbonToday(),
      ),
      draw: (date) => ({
        empty: say("O IPMA não tem previsão do perigo de incêndio.", "IPMA has no forecast of fire danger."),
        legend: <Keys of={[...labels].toSorted(([a], [b]) => a - b).map(([level, label]) => [FIRE_COLOURS[level] ?? 0x999999, label] as const)} />,
        marks: all
          .filter((each) => each.forecastDate === date && names.has(each.municipalityCode))
          .toSorted((a, b) => b.riskLevel - a.riskLevel)
          .map((each) => ({
            id: each.municipalityCode,
            longitude: each.longitude,
            latitude: each.latitude,
            name: names.get(each.municipalityCode)?.name ?? each.municipalityCode,
            value: fireName(each.riskLevel, each.riskLabel),
            node: <span className="block size-3.5 rounded-full border border-black/50" style={{ background: css(FIRE_COLOURS[each.riskLevel] ?? 0x999999) }} />,
          })),
      }),
    };
  },
};

const HOUR_MS = 3_600_000;

const fires: Layer = {
  slug: "fogos",
  name: say("Fogos", "Fires"),
  Icon: FlameKindlingIcon,
  async load() {
    const sightings = await readFireSightings();
    const now = Date.now();
    // Hour by hour back through the day: a fire is shown once, at the last hour it was seen.
    const seen: { fire: ReturnType<typeof burningAt>[number]; hours: number }[] = [];
    for (let hours = 0; hours < 24; hours++) {
      for (const fire of burningAt(sightings, now - hours * HOUR_MS)) if (!seen.some((each) => distanceKm(each.fire, fire) < 6)) seen.push({ fire, hours });
    }
    return {
      dates: [],
      draw: () => ({
        empty: say("O satélite não viu nenhum fogo em Portugal nas últimas 24 horas.", "The satellite has seen no fire in Portugal in the last 24 hours."),
        legend: say(
          "Focos de calor vistos pelo Meteosat nas últimas 24 horas. São sinais num quadrado de 2,5 km, não incêndios confirmados. Em caso de emergência, ligue 112.",
          "Heat seen by Meteosat in the last 24 hours. These are signals in a square of 2.5 km, not confirmed fires. In an emergency, call 112.",
        ),
        marks: seen.map(({ fire, hours }) => {
          const town = PLACES.toSorted((a, b) => distanceKm(fire, a) - distanceKm(fire, b))[0];
          return {
            id: `${fire.latitude}:${fire.longitude}`,
            longitude: fire.longitude,
            latitude: fire.latitude,
            name: `${say("Perto de", "Near")} ${town?.name ?? "Portugal"}`,
            value: fire.sure ? say("Provável", "Likely") : say("Possível", "Possible"),
            more: () => (
              <p>
                {say("Visto pela última vez", "Last seen")} {format.when(fire.seenAt, fire.longitude)}.
              </p>
            ),
            node: (
              <span
                className="block size-4 rounded-full border-2 border-white bg-[#ff6a1f]"
                style={{ opacity: 1 - hours * 0.025, boxShadow: hours < 1 ? "0 0 18px 7px rgb(255 106 31 / 0.75)" : "0 0 8px 1px rgb(255 106 31 / 0.5)" }}
              />
            ),
          };
        }),
      }),
    };
  },
};

const quakes: Layer = {
  slug: "sismos",
  name: say("Sismos", "Earthquakes"),
  Icon: ActivityIcon,
  async load() {
    const all = await readEarthquakes();
    return {
      dates: [],
      draw: () => ({
        empty: say("O IPMA não registou sismos nos últimos trinta dias.", "IPMA has recorded no earthquakes in the last thirty days."),
        legend: say("Sismos dos últimos trinta dias. O círculo cresce com a magnitude.", "Earthquakes of the last thirty days. The circle grows with the magnitude."),
        marks: all
          .filter((quake) => known(quake.magnitude))
          .toSorted((a, b) => (b.magnitude ?? 0) - (a.magnitude ?? 0))
          .map((quake) => {
            const size = 8 + (quake.magnitude ?? 0) * 6;
            return {
              id: quake.id,
              longitude: quake.longitude,
              latitude: quake.latitude,
              name: placeOf(quake),
              value: `Magnitude ${format.number(quake.magnitude ?? 0)}`,
              more: () => (
                <p>
                  {format.when(quake.time)}
                  {known(quake.depth) ? say(`, a ${format.number(quake.depth)} km de profundidade`, `, ${format.number(quake.depth)} km deep`) : ""}.
                  {felt(quake) ? say(" Sentido pela população.", " Felt by people.") : ""}
                </p>
              ),
              node: <span className="block rounded-full border-2 border-[#ff6a4d] bg-[#ff6a4d]/25" style={{ width: size, height: size }} />,
            };
          }),
      }),
    };
  },
};

const lightning: Layer = {
  slug: "trovoada",
  name: say("Trovoada", "Lightning"),
  Icon: ZapIcon,
  async load() {
    const now = Date.now();
    const recent = (await readDischarges()).filter((each) => now - Date.parse(each.occurredAt) < DAY_MS);
    return {
      dates: [],
      draw: () => ({
        empty: say("Nenhuma descarga elétrica localizada nas últimas 24 horas.", "No lightning located in the last 24 hours."),
        legend: say("Descargas elétricas das últimas 24 horas. As mais recentes são as mais carregadas.", "Lightning of the last 24 hours. The most recent is the darkest."),
        marks: recent
          .toSorted((a, b) => b.occurredAt.localeCompare(a.occurredAt))
          .map((each, index) => {
            const town = PLACES.toSorted((a, b) => distanceKm(each, a) - distanceKm(each, b))[0];
            return {
              id: `${each.occurredAt}:${index}`,
              longitude: each.longitude,
              latitude: each.latitude,
              name: `${say("Perto de", "Near")} ${town?.name ?? each.region}`,
              value: format.when(each.occurredAt),
              more: () => (
                <p>
                  {each.type === "in-cloud" ? say("Descarga dentro da nuvem.", "Within the cloud.") : say("Descarga entre a nuvem e o solo.", "Between the cloud and the ground.")}
                </p>
              ),
              node: <span className="block size-2.5 rotate-45 border border-white bg-violet-700" style={{ opacity: 1 - ((now - Date.parse(each.occurredAt)) / DAY_MS) * 0.7 }} />,
            };
          }),
      }),
    };
  },
};

const ICONS = new Map<string, LucideIcon>([
  ["temperature", ThermometerIcon],
  ["precipitation", CloudRainIcon],
  ["wind-speed", WindIcon],
  ["humidity", DropletsIcon],
  ["pressure", GaugeIcon],
  ["radiation", SunMediumIcon],
]);

export const LAYERS: readonly Layer[] = [
  forecast,
  ...MEASURES.map((measure) => observed(measure, ICONS.get(measure.key) ?? GaugeIcon)),
  warnings,
  sea,
  uv,
  fires,
  fire,
  quakes,
  lightning,
];
