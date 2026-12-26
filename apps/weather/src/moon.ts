import type { SunPosition } from "./sun.ts";

/**
 * Where the moon stands over a place at an instant. The largest terms of its motion only: right to
 * about a third of a degree, less than its own width.
 */

const RADIANS = Math.PI / 180;

export function moonPosition(at: Date, longitude: number, latitude: number): SunPosition {
  const days = at.getTime() / 86_400_000 - 10_957.5;
  const mean = 218.316 + 13.176_396 * days;
  const anomaly = (134.963 + 13.064_993 * days) * RADIANS;
  const node = (93.272 + 13.229_35 * days) * RADIANS;
  const elongation = (297.85 + 12.190_749 * days) * RADIANS;
  const sunAnomaly = (357.529 + 0.985_600_3 * days) * RADIANS;
  const along =
    (mean +
      6.289 * Math.sin(anomaly) +
      1.274 * Math.sin(2 * elongation - anomaly) +
      0.658 * Math.sin(2 * elongation) +
      0.214 * Math.sin(2 * anomaly) -
      0.186 * Math.sin(sunAnomaly)) *
    RADIANS;
  const above = (5.128 * Math.sin(node) + 0.281 * Math.sin(anomaly + node) + 0.278 * Math.sin(anomaly - node)) * RADIANS;
  const obliquity = 23.439 * RADIANS;
  const ascension = Math.atan2(Math.sin(along) * Math.cos(obliquity) - Math.tan(above) * Math.sin(obliquity), Math.cos(along));
  const declination = Math.asin(Math.sin(above) * Math.cos(obliquity) + Math.cos(above) * Math.sin(obliquity) * Math.sin(along));
  const sidereal = (280.460_618 + 360.985_647_4 * days + longitude) * RADIANS;
  const hour = sidereal - ascension;
  const phi = latitude * RADIANS;
  const elevation = Math.asin(Math.sin(phi) * Math.sin(declination) + Math.cos(phi) * Math.cos(declination) * Math.cos(hour));
  const azimuth = Math.atan2(-Math.sin(hour), Math.tan(declination) * Math.cos(phi) - Math.sin(phi) * Math.cos(hour));
  return { elevation: elevation / RADIANS, azimuth: (((azimuth / RADIANS) % 360) + 360) % 360 };
}
