import { say } from "./language.ts";
import type { ReactNode } from "react";

/**
 * The weather, drawn. IPMA numbers its kinds of weather (`weatherTypeId`); each number is put
 * together here from a few parts: a sun or a moon, clouds, drops, a bolt, flakes, mist.
 */

/** What the sky is doing, in the few ways it is drawn. */
export type Weather = "clear" | "partly" | "cloudy" | "showers" | "drizzle" | "rain" | "storm" | "snow" | "fog";

const TYPES = new Map<string, Weather>([
  ["1", "clear"],
  ["2", "partly"],
  ["3", "partly"],
  ["25", "partly"],
  ["4", "cloudy"],
  ["5", "cloudy"],
  ["24", "cloudy"],
  ["27", "cloudy"],
  ["6", "showers"],
  ["7", "showers"],
  ["8", "showers"],
  ["9", "rain"],
  ["10", "drizzle"],
  ["11", "rain"],
  ["12", "rain"],
  ["13", "drizzle"],
  ["14", "rain"],
  ["15", "drizzle"],
  ["16", "fog"],
  ["17", "fog"],
  ["26", "fog"],
  ["18", "snow"],
  ["21", "snow"],
  ["22", "snow"],
  ["19", "storm"],
  ["20", "storm"],
  ["23", "storm"],
]);

export const weatherOf = (id: string): Weather => TYPES.get(id) ?? "cloudy";

/** IPMA's own English names for its kinds of weather. */
const ENGLISH = new Map([
  ["1", "Clear sky"],
  ["2", "Partly cloudy"],
  ["3", "Sunny intervals"],
  ["4", "Cloudy"],
  ["5", "Cloudy, high cloud"],
  ["6", "Showers"],
  ["7", "Light showers"],
  ["8", "Heavy showers"],
  ["9", "Rain"],
  ["10", "Light rain"],
  ["11", "Heavy rain"],
  ["12", "Intermittent rain"],
  ["13", "Intermittent light rain"],
  ["14", "Intermittent heavy rain"],
  ["15", "Drizzle"],
  ["16", "Mist"],
  ["17", "Fog"],
  ["18", "Snow"],
  ["19", "Thunderstorms"],
  ["20", "Showers and thunderstorms"],
  ["21", "Hail"],
  ["22", "Frost"],
  ["23", "Rain and thunderstorms"],
  ["24", "Convective clouds"],
  ["25", "Partly cloudy"],
  ["26", "Fog"],
  ["27", "Cloudy"],
  ["28", "Snow showers"],
  ["29", "Rain and snow"],
  ["30", "Rain and snow"],
]);
export const nameOf = (day: { weatherTypeId: string; weatherType: string }): string => say(day.weatherType, ENGLISH.get(day.weatherTypeId) ?? day.weatherType);

const RAYS = "M16 3.2v2.6M16 26.2v2.6M3.2 16h2.6M26.2 16h2.6M7 7l1.8 1.8M23.2 23.2L25 25M7 25l1.8-1.8M23.2 8.8L25 7";
const SUN = (
  <g fill="var(--sun)" stroke="var(--sun)" strokeWidth="2.4">
    <circle cx="16" cy="16" r="6.4" stroke="none" />
    <path d={RAYS} />
  </g>
);
const MOON = <path fill="var(--moon)" d="M20.5 19.6A9.2 9.2 0 0 1 12.4 6.2a10.2 10.2 0 1 0 13.4 12.6 9 9 0 0 1-5.3.8z" />;
const behind = (light: ReactNode): ReactNode => <g transform="translate(-1.5 -2.5) scale(.72)">{light}</g>;
const cloud = (colour: string, transform?: string): ReactNode => (
  <path fill={colour} transform={transform} d="M10.4 24.5a5.4 5.4 0 0 1-.7-10.75 7.6 7.6 0 0 1 14.6 1.7 4.6 4.6 0 0 1-.5 9.05z" />
);
const CLOUD = cloud("var(--cloud)");
const HIGH = cloud("var(--cloud)", "translate(0 -3.5)");
const drops = (xs: readonly number[]): ReactNode => <path stroke="var(--drop)" strokeWidth="2.2" fill="none" d={xs.map((x) => `M${x} 24l-1.5 4.4`).join("")} />;
const BOLT = <path fill="var(--sun)" d="M17.8 19.5l-5 6.4h3.4l-1.6 5.1 5.8-7.1h-3.5l2.2-4.4z" />;
const FLAKES = (
  <g fill="var(--drop)">
    <circle cx="11.5" cy="25" r="1.5" />
    <circle cx="16.5" cy="28.5" r="1.5" />
    <circle cx="21.5" cy="25" r="1.5" />
  </g>
);
const MIST = <path stroke="var(--cloud)" strokeWidth="2.6" fill="none" d="M7 10.5h18M4 16h24M7 21.5h18" />;

function parts(weather: Weather, night: boolean): ReactNode {
  const light = night ? MOON : SUN;
  switch (weather) {
    case "clear":
      return light;
    case "partly":
      return [behind(light), CLOUD];
    case "cloudy":
      return [cloud("var(--cloud-back)", "translate(9 -1.5) scale(.75)"), CLOUD];
    case "showers":
      return [behind(light), HIGH, drops([13.5, 19.5])];
    case "drizzle":
      return [HIGH, drops([16.5])];
    case "rain":
      return [HIGH, drops([11.5, 16.5, 21.5])];
    case "storm":
      return [HIGH, BOLT];
    case "snow":
      return [HIGH, FLAKES];
    case "fog":
      return MIST;
  }
}

/** The drawing for one of IPMA's weather types. IPMA's own words always stand beside it, so it is left out of what is read aloud. */
export function WeatherIcon(props: { id: string; night?: boolean; className?: string }) {
  const drawn = parts(weatherOf(props.id), props.night === true);
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={`glyph shrink-0 ${props.className ?? "size-8"}`}>
      {/* The parts of a glyph are fixed and in a fixed order. */}
      {/* eslint-disable-next-line react/no-array-index-key */}
      {Array.isArray(drawn) ? drawn.map((part, index) => <g key={index}>{part}</g>) : drawn}
    </svg>
  );
}
