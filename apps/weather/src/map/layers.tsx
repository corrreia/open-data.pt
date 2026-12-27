import { say } from "../language.ts";
import {
  ActivityIcon,
  CloudRainIcon,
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
import { readDischarges, readEarthquakes, readFireRisk, readFireSightings, readSea, readStations, readUv, readWarnings, type Warning } from "../api.ts";
import { readAreas } from "../areas.ts";
import { Dot, From } from "../components/ui.tsx";
import { datesFrom } from "../dates.ts";
import { burningAt } from "../fires.ts";
import { COMPASS, format, lisbonToday } from "../format.ts";
import { fresh, MEASURES, type Measure } from "../measures.ts";
import { felt, placeOf } from "../details/Quakes.tsx";
import { coastOf } from "../details/Sea.tsx";
import { StationDay } from "../components/StationDay.tsx";
import { distanceKm, nearest, type Place, PLACES } from "../places.ts";
import { known } from "../regions.ts";
import { colourOn, FIRE_COLOURS, fireName, type Scale, strip, uvColour, uvName, WARNING_LEVELS } from "../scales.ts";
import { Heights, project } from "../terrain/geometry.ts";
import { AREAS, byArea, countOf, inForce, kindOf, longitudeOf, standing } from "../warnings.ts";
import type { Drawn, Layer, MapMark, Shown } from "./layer.ts";

/** Everything the map can show, each with how it is read and drawn. */

const DAY_MS = 86_400_000;

/** Told apart by its colour alone, the land that is left as it is. */
const BARE = -1;
/** Past this a forecast or a reading is not of a place. */
const REACH_KM = 90;

/** What the nearest mark says, for a place that has none of its own. */
function nearestMark(place: Place, marks: readonly MapMark[], reachKm = REACH_KM): Shown | undefined {
  const found = nearest(place, marks);
  return found === undefined || found.km > reachKm ? undefined : found.item;
}

/** Colours the land between the values known on it, and leaves bare what none of them is near. */
function painter(scale: Scale, values: readonly { longitude: number; latitude: number; value: number }[]): Drawn["paint"] {
  if (values.length === 0) return undefined;
  const field = new Heights(REACH_KM);
  for (const { longitude, latitude, value } of values) field.add(project([longitude, latitude]), value);
  return (point, into) => void (field.near(point, REACH_KM) ? into.setHex(colourOn(scale, field.at(point, 6, 12))) : into.setRGB(BARE, BARE, BARE));
}

/** How many of something there were, and where the nearest was: what a layer of events says of any place. */
function counted(place: Place, marks: readonly MapMark[], one: string, many: string): Shown | undefined {
  if (marks.length === 0) return undefined;
  const near = nearest(place, marks);
  return {
    big: String(marks.length),
    name: marks.length === 1 ? one : many,
    line: near === undefined ? undefined : `${say("O mais perto", "The nearest")}: ${near.item.value.toLowerCase()}, ${format.away(near.km)}.`,
  };
}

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

function observed(measure: Measure, Icon: LucideIcon): Layer {
  return {
    slug: measure.slug,
    name: measure.short,
    Icon,
    events: false,
    async load() {
      const stations = fresh(await readStations(), Date.now());
      const readings = stations
        .flatMap((station) => {
          const value = measure.of(station);
          return known(value) ? [{ station, value }] : [];
        })
        .toSorted((a, b) => b.value - a.value);
      const { scale, unit } = measure;
      const paint = painter(
        scale,
        readings.map(({ station, value }) => ({ longitude: station.longitude, latitude: station.latitude, value })),
      );
      return {
        dates: [],
        draw: () => {
          const marks = readings.map(({ station, value }): MapMark => ({
            id: station.stationId,
            longitude: station.longitude,
            latitude: station.latitude,
            name: station.stationName,
            value: format.measure(value, unit),
            ...(measure.key === "temperature" ? { big: format.degrees(value) } : { big: format.number(measure.key === "precipitation" ? value : Math.round(value)), unit }),
            icon: measure.key === "wind-speed" ? <From point={station.windDirection} /> : null,
            stands: true,
            line: `${say("Medido às", "Measured at")} ${format.hour(station.observationTime, station.longitude)}${
              measure.key === "wind-speed" && COMPASS.has(station.windDirection ?? "") ? `, ${say("de", "from")} ${COMPASS.get(station.windDirection ?? "")?.name}` : ""
            }.`,
            more: () => (
              <div className="grid gap-2">
                <p>{say("Últimas 24 horas", "Last 24 hours")}:</p>
                <StationDay station={station} measure={measure} />
              </div>
            ),
          }));
          return {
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
            empty: say("Nenhuma estação mediu isto nas últimas horas.", "No station has measured this in the last hours."),
            paint,
            marks,
            at: (place) => nearestMark(place, marks),
          };
        },
      };
    },
  };
}

/** What the warnings of one area say, the gravest in words short enough to be the first thing read. */
function warned(code: string, list: readonly Warning[], now: number): Shown | undefined {
  const [first] = list;
  const level = WARNING_LEVELS.get(first?.level ?? "");
  if (first === undefined || level === undefined) return undefined;
  const when = inForce(first, now)
    ? `${say("em vigor até", "in force until")} ${format.when(first.endTime, longitudeOf(code))}`
    : `${say("a partir de", "from")} ${format.when(first.startTime, longitudeOf(code))}`;
  return {
    big: level.name,
    colour: level.colour,
    name: AREAS.get(code) ?? code,
    line: `${kindOf(first)}, ${when}.${list.length > 1 ? ` ${say("Ao todo", "In all")}: ${countOf(list.length)}.` : ""}`,
  };
}

const warnings: Layer = {
  slug: "avisos",
  name: say("Avisos", "Warnings"),
  Icon: TriangleAlertIcon,
  events: false,
  async load() {
    const [all, areas] = await Promise.all([readWarnings(), readAreas()]);
    const now = Date.now();
    const lists = byArea(standing(all, now));
    const colours = areas.flatMap((area) => {
      const colour = WARNING_LEVELS.get(lists.get(area.code)?.[0]?.level ?? "")?.colour;
      return colour === undefined ? [] : [{ land: area.land, colour }];
    });
    return {
      dates: [],
      draw: () => ({
        empty: say("Não há avisos em vigor nem previstos.", "There are no warnings in force or ahead."),
        legend: <Keys of={[...WARNING_LEVELS.values()].map((level) => [level.colour, level.name] as const)} />,
        paint:
          colours.length === 0
            ? undefined
            : (point, into) => {
                const colour = colours.find((area) => area.land.has(point))?.colour;
                if (colour === undefined) into.setRGB(BARE, BARE, BARE);
                else into.setHex(colour);
              },
        at: (place) =>
          warned(place.area, lists.get(place.area) ?? [], now) ?? {
            big: say("Sem avisos", "No warnings"),
            name: AREAS.get(place.area) ?? place.district,
            line: say("O IPMA não prevê aqui nada que mereça aviso.", "IPMA foresees nothing here worth a warning."),
          },
        marks: [...lists].flatMap(([code, list]): MapMark[] => {
          const shown = warned(code, list, now);
          const towns = PLACES.filter((place) => place.area === code);
          if (shown === undefined || towns.length === 0) return [];
          return [
            {
              ...shown,
              id: code,
              longitude: towns.reduce((sum, place) => sum + place.longitude, 0) / towns.length,
              latitude: towns.reduce((sum, place) => sum + place.latitude, 0) / towns.length,
              value: `${countOf(list.length)}, ${shown.big.toLowerCase()}`,
              stands: true,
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
  events: false,
  async load() {
    const all = await readSea();
    return {
      dates: datesFrom(
        all.map((each) => each.forecastDate),
        lisbonToday(),
      ),
      draw: (date) => {
        const marks = all
          .filter((each) => each.forecastDate === date)
          .toSorted((a, b) => (b.waveHeightMax ?? 0) - (a.waveHeightMax ?? 0))
          .map((each): MapMark => ({
            id: each.locationId,
            longitude: each.longitude,
            latitude: each.latitude,
            name: coastOf(each),
            value: format.range(each.waveHeightMin, each.waveHeightMax, "m"),
            big: known(each.waveHeightMax) ? format.number(each.waveHeightMax) : "–",
            unit: "m",
            icon: <From point={each.waveDirection} />,
            stands: true,
            line: `${COMPASS.has(each.waveDirection ?? "") ? `${say("Ondas de", "Waves from")} ${COMPASS.get(each.waveDirection ?? "")?.name}, ` : ""}${say("água a", "water at")} ${format.range(each.seaSurfaceTemperatureMin, each.seaSurfaceTemperatureMax, "°C")}.`,
            more: () => (
              <p>
                {COMPASS.has(each.waveDirection ?? "") ? `${say("Ondas de", "Waves from")} ${COMPASS.get(each.waveDirection ?? "")?.name}. ` : ""}
                {say("Período de", "Period of")} {format.range(each.wavePeriodMin, each.wavePeriodMax, "s")}. {say("Água a", "Water at")}{" "}
                {format.range(each.seaSurfaceTemperatureMin, each.seaSurfaceTemperatureMax, "°C")}.
              </p>
            ),
          }));
        return {
          empty: say("O IPMA ainda não publicou a previsão do mar.", "IPMA has not published the sea forecast yet."),
          legend: say("Altura máxima das ondas, e para onde vão.", "Highest waves, and where they are heading."),
          marks,
          // Every place has a nearest shore, however far inland it is.
          at: (place) => nearestMark(place, marks, Infinity),
        };
      },
    };
  },
};

/** The middle of each class of the index, for the land to blend between. */
const UV_CLASSES = [1, 4, 7, 9, 11] as const;
const UV_SCALE: Scale = UV_CLASSES.map((index) => [index, uvColour(index)] as const);

const uv: Layer = {
  slug: "uv",
  name: say("Índice UV", "UV index"),
  Icon: SunIcon,
  events: false,
  async load() {
    const all = await readUv();
    return {
      dates: datesFrom(
        all.map((each) => each.date),
        lisbonToday(),
      ),
      draw: (date) => {
        const days = all.filter((each) => each.date === date).toSorted((a, b) => b.uvIndex - a.uvIndex);
        const marks = days.map((each): MapMark => ({
          id: each.locationId,
          longitude: each.longitude,
          latitude: each.latitude,
          name: each.location,
          value: `${format.number(each.uvIndex)}, ${uvName(each.uvIndex)}`,
          big: String(Math.round(each.uvIndex)),
          colour: uvColour(each.uvIndex),
          stands: true,
          line: `${say("Índice ultravioleta", "Ultraviolet index")} ${uvName(each.uvIndex)}.`,
        }));
        return {
          empty: say("O IPMA não tem previsão do índice ultravioleta.", "IPMA has no forecast of the UV index."),
          legend: <Keys of={UV_CLASSES.map((index) => [uvColour(index), uvName(index)] as const)} />,
          paint: painter(
            UV_SCALE,
            days.map(({ longitude, latitude, uvIndex }) => ({ longitude, latitude, value: uvIndex })),
          ),
          marks,
          at: (place) => nearestMark(place, marks),
        };
      },
    };
  },
};

const FIRE_SCALE: Scale = FIRE_COLOURS.slice(1).map((colour, index) => [index + 1, colour] as const);

const fire: Layer = {
  slug: "incendio",
  name: say("Perigo de incêndio", "Fire danger"),
  Icon: FlameIcon,
  events: false,
  async load() {
    const all = await readFireRisk();
    const names = new Map(PLACES.map((place) => [place.code, place]));
    const labels = new Map(all.map((each) => [each.riskLevel, fireName(each.riskLevel, each.riskLabel)]));
    return {
      dates: datesFrom(
        all.map((each) => each.forecastDate),
        lisbonToday(),
      ),
      draw: (date) => {
        const risks = all.filter((each) => each.forecastDate === date && names.has(each.municipalityCode)).toSorted((a, b) => b.riskLevel - a.riskLevel);
        const marks = risks.map((each): MapMark => ({
          id: each.municipalityCode,
          longitude: each.longitude,
          latitude: each.latitude,
          name: names.get(each.municipalityCode)?.name ?? each.municipalityCode,
          value: fireName(each.riskLevel, each.riskLabel),
          big: fireName(each.riskLevel, each.riskLabel),
          colour: FIRE_COLOURS[each.riskLevel] ?? 0x999999,
          stands: true,
          line: say("Perigo de incêndio rural previsto no concelho.", "Rural fire danger forecast for the municipality."),
        }));
        return {
          empty: say("O IPMA não tem previsão do perigo de incêndio.", "IPMA has no forecast of fire danger."),
          legend: <Keys of={[...labels].toSorted(([a], [b]) => a - b).map(([level, label]) => [FIRE_COLOURS[level] ?? 0x999999, label] as const)} />,
          paint: painter(
            FIRE_SCALE,
            risks.map(({ longitude, latitude, riskLevel }) => ({ longitude, latitude, value: riskLevel })),
          ),
          marks,
          at: (place) => marks.find((mark) => mark.id === place.code),
        };
      },
    };
  },
};

const HOUR_MS = 3_600_000;

const fires: Layer = {
  slug: "fogos",
  name: say("Fogos", "Fires"),
  Icon: FlameKindlingIcon,
  events: true,
  async load() {
    const sightings = await readFireSightings();
    const now = Date.now();
    // Hour by hour back through the day: a fire is shown once, at the last hour it was seen.
    const seen: { fire: ReturnType<typeof burningAt>[number]; hours: number }[] = [];
    for (let hours = 0; hours < 24; hours++) {
      for (const fire of burningAt(sightings, now - hours * HOUR_MS)) if (!seen.some((each) => distanceKm(each.fire, fire) < 6)) seen.push({ fire, hours });
    }
    const marks = seen.map(({ fire, hours }): MapMark => {
      const town = PLACES.toSorted((a, b) => distanceKm(fire, a) - distanceKm(fire, b))[0];
      const sure = fire.sure ? say("Provável", "Likely") : say("Possível", "Possible");
      return {
        id: `${fire.latitude}:${fire.longitude}`,
        longitude: fire.longitude,
        latitude: fire.latitude,
        name: `${say("Perto de", "Near")} ${town?.name ?? "Portugal"}`,
        value: sure,
        big: sure,
        line: `${say("Visto pela última vez", "Last seen")} ${format.when(fire.seenAt, fire.longitude)}.`,
        node: (
          <span
            className="block size-4 rounded-full border-2 border-white bg-[#ff6a1f]"
            style={{ opacity: 1 - hours * 0.025, boxShadow: hours < 1 ? "0 0 18px 7px rgb(255 106 31 / 0.75)" : "0 0 8px 1px rgb(255 106 31 / 0.5)" }}
          />
        ),
      };
    });
    return {
      dates: [],
      draw: () => ({
        empty: say("O satélite não viu nenhum fogo em Portugal nas últimas 24 horas.", "The satellite has seen no fire in Portugal in the last 24 hours."),
        legend: say(
          "Sinais de calor vistos pelo Meteosat em quadrados de 2,5 km, não incêndios confirmados. Em caso de emergência, ligue 112.",
          "Signals of heat seen by Meteosat in squares of 2.5 km, not confirmed fires. In an emergency, call 112.",
        ),
        marks,
        at: (place) => counted(place, marks, say("foco de calor em 24 horas", "hot spot in 24 hours"), say("focos de calor em 24 horas", "hot spots in 24 hours")),
      }),
    };
  },
};

const quakes: Layer = {
  slug: "sismos",
  name: say("Sismos", "Earthquakes"),
  Icon: ActivityIcon,
  events: true,
  async load() {
    const all = await readEarthquakes();
    const marks = all
      .filter((quake) => known(quake.magnitude))
      .toSorted((a, b) => (b.magnitude ?? 0) - (a.magnitude ?? 0))
      .map((quake): MapMark => {
        const size = 8 + (quake.magnitude ?? 0) * 6;
        return {
          id: quake.id,
          longitude: quake.longitude,
          latitude: quake.latitude,
          name: placeOf(quake),
          value: `Magnitude ${format.number(quake.magnitude ?? 0)}`,
          big: format.number(quake.magnitude ?? 0),
          unit: say("de magnitude", "magnitude"),
          line: `${format.when(quake.time)}${known(quake.depth) ? say(`, a ${format.number(quake.depth)} km de profundidade`, `, ${format.number(quake.depth)} km deep`) : ""}.${
            felt(quake) ? say(" Sentido pela população.", " Felt by people.") : ""
          }`,
          node: <span className="block rounded-full border-2 border-[#ff8468] bg-[#ff6a4d]/25 shadow-[0_0_10px_rgb(255_106_77/0.45)]" style={{ width: size, height: size }} />,
        };
      });
    return {
      dates: [],
      draw: () => ({
        empty: say("O IPMA não registou sismos nos últimos trinta dias.", "IPMA has recorded no earthquakes in the last thirty days."),
        legend: say("O círculo cresce com a magnitude. Toque num para saber mais.", "The circle grows with the magnitude. Tap one to know more."),
        marks,
        at: (place) => counted(place, marks, say("sismo em 30 dias", "earthquake in 30 days"), say("sismos em 30 dias", "earthquakes in 30 days")),
      }),
    };
  },
};

const lightning: Layer = {
  slug: "trovoada",
  name: say("Trovoada", "Lightning"),
  Icon: ZapIcon,
  events: true,
  async load() {
    const now = Date.now();
    const recent = (await readDischarges()).filter((each) => now - Date.parse(each.occurredAt) < DAY_MS);
    const marks = recent
      .toSorted((a, b) => b.occurredAt.localeCompare(a.occurredAt))
      .map((each, index): MapMark => {
        const town = PLACES.toSorted((a, b) => distanceKm(each, a) - distanceKm(each, b))[0];
        return {
          id: `${each.occurredAt}:${index}`,
          longitude: each.longitude,
          latitude: each.latitude,
          name: `${say("Perto de", "Near")} ${town?.name ?? each.region}`,
          value: format.when(each.occurredAt),
          big: format.hour(each.occurredAt),
          line: each.type === "in-cloud" ? say("Descarga dentro da nuvem.", "Within the cloud.") : say("Descarga entre a nuvem e o solo.", "Between the cloud and the ground."),
          node: (
            <span
              className="block size-2.5 rotate-45 border border-white bg-[#ffd75e] shadow-[0_0_12px_3px_rgb(255_215_94/0.6)]"
              style={{ opacity: 1 - ((now - Date.parse(each.occurredAt)) / DAY_MS) * 0.7 }}
            />
          ),
        };
      });
    return {
      dates: [],
      draw: () => ({
        empty: say("Nenhuma descarga elétrica localizada nas últimas 24 horas.", "No lightning located in the last 24 hours."),
        legend: say("As descargas mais recentes são as que mais brilham.", "The most recent strikes shine the brightest."),
        marks,
        at: (place) => counted(place, marks, say("descarga em 24 horas", "strike in 24 hours"), say("descargas em 24 horas", "strikes in 24 hours")),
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

export const LAYERS: readonly Layer[] = [...MEASURES.map((measure) => observed(measure, ICONS.get(measure.key) ?? GaugeIcon)), warnings, sea, uv, fires, fire, quakes, lightning];
