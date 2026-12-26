import {
  ActivityIcon,
  CloudRainIcon,
  CloudSunIcon,
  DropletsIcon,
  FlameKindlingIcon,
  FlameIcon,
  GaugeIcon,
  GlassWaterIcon,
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
import {
  type CityForecast,
  readDischarges,
  readEarthquakes,
  readFireRisk,
  readFireSightings,
  readForecasts,
  readReservoirs,
  readSea,
  readStations,
  readUv,
  readWarnings,
} from "../api.ts";
import { readAreas } from "../areas.ts";
import { Tank } from "../components/Tank.tsx";
import { Dot, From } from "../components/ui.tsx";
import { datesFrom } from "../dates.ts";
import { burningAt } from "../fires.ts";
import { COMPASS, format, lisbonToday } from "../format.ts";
import { fresh, MEASURES, type Measure } from "../measures.ts";
import { felt, placeOf } from "../levels/Under.tsx";
import { coastOf } from "../levels/Sea.tsx";
import { StationDay } from "../components/StationDay.tsx";
import { distanceKm, PLACES } from "../places.ts";
import { known } from "../regions.ts";
import { damOf } from "../reservoirs.ts";
import { colourOn, css, FIRE_COLOURS, strip, uvColour, uvInk, uvName, WARNING_LEVELS } from "../scales.ts";
import { Heights, project } from "../terrain/geometry.ts";
import { AREAS, byArea, countOf, inForce, longitudeOf, standing } from "../warnings.ts";
import { WeatherIcon } from "../WeatherIcon.tsx";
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

function forecastMore(day: CityForecast): ReactNode {
  const wind = COMPASS.get(day.windDirection ?? "");
  return (
    <p>
      {day.weatherType}.{known(day.precipitationProbability) ? ` Chuva: ${Math.round(day.precipitationProbability)} % de probabilidade.` : ""}
      {wind === undefined ? "" : ` Vento ${(day.windSpeedClass ?? "").toLowerCase()} de ${wind.name}.`}
    </p>
  );
}

const forecast: Layer = {
  slug: "previsao",
  name: "Previsão",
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
        legend: "Tempo previsto e temperatura máxima.",
        empty: "O IPMA ainda não publicou a previsão.",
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
          empty: "Nenhuma estação mediu isto nas últimas horas.",
          legend: (
            <div className="grid gap-1">
              <span>
                {measure.name} na última hora, {unit}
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
                  Medido às {format.hour(station.observationTime, station.longitude)}
                  {measure.key === "wind-speed" && COMPASS.has(station.windDirection ?? "") ? `, de ${COMPASS.get(station.windDirection ?? "")?.name}` : ""}. Últimas 24 horas:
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
  name: "Avisos",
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
        empty: "Não há avisos em vigor nem previstos.",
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
                      <b className="font-semibold">{warning.type}</b>, {inForce(warning, now) ? "em vigor" : `de ${format.when(warning.startTime, longitudeOf(warning.areaCode))}`}{" "}
                      até {format.when(warning.endTime, longitudeOf(warning.areaCode))}. {warning.text}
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
  name: "Mar",
  Icon: WavesIcon,
  async load() {
    const all = await readSea();
    return {
      dates: datesFrom(
        all.map((each) => each.forecastDate),
        lisbonToday(),
      ),
      draw: (date) => ({
        empty: "O IPMA ainda não publicou a previsão do mar.",
        legend: "Altura máxima das ondas, e para onde vão.",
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
                {COMPASS.has(each.waveDirection ?? "") ? `Ondas de ${COMPASS.get(each.waveDirection ?? "")?.name}. ` : ""}Período de{" "}
                {format.range(each.wavePeriodMin, each.wavePeriodMax, "s")}. Água a {format.range(each.seaSurfaceTemperatureMin, each.seaSurfaceTemperatureMax, "°C")}.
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
  name: "Índice UV",
  Icon: SunIcon,
  async load() {
    const all = await readUv();
    return {
      dates: datesFrom(
        all.map((each) => each.date),
        lisbonToday(),
      ),
      draw: (date) => ({
        empty: "O IPMA não tem previsão do índice ultravioleta.",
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
  name: "Perigo de incêndio",
  Icon: FlameIcon,
  async load() {
    const all = await readFireRisk();
    const names = new Map(PLACES.map((place) => [place.code, place]));
    const labels = new Map(all.map((each) => [each.riskLevel, each.riskLabel]));
    return {
      dates: datesFrom(
        all.map((each) => each.forecastDate),
        lisbonToday(),
      ),
      draw: (date) => ({
        empty: "O IPMA não tem previsão do perigo de incêndio.",
        legend: <Keys of={[...labels].toSorted(([a], [b]) => a - b).map(([level, label]) => [FIRE_COLOURS[level] ?? 0x999999, label] as const)} />,
        marks: all
          .filter((each) => each.forecastDate === date && names.has(each.municipalityCode))
          .toSorted((a, b) => b.riskLevel - a.riskLevel)
          .map((each) => ({
            id: each.municipalityCode,
            longitude: each.longitude,
            latitude: each.latitude,
            name: names.get(each.municipalityCode)?.name ?? each.municipalityCode,
            value: each.riskLabel,
            node: <span className="block size-3.5 rounded-full border border-black/50" style={{ background: css(FIRE_COLOURS[each.riskLevel] ?? 0x999999) }} />,
          })),
      }),
    };
  },
};

const HOUR_MS = 3_600_000;

const fires: Layer = {
  slug: "fogos",
  name: "Fogos",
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
        empty: "O satélite não viu nenhum fogo em Portugal nas últimas 24 horas.",
        legend: "Focos de calor vistos pelo Meteosat nas últimas 24 horas. São sinais num quadrado de 2,5 km, não incêndios confirmados. Em caso de emergência, ligue 112.",
        marks: seen.map(({ fire, hours }) => {
          const town = PLACES.toSorted((a, b) => distanceKm(fire, a) - distanceKm(fire, b))[0];
          return {
            id: `${fire.latitude}:${fire.longitude}`,
            longitude: fire.longitude,
            latitude: fire.latitude,
            name: `Perto de ${town?.name ?? "Portugal"}`,
            value: fire.sure ? "Provável" : "Possível",
            more: () => <p>Visto pela última vez {format.when(fire.seenAt, fire.longitude)}.</p>,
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

const reservoirs: Layer = {
  slug: "barragens",
  name: "Barragens",
  Icon: GlassWaterIcon,
  async load() {
    const all = await readReservoirs();
    return {
      dates: [],
      draw: () => ({
        empty: "O SNIRH não tem leituras recentes das barragens.",
        legend: "A água guardada em cada barragem, da que lhe cabe. Dados do SNIRH e da APA.",
        marks: all
          .toSorted((a, b) => b.capacityHm3 - a.capacityHm3)
          .map((each) => ({
            id: each.station,
            longitude: each.longitude,
            latitude: each.latitude,
            name: damOf(each),
            value: `${Math.round(each.full * 100)} %`,
            more: () => (
              <p>
                {format.number(each.storedHm3)} de {format.number(each.capacityHm3)} milhões de metros cúbicos, a {format.shortDate(each.readAt)}. Bacia do {each.basin}.
              </p>
            ),
            node: (
              <span className="relative grid place-items-center">
                <Tank full={each.full} className={each.capacityHm3 > 900 ? "size-12" : each.capacityHm3 > 150 ? "size-10" : "size-8"} />
                <b className="absolute text-xs font-bold tabular-nums [text-shadow:0_1px_3px_#001a]">{Math.round(each.full * 100)}</b>
              </span>
            ),
          })),
      }),
    };
  },
};

const quakes: Layer = {
  slug: "sismos",
  name: "Sismos",
  Icon: ActivityIcon,
  async load() {
    const all = await readEarthquakes();
    return {
      dates: [],
      draw: () => ({
        empty: "O IPMA não registou sismos nos últimos trinta dias.",
        legend: "Sismos dos últimos trinta dias. O círculo cresce com a magnitude.",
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
                  {known(quake.depth) ? `, a ${format.number(quake.depth)} km de profundidade` : ""}.{felt(quake) ? " Sentido pela população." : ""}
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
  name: "Trovoada",
  Icon: ZapIcon,
  async load() {
    const now = Date.now();
    const recent = (await readDischarges()).filter((each) => now - Date.parse(each.occurredAt) < DAY_MS);
    return {
      dates: [],
      draw: () => ({
        empty: "Nenhuma descarga elétrica localizada nas últimas 24 horas.",
        legend: "Descargas elétricas das últimas 24 horas. As mais recentes são as mais carregadas.",
        marks: recent
          .toSorted((a, b) => b.occurredAt.localeCompare(a.occurredAt))
          .map((each, index) => {
            const town = PLACES.toSorted((a, b) => distanceKm(each, a) - distanceKm(each, b))[0];
            return {
              id: `${each.occurredAt}:${index}`,
              longitude: each.longitude,
              latitude: each.latitude,
              name: `Perto de ${town?.name ?? each.region}`,
              value: format.when(each.occurredAt),
              more: () => <p>Descarga {each.type === "in-cloud" ? "dentro da nuvem" : "entre a nuvem e o solo"}.</p>,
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
  reservoirs,
  quakes,
  lightning,
];
