import { useMemo } from "react";
import type { CityForecast } from "../api.ts";
import { dataOf, type Here, nearestReading } from "../here.ts";
import { format } from "../format.ts";
import { MEASURES } from "../measures.ts";
import { distanceKm, type Place, PLACES } from "../places.ts";
import { sunPosition } from "../sun.ts";
import { WeatherIcon } from "../WeatherIcon.tsx";
import type { MapMark, Pinned } from "./layer.ts";
import { Label } from "./Label.tsx";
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

export function Places(props: {
  here: Here;
  chosen: Place | undefined;
  day: string | undefined;
  onChoose: (place: Place) => void;
  /** What is happening, over the towns and before them, and which of it has been opened. */
  events: readonly MapMark[];
  opened: string | undefined;
  onOpen: (id: string | undefined) => void;
}) {
  const { here, chosen, day, events } = props;
  const forecasts = dataOf(here.forecastRead);
  const night = day === undefined && sunPosition(here.now, here.place.longitude, here.place.latitude).elevation < -1;
  const towns = useMemo((): Pinned[] => {
    const date = day ?? here.today;
    const cities = (forecasts ?? []).filter((each) => each.forecastDate === date);
    const cityOf = (place: Place): CityForecast | undefined => cities.find((city) => city.city === place.official && distanceKm(place, city) < NEAR_KM);
    return PLACES.toSorted((a, b) => Number(b === chosen) - Number(a === chosen) || rank(a) - rank(b)).map((place) => {
      const city = cityOf(place);
      const reading = TEMPERATURE === undefined || day !== undefined ? undefined : nearestReading(place, here.stations, TEMPERATURE);
      const degrees = day !== undefined ? city?.maximumTemperature : reading !== undefined && reading.km < NEAR_KM ? reading.value : undefined;
      const text = degrees === undefined || degrees === null ? "" : format.degrees(degrees);
      const mark: Pinned = {
        id: place.code,
        longitude: place.longitude,
        latitude: place.latitude,
        name: place.name,
        value: text,
        stands: true,
        node: <Label name={place.name} value={text} own={place === chosen} icon={city === undefined ? null : <WeatherIcon id={city.weatherTypeId} night={night} className="" />} />,
      };
      if (place !== chosen && rank(place) >= FIRST.length) mark.within = TOWNS_KM;
      return mark;
    });
  }, [forecasts, chosen, here.stations, here.today, day, night]);
  const marks = useMemo((): Pinned[] => [...events.map((event) => ({ ...event, node: event.node ?? null })), ...towns], [events, towns]);
  return (
    <Marks
      marks={marks}
      chosen={props.opened}
      first={chosen?.code}
      onChoose={(id) => {
        if (id === undefined || events.some((event) => event.id === id)) return props.onOpen(id);
        const place = PLACES.find((each) => each.code === id);
        if (place !== undefined) props.onChoose(place);
      }}
    />
  );
}
