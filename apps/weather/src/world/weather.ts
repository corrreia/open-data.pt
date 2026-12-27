import type { SunPosition } from "../sun.ts";
import { type Weather as Kind, weatherOf } from "../WeatherIcon.tsx";
import type { Weather } from "./world.ts";

/**
 * From IPMA's numbers to the sky that is drawn. The forecast says what kind of day it is; the
 * nearest station, where it has just measured something, has the last word on whether it is raining.
 */

type Sky = Pick<Weather, "cover" | "gloom" | "rain" | "snow" | "fog" | "storm">;

const SKIES = {
  clear: { cover: 0.12, gloom: 0, rain: 0, snow: 0, fog: 0, storm: 0 },
  partly: { cover: 0.42, gloom: 0, rain: 0, snow: 0, fog: 0, storm: 0 },
  cloudy: { cover: 0.84, gloom: 0.2, rain: 0, snow: 0, fog: 0, storm: 0 },
  showers: { cover: 0.64, gloom: 0.3, rain: 0.42, snow: 0, fog: 0, storm: 0 },
  drizzle: { cover: 0.88, gloom: 0.28, rain: 0.26, snow: 0, fog: 0.12, storm: 0 },
  rain: { cover: 0.96, gloom: 0.55, rain: 0.8, snow: 0, fog: 0.08, storm: 0 },
  storm: { cover: 0.94, gloom: 0.95, rain: 0.78, snow: 0, fog: 0, storm: 1 },
  snow: { cover: 0.9, gloom: 0.15, rain: 0, snow: 0.8, fog: 0.1, storm: 0 },
  fog: { cover: 0.6, gloom: 0.1, rain: 0, snow: 0, fog: 0.9, storm: 0 },
} satisfies Record<Kind, Sky>;

export const skyOf = (kind: Kind): Sky => SKIES[kind];

/** What a station measured over an hour, of what the sky can be told by. */
export interface Measured {
  /** Millimetres in the hour. */
  rain: number | undefined;
  /** Kilojoules a square metre in the hour. */
  radiation: number | undefined;
  temperature: number | undefined;
}

/** How hard an hour's rain looks: a millimetre is a shower, ten a downpour. */
const falling = (millimetres: number): number => Math.min(1, 0.28 + Math.log10(1 + millimetres * 3) * 0.5);
/** The sun has to be this high for its light to say anything of the cloud. */
const TELLING = 12;

/** The sky of an hour that was measured, or of one that is forecast, or of both where there are both. */
export function skyAt(typeId: string | undefined, measured: Measured | undefined, sun: SunPosition, lightning: boolean): Sky {
  const sky = { ...skyOf(typeId === undefined ? "partly" : weatherOf(typeId)) };
  if (measured !== undefined) {
    if (measured.radiation !== undefined && sun.elevation > TELLING) {
      // What reaches the ground under a clear sky, near enough, against what did.
      const open = 3600 * Math.sin((sun.elevation * Math.PI) / 180) ** 1.15 * 0.95;
      sky.cover = Math.min(0.97, Math.max(0.08, 1.05 - measured.radiation / open));
      sky.gloom = Math.max(0, sky.cover - 0.6);
      if (sky.cover < 0.5) sky.fog = 0;
    }
    if (measured.rain !== undefined) {
      const snowing = measured.temperature !== undefined && measured.temperature <= 0.5;
      const strength = measured.rain > 0 ? falling(measured.rain) : 0;
      sky.rain = snowing ? 0 : strength;
      sky.snow = snowing ? strength : 0;
      if (strength > 0) {
        sky.cover = Math.max(sky.cover, 0.72);
        sky.gloom = Math.max(sky.gloom, 0.25 + strength * 0.4);
      } else sky.storm = 0;
    }
  }
  if (lightning) Object.assign(sky, { storm: 1, cover: Math.max(sky.cover, 0.9), gloom: 0.95 });
  return sky;
}
