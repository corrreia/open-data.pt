import type { CityForecast } from "../api.ts";
import { format } from "../format.ts";
import { say } from "../language.ts";
import { nameOf, WeatherIcon } from "../WeatherIcon.tsx";
import { DayStrip } from "./DayStrip.tsx";

/** The forecast for today and the days after it. */
export function Days(props: { days: readonly CityForecast[]; today: string; chosen: string | undefined; onChoose: (date: string | undefined) => void }) {
  if (props.days.length === 0) return null;
  return (
    <div data-over-map className="pane pointer-events-auto w-full rounded-[1.75rem] p-1.5">
      <DayStrip
        label={say("Previsão", "Forecast")}
        today={props.today}
        chosen={props.chosen}
        onChoose={props.onChoose}
        days={props.days.slice(0, 3).map((day) => ({
          date: day.forecastDate,
          icon: <WeatherIcon id={day.weatherTypeId} className="size-8 sm:size-10" />,
          value: format.degrees(day.maximumTemperature),
          minor: format.degrees(day.minimumTemperature),
          said: `${nameOf(day)}. ${say("Máxima de", "High of")} ${format.degrees(day.maximumTemperature)}, ${say("mínima de", "low of")} ${format.degrees(day.minimumTemperature)}.`,
        }))}
      />
    </div>
  );
}
