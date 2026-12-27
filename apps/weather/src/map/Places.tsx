import { useMemo } from "react";
import type { CityForecast } from "../api.ts";
import { dataOf, type Here, nearestReading } from "../here.ts";
import { cn } from "../lib/cn.ts";
import { format } from "../format.ts";
import { MEASURES } from "../measures.ts";
import { distanceKm, type Place, PLACES } from "../places.ts";
import { sunPosition } from "../sun.ts";
import { WeatherIcon } from "../WeatherIcon.tsx";
import type { MapMark } from "./layer.ts";
import { Marks } from "./Marks.tsx";

/**
 * Names on the land, each with its weather: the temperature measured nearest to it, or on a day to
 * come what is forecast, which IPMA does only for the larger towns. Pressing one goes there.
 */

/** A station farther than this does not speak for a town. */
const NEAR_KM = 25;
/** From farther than this only the largest towns are named. */
const TOWNS_KM = 320;
/** The country's largest towns. */
const FIRST = ["lisboa", "porto", "braga", "coimbra", "faro", "evora", "braganca", "funchal", "ponta-delgada", "guarda", "beja", "viseu", "leiria", "aveiro", "castelo-branco"];
const TEMPERATURE = MEASURES.find((measure) => measure.key === "temperature");

const rank = (place: Place): number => (FIRST.includes(place.slug) ? FIRST.indexOf(place.slug) : FIRST.length);

function label(place: Place, own: boolean, degrees: string, icon: string | undefined, night: boolean) {
  return (
    <span className={cn("flex flex-col items-center leading-none text-shadow-sky", own ? "gap-1" : "gap-0.5")}>
      <span className={cn("flex items-center gap-1 font-bold whitespace-nowrap", own ? "text-base" : "text-[0.8125rem]")}>
        {icon === undefined ? null : <WeatherIcon id={icon} night={night} className={own ? "size-6" : "size-5"} />}
        {place.name}
        <span className="font-semibold tabular-nums opacity-85">{degrees}</span>
      </span>
      <span aria-hidden="true" className={cn("rounded-full bg-white shadow-[0_0_0_2px_rgb(4_14_34/0.35)]", own ? "size-2.5 ring-4 ring-white/35" : "size-1")} />
    </span>
  );
}

export function Places(props: { here: Here; chosen: Place | undefined; day: string | undefined; pretending: boolean; onChoose: (place: Place) => void }) {
  const { here, chosen, day, pretending } = props;
  const forecasts = dataOf(here.forecastRead);
  const night = day === undefined && sunPosition(here.now, here.place.longitude, here.place.latitude).elevation < -1;
  const marks = useMemo((): MapMark[] => {
    const date = day ?? here.today;
    const cities = (forecasts ?? []).filter((each) => each.forecastDate === date);
    const cityOf = (place: Place): CityForecast | undefined => cities.find((city) => city.city === place.official && distanceKm(place, city) < NEAR_KM);
    return PLACES.toSorted((a, b) => Number(b === chosen) - Number(a === chosen) || rank(a) - rank(b)).map((place) => {
      const city = cityOf(place);
      const reading = TEMPERATURE === undefined || day !== undefined ? undefined : nearestReading(place, here.stations, TEMPERATURE);
      const degrees = day !== undefined ? city?.maximumTemperature : reading !== undefined && reading.km < NEAR_KM ? reading.value : undefined;
      const text = pretending || degrees === undefined || degrees === null ? "" : format.degrees(degrees);
      const mark: MapMark = {
        id: place.code,
        longitude: place.longitude,
        latitude: place.latitude,
        name: place.name,
        value: text,
        stands: true,
        node: label(place, place === chosen, text, pretending ? undefined : city?.weatherTypeId, night),
      };
      if (place !== chosen && rank(place) >= FIRST.length) mark.within = TOWNS_KM;
      return mark;
    });
  }, [forecasts, chosen, here.stations, here.today, day, night, pretending]);
  return (
    <Marks
      marks={marks}
      chosen={undefined}
      onChoose={(id) => {
        const place = PLACES.find((each) => each.code === id);
        if (place !== undefined) props.onChoose(place);
      }}
    />
  );
}
