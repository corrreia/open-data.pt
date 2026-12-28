const RADIANS = Math.PI / 180;

export interface SunTimes {
  rise: Date;
  set: Date;
}

/** When the sun rises and sets on a day at a place, to a minute or two. */
export function sunTimes(day: Date, latitude: number, longitude: number): SunTimes {
  const days = Math.floor(Date.UTC(day.getFullYear(), day.getMonth(), day.getDate(), 12) / 864e5) - 10957,
    noon = days - longitude / 360,
    anomaly = (357.5291 + 0.98560028 * noon) % 360,
    centre = 1.9148 * Math.sin(anomaly * RADIANS) + 0.02 * Math.sin(2 * anomaly * RADIANS) + 0.0003 * Math.sin(3 * anomaly * RADIANS),
    ecliptic = (anomaly + centre + 282.9372) % 360,
    transit = 2451545 + noon + 0.0053 * Math.sin(anomaly * RADIANS) - 0.0069 * Math.sin(2 * ecliptic * RADIANS),
    declination = Math.sin(ecliptic * RADIANS) * Math.sin(23.4397 * RADIANS),
    half = Math.acos((Math.sin(-0.833 * RADIANS) - Math.sin(latitude * RADIANS) * declination) / (Math.cos(latitude * RADIANS) * Math.cos(Math.asin(declination)))) / RADIANS,
    date = (julian: number): Date => new Date((julian - 2440587.5) * 864e5);
  return { rise: date(transit - half / 360), set: date(transit + half / 360) };
}
