import { say } from "../language.ts";
import type { CityForecast } from "../api.ts";
import { format } from "../format.ts";
import { cn } from "../lib/cn.ts";
import { nameOf, WeatherIcon } from "../WeatherIcon.tsx";

/** Today and the days after it, each at a glance. Pressing one shows the world as it is forecast to be then. */
export function Days(props: { days: readonly CityForecast[]; today: string; chosen: string | undefined; onChoose: (date: string | undefined) => void }) {
  if (props.days.length === 0) return null;
  return (
    <div
      data-over-map
      role="group"
      aria-label={say("Previsão", "Forecast")}
      className="pane pointer-events-auto grid w-full auto-cols-fr grid-flow-col gap-1 rounded-[1.75rem] p-1.5"
    >
      {props.days.slice(0, 3).map((day) => {
        const on = day.forecastDate === (props.chosen ?? props.today);
        return (
          <button
            key={day.forecastDate}
            type="button"
            aria-pressed={on}
            onClick={() => props.onChoose(day.forecastDate === props.today ? undefined : day.forecastDate)}
            className={cn(
              "grid cursor-pointer grid-cols-[auto_1fr] items-center gap-x-1.5 rounded-[1.4rem] px-2 py-2 text-left -outline-offset-2 transition-colors duration-300 sm:px-4",
              on ? "bg-white/92 text-slate-900" : "hover:bg-white/12",
            )}
          >
            <WeatherIcon id={day.weatherTypeId} className={cn("size-8 sm:size-10", on && "[--cloud:#8fa3b8] [--cloud-back:#b9c7d6] [--drop:#2f86d6] [--sun:#f2a900]")} />
            <span className="grid min-w-0">
              <span className="truncate text-xs font-semibold tracking-tight opacity-80">{format.dayWord(day.forecastDate, props.today)}</span>
              <span className="text-lg leading-tight font-bold tabular-nums">
                {format.degrees(day.maximumTemperature)}
                <span className="ml-1.5 text-sm font-semibold opacity-65">{format.degrees(day.minimumTemperature)}</span>
              </span>
            </span>
            <span className="sr-only">{`${nameOf(day)}. ${say("Máxima de", "High of")} ${format.degrees(day.maximumTemperature)}, ${say("mínima de", "low of")} ${format.degrees(day.minimumTemperature)}.`}</span>
          </button>
        );
      })}
    </div>
  );
}
