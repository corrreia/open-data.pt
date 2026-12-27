/**
 * Where the sun stands over a place at an instant, to light the map as the country is lit. The
 * low-precision formulas of the Astronomical Almanac: good to a hundredth of a degree this century.
 */

export interface SunPosition {
  /** Degrees above the horizon; negative at night. */
  elevation: number;
  /** Degrees clockwise from north. */
  azimuth: number;
}

const RADIANS = Math.PI / 180;

export function sunPosition(at: Date, longitude: number, latitude: number): SunPosition {
  const days = at.getTime() / 86_400_000 - 10_957.5;
  const meanLongitude = (280.46 + 0.985_647_4 * days) % 360;
  const anomaly = ((357.528 + 0.985_600_3 * days) % 360) * RADIANS;
  const ecliptic = (meanLongitude + 1.915 * Math.sin(anomaly) + 0.02 * Math.sin(2 * anomaly)) * RADIANS;
  const obliquity = (23.439 - 0.000_000_4 * days) * RADIANS;
  const rightAscension = Math.atan2(Math.cos(obliquity) * Math.sin(ecliptic), Math.cos(ecliptic));
  const declination = Math.asin(Math.sin(obliquity) * Math.sin(ecliptic));
  const siderealHours = 18.697_374_558 + 24.065_709_824_419_08 * days;
  const hourAngle = ((siderealHours * 15 + longitude) % 360) * RADIANS - rightAscension;
  const phi = latitude * RADIANS;
  const elevation = Math.asin(Math.sin(phi) * Math.sin(declination) + Math.cos(phi) * Math.cos(declination) * Math.cos(hourAngle));
  const azimuth = Math.atan2(-Math.sin(hourAngle), Math.tan(declination) * Math.cos(phi) - Math.sin(phi) * Math.cos(hourAngle));
  return { elevation: elevation / RADIANS, azimuth: (azimuth / RADIANS + 360) % 360 };
}

/** The sun's upper edge meets the horizon, bent by the air, when its middle is this far under it. */
const HORIZON = -0.833;
const MINUTE_MS = 60_000;

export interface SunTimes {
  rise: Date;
  set: Date;
}

/** When the sun rises and sets over a place on the Lisbon day that holds an instant, to the minute. */
export function sunTimes(at: Date, longitude: number, latitude: number): SunTimes {
  // The sun is highest when it is noon by its own clock, within a quarter of an hour, and lowest half a day either side.
  const day = new Date(at).setUTCHours(12, 0, 0, 0);
  const noon = day - longitude * 4 * MINUTE_MS;
  /** The minute the sun crosses the horizon between an instant it is up and one it is down. */
  const crossing = (up: number, down: number): Date => {
    let [light, dark] = [up, down];
    while (Math.abs(dark - light) > MINUTE_MS / 4) {
      const middle = (light + dark) / 2;
      if (sunPosition(new Date(middle), longitude, latitude).elevation > HORIZON) light = middle;
      else dark = middle;
    }
    return new Date((light + dark) / 2);
  };
  return { rise: crossing(noon, noon - 12 * 60 * MINUTE_MS), set: crossing(noon, noon + 12 * 60 * MINUTE_MS) };
}
