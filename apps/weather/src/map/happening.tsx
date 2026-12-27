import { WavesIcon } from "lucide-react";
import type { Discharge, Earthquake, FireSighting, SeaForecast } from "../api.ts";
import { From } from "../components/ui.tsx";
import { felt, placeOf } from "../details/Quakes.tsx";
import { coastOf } from "../details/Sea.tsx";
import { type Burning, seenInDay } from "../fires.ts";
import { COMPASS, format } from "../format.ts";
import { say } from "../language.ts";
import { distanceKm, nearest, PLACES } from "../places.ts";
import { known } from "../regions.ts";
import type { MapMark } from "./layer.ts";
import { SHORES } from "./shores.ts";

/**
 * What stands on the map without being asked for: the fires, the lightning and the earthquakes there
 * have just been, and the waves once a shore is near enough. Each says the rest of itself when it is tapped.
 */

const HOUR_MS = 3_600_000;
/** From farther than this the waves would only crowd the towns. */
const SHORE_KM = 230;
/** A forecast from nearer than this is for the same shore. */
const SAME_KM = 15;
/** How far back something has just happened. */
const LATELY = { strikes: 3 * HOUR_MS, quakes: 48 * HOUR_MS };
/** An earthquake weaker than this is only worth the map when people felt it. */
const NOTABLE = 2.5;

const near = (at: { longitude: number; latitude: number }): string | undefined => PLACES.toSorted((a, b) => distanceKm(at, a) - distanceKm(at, b))[0]?.name;

export function fireMark({ fire, hours }: { fire: Burning; hours: number }): MapMark {
  const sure = fire.sure ? say("Provável incêndio", "Likely fire") : say("Possível incêndio", "Possible fire");
  return {
    id: `fire:${fire.latitude}:${fire.longitude}`,
    longitude: fire.longitude,
    latitude: fire.latitude,
    name: `${say("Perto de", "Near")} ${near(fire) ?? "Portugal"}`,
    value: sure,
    big: sure,
    line: `${say("Visto pela última vez", "Last seen")} ${format.when(fire.seenAt, fire.longitude)}.`,
    more: () => (
      <p>
        {say(
          "É um sinal de calor visto por satélite num quadrado de 2,5 km, não um incêndio confirmado. Em caso de emergência, ligue 112.",
          "It is a signal of heat seen by satellite in a square of 2.5 km, not a confirmed fire. In an emergency, call 112.",
        )}
      </p>
    ),
    node: (
      <span
        className="block size-4 rounded-full border-2 border-white bg-[#ff6a1f]"
        style={{ opacity: 1 - hours * 0.025, boxShadow: hours < 1 ? "0 0 18px 7px rgb(255 106 31 / 0.75)" : "0 0 8px 1px rgb(255 106 31 / 0.5)" }}
      />
    ),
  };
}

export function strikeMark(strike: Discharge, now: number): MapMark {
  return {
    id: `strike:${strike.occurredAt}:${strike.latitude}:${strike.longitude}`,
    longitude: strike.longitude,
    latitude: strike.latitude,
    name: `${say("Perto de", "Near")} ${near(strike) ?? strike.region}`,
    value: format.when(strike.occurredAt),
    big: `${say("Raio às", "Lightning at")} ${format.hour(strike.occurredAt, strike.longitude)}`,
    line: strike.type === "in-cloud" ? say("Descarga dentro da nuvem.", "Within the cloud.") : say("Descarga entre a nuvem e o solo.", "Between the cloud and the ground."),
    node: (
      <span
        className="block size-2.5 rotate-45 border border-white bg-[#ffd75e] shadow-[0_0_12px_3px_rgb(255_215_94/0.6)]"
        style={{ opacity: Math.max(0.3, 1 - ((now - Date.parse(strike.occurredAt)) / (24 * HOUR_MS)) * 0.7) }}
      />
    ),
  };
}

export function quakeMark(quake: Earthquake): MapMark {
  const size = 8 + (quake.magnitude ?? 0) * 6;
  return {
    id: `quake:${quake.id}`,
    longitude: quake.longitude,
    latitude: quake.latitude,
    name: placeOf(quake),
    value: `Magnitude ${format.number(quake.magnitude ?? 0)}`,
    big: `${say("Sismo de", "Earthquake,")} ${format.number(quake.magnitude ?? 0)}`,
    line: `${format.when(quake.time, quake.longitude)}${known(quake.depth) ? say(`, a ${format.number(quake.depth)} km de profundidade`, `, ${format.number(quake.depth)} km deep`) : ""}.${
      felt(quake) ? say(" Sentido pela população.", " Felt by people.") : ""
    }`,
    node: <span className="block rounded-full border-2 border-[#ff8468] bg-[#ff6a4d]/25 shadow-[0_0_10px_rgb(255_106_77/0.45)]" style={{ width: size, height: size }} />,
  };
}

const heading = (sea: SeaForecast): string => (COMPASS.has(sea.waveDirection ?? "") ? `${say("Ondas de", "Waves from")} ${COMPASS.get(sea.waveDirection ?? "")?.name}, ` : "");

export function shoreMark(sea: SeaForecast): MapMark {
  return {
    id: `shore:${sea.locationId}`,
    longitude: sea.longitude,
    latitude: sea.latitude,
    name: coastOf(sea),
    value: format.range(sea.waveHeightMin, sea.waveHeightMax, "m"),
    big: known(sea.waveHeightMax) ? format.number(sea.waveHeightMax) : "–",
    unit: "m",
    icon: <From point={sea.waveDirection} />,
    stands: true,
    line: (
      <>
        {heading(sea)}
        {say("água a", "water at")} {format.range(sea.seaSurfaceTemperatureMin, sea.seaSurfaceTemperatureMax, "°C")}.
      </>
    ),
    more: () => (
      <p>
        {say("De", "From")} {format.range(sea.waveHeightMin, sea.waveHeightMax, "m")} {say("de altura, uma a cada", "high, one every")}{" "}
        {format.range(sea.wavePeriodMin, sea.wavePeriodMax, "s")}.
      </p>
    ),
  };
}

/** Everything of this there is to see at a moment, what is most urgent first. A day to come has only its waves. */
export function happening(facts: {
  sightings: readonly FireSighting[];
  strikes: readonly Discharge[];
  quakes: readonly Earthquake[];
  sea: readonly SeaForecast[];
  now: number;
  /** The day being shown, and whether it is this one. */
  date: string;
  today: boolean;
}): MapMark[] {
  const { now } = facts;
  const lately = (time: string, span: number): boolean => now - Date.parse(time) < span;
  const waves = facts.sea.filter((each) => each.forecastDate === facts.date && known(each.waveHeightMax));
  const shores = SHORES.flatMap((shore): MapMark[] => {
    const sea = nearest(shore, waves);
    if (sea === undefined) return [];
    const mark = shoreMark(sea.item);
    return [
      {
        ...mark,
        ...shore,
        id: `shore:${shore.name}`,
        name: `${say("Mar em", "Sea at")} ${shore.name}`,
        stands: false,
        within: SHORE_KM,
        more: () => (
          <>
            {mark.more?.()}
            <p>
              {say("Previsão do IPMA para a costa de", "IPMA's forecast for the coast at")} {mark.name}
              {sea.km < SAME_KM ? "" : `, ${format.away(sea.km)}`}.
            </p>
          </>
        ),
        node: (
          <span className="flex items-center gap-1 rounded-full bg-[#0d3a5c]/70 px-2 py-1 text-[0.8125rem] leading-none font-bold tabular-nums ring-1 ring-white/25 [&_svg]:size-4">
            <WavesIcon aria-hidden="true" className="text-[#9ad4ff]" />
            {mark.big} m
          </span>
        ),
      },
    ];
  });
  if (!facts.today) return shores;
  return [
    ...seenInDay(facts.sightings, now).map(fireMark),
    ...facts.quakes.filter((each) => lately(each.time, LATELY.quakes) && (felt(each) || (each.magnitude ?? 0) >= NOTABLE)).map(quakeMark),
    ...facts.strikes.filter((each) => lately(each.occurredAt, LATELY.strikes)).map((each) => strikeMark(each, now)),
    ...shores,
  ];
}
