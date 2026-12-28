import type { Kind, Place } from "../places.ts";
import { C, mix, R, ROAD, smooth } from "./parts.ts";

/** What the ground must know of a stop to take its form. `Place` has it all but the last two. */
export interface Zone extends Partial<Omit<Place, "k">> {
  k: Kind | "home";
  /** Beaches: whether the bathing season is on. */
  season?: boolean;
  /** Sea: how high the waves are, in metres. */
  wave?: number;
}

/** The height and colour of the ground at an angle and a distance from the middle line, after the stop nearest to it. `n` is `wob` there. */
export function terrain(zones: readonly Zone[], t: number, z: number, n: number): [height: number, colour: number] {
  const step = (Math.PI * 2) / zones.length,
    i = Math.round(t / step),
    zone = zones[((i % zones.length) + zones.length) % zones.length];
  const x = (t - i * step) * R,
    half = (step * R) / 2,
    m = 1 - smooth(half * 0.62, half * 0.95, Math.abs(x)),
    k = zone.k;
  const flat = smooth(0.45, 1.1, Math.abs(z - ROAD));
  let h = n * 0.16 * flat,
    c = n > 0.18 ? C.grass2 : C.grass;
  const back = smooth(0.6, -1.2, z);
  if (k === "p" || k === "s") {
    const shore = (k === "s" ? -0.3 : -0.95) + Math.sin(x * 0.9) * 0.18,
      d = shore - z;
    const dune = smooth(1.15, 0.5, z);
    h = mix(h, mix(0.1, -0.85, smooth(-1.1, 2.2, d)), m * dune);
    if (m * dune > 0.35) c = d > -0.25 ? C.wet : C.sand;
    const edge = smooth(half * 0.6, half * 0.86, Math.abs(x)) * smooth(0.4, -1.2, z) * smooth(-5.2, -3.4, z);
    if (edge > 0.12) {
      h += edge * (zone.cliff ? 1.9 : 0.75) * (0.8 + n * 0.5);
      if (edge < 0.8 || zone.cliff) c = zone.cliff ? 0xd79a5c : C.gold;
    }
  } else if (k === "r") {
    const river = Math.abs(z + 1.7 + Math.sin(x * 0.55) * 0.5);
    h += back * 0.12;
    const w = m * smooth(1.35, 0.7, river);
    h = mix(h, -0.55, w);
    if (m > 0.3 && river < 1.75 && z > -1.9) c = river < 1.25 ? C.wet : C.sand;
    const hill = m * smooth(-3, -5.4, z);
    h += hill * (1.5 + Math.sin(x * 0.8) * 0.5);
    if (hill > 0.2) c = n > 0 ? C.oak : 0x6f9b4a;
  } else if (k === "w" || k === "b") {
    const g = (a: number, b: number, s: number): number => Math.exp(-((x - a) ** 2 + (z - b) ** 2 * 1.2) / s);
    h += m * back * (g(-1.5, -3.4, 3.6) * 2.1 + g(1.9, -4.1, 4.6) * 2.8 + g(3.4, -2.4, 2.4) * 0.6);
    if (h > 2.2) c = C.rock;
    else if (h > 0.9) c = n > 0.1 ? 0xb9b45c : 0x86a94f;
  } else if (k === "a") {
    const g = Math.exp(-(x ** 2 * 0.8 + (z + 2) ** 2) / 5);
    h += m * back * g * (zone.net === "h" ? 1.5 : 1);
    if (zone.net === "m") {
      const pk = m * smooth(-3.2, -5.6, z) * (2.6 + Math.sin(x * 1.5 + 1) * 1.1 + n * 0.8);
      h += pk;
      if (pk > 0.9) c = h > 2.5 ? C.snow : C.rock;
    }
    if (zone.net === "v" && m > 0.3 && z < 0.4) {
      h = Math.round((h + smooth(-1, -5.5, z) * 2.4) * 3.2) / 3.2;
      c = Math.round(h * 3.2) % 2 ? 0x9a7a45 : 0x7f9f45;
    }
    if (zone.net === "x" && m > 0.3 && z < -2.6) {
      h += smooth(-2.6, -5.5, z) * 1.8 * m;
      c = n > 0 ? 0x5f8f43 : 0x7aa04e;
    }
  } else if (k === "m" || k === "u" || k === "f") {
    h = mix(h, 0.06, m * back);
    if (k === "u") h += m * back * 0.12;
  } else if (k === "t") {
    h = mix(h, 0.05, m * back);
    h += m * smooth(-3.2, -5.4, z) * (1.6 + Math.sin(x) * 0.5);
  }
  // There is water only where the stop asks for it.
  if (!((k === "p" || k === "s" || k === "r") && z < 1.2)) h = Math.max(h, -0.07);
  if (Math.abs(z - ROAD) < 0.5) h = 0;
  return [h, c];
}
