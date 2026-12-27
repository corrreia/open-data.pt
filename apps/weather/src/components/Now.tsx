import { titleOf } from "../../worker/language.ts";
import { LANGUAGE, say } from "../language.ts";
import { ArrowDownIcon, ArrowUpIcon, ChevronRightIcon } from "lucide-react";
import type { CityForecast } from "../api.ts";
import type { Burning } from "../fires.ts";
import { format } from "../format.ts";
import type { Here } from "../here.ts";
import { Link } from "../lib/router.tsx";
import { css, WARNING_LEVELS } from "../scales.ts";
import { sunPosition } from "../sun.ts";
import { inForce, kindOf } from "../warnings.ts";
import { nameOf, WeatherIcon } from "../WeatherIcon.tsx";
import { Failed } from "./ui.tsx";
import type { Pretence } from "./Pretend.tsx";

/** The weather in one look: the temperature, a drawing of the sky, and how high and low it goes. Whatever is urgent comes under it, and the rest is a press away. */

const PILL = "pane pointer-events-auto flex w-fit max-w-full items-center gap-2.5 rounded-full py-2 pr-3.5 pl-3 text-sm";

export function Now(props: {
  here: Here;
  /** The day to come that is being shown instead of now. */
  day: CityForecast | undefined;
  pretence: Pretence | undefined;
  fire: { item: Burning; km: number } | undefined;
  onReal: () => void;
}) {
  const { here, pretence, fire } = props;
  const shown = props.day ?? here.days.find((each) => each.forecastDate === here.today);
  const reading = here.readings.get("temperature");
  const value = pretence?.weather.temperature ?? (props.day === undefined ? reading?.value : props.day.maximumTemperature) ?? null;
  const night = props.day === undefined && sunPosition(here.now, here.place.longitude, here.place.latitude).elevation < -1;
  const warning = here.warnings[0];
  const level = warning === undefined ? undefined : WARNING_LEVELS.get(warning.level);
  const titled = titleOf(LANGUAGE, here.place.name);
  return (
    <section data-over-map aria-label={titled} className="grid justify-items-start gap-2 text-shadow-sky">
      <h1 className="sr-only">{titled}</h1>
      <div className="flex items-center gap-2 pl-1">
        <p className="text-[6.5rem] leading-[0.84] font-[720] tracking-[-0.045em] tabular-nums [font-stretch:88%] sm:text-[8.5rem]">{format.degrees(value).replace("-", "−")}</p>
        {pretence !== undefined ? (
          <pretence.Icon aria-hidden="true" className="size-14 sm:size-18" />
        ) : shown === undefined ? null : (
          <WeatherIcon id={shown.weatherTypeId} night={night} className="size-16 [filter:drop-shadow(0_2px_10px_rgb(4_14_34/0.35))] sm:size-20" />
        )}
      </div>
      {pretence !== undefined ? (
        <div className="grid justify-items-start gap-2 pl-1.5">
          <p className="text-base font-semibold">
            {say("A fingir", "Pretending")}: {pretence.name.toLowerCase()}. {say("Não é o tempo real.", "Not the real weather.")}
          </p>
          <button
            type="button"
            onClick={props.onReal}
            className="pointer-events-auto h-11 cursor-pointer rounded-full bg-white px-4 text-sm font-semibold text-slate-900 text-shadow-none"
          >
            {say("Voltar ao tempo real", "Back to the real weather")}
          </button>
        </div>
      ) : (
        <>
          {shown === undefined ? null : (
            <p className="flex flex-wrap items-center gap-x-3 pl-1.5 text-lg font-bold tabular-nums">
              <span className="flex items-center gap-0.5">
                <ArrowUpIcon aria-label={say("Máxima", "High")} strokeWidth={3} className="size-4 text-[#ffb27a]" />
                {format.degrees(shown.maximumTemperature)}
              </span>
              <span className="flex items-center gap-0.5">
                <ArrowDownIcon aria-label={say("Mínima", "Low")} strokeWidth={3} className="size-4 text-[#9ad4ff]" />
                {format.degrees(shown.minimumTemperature)}
              </span>
              <span className="text-base font-semibold">{nameOf(shown)}</span>
            </p>
          )}
          {here.forecastRead.state === "failed" ? (
            <div className="pointer-events-auto">
              <Failed what={say("a previsão", "the forecast")} message={here.forecastRead.message} retry={here.forecastRead.retry} />
            </div>
          ) : null}
          {warning === undefined ? null : (
            <Link href="/mapa/avisos" className={PILL}>
              <span aria-hidden="true" className="size-3 shrink-0 rounded-full" style={level === undefined ? undefined : { background: css(level.colour) }} />
              <span className="truncate">
                <b className="font-bold">
                  {say(`Aviso ${level?.name.toLowerCase()}`, `${level?.name} warning`)}: {kindOf(warning).toLowerCase()}
                </b>
                {inForce(warning, here.now.getTime()) ? "" : `, ${format.when(warning.startTime, here.place.longitude)}`}
                {here.warnings.length > 1 ? ` ${say("e mais", "and")} ${here.warnings.length - 1}${say("", " more")}` : ""}
              </span>
              <ChevronRightIcon aria-hidden="true" className="size-4 shrink-0 opacity-70" />
            </Link>
          )}
          {fire === undefined ? null : (
            <Link href="/mapa/fogos" className={PILL}>
              <span aria-hidden="true" className="size-3 shrink-0 rounded-full bg-[#ff7a2e]" />
              <b className="truncate font-bold">
                {fire.item.sure ? say("Provável incêndio", "Likely fire") : say("Possível incêndio", "Possible fire")} {format.away(fire.km)}
              </b>
              <ChevronRightIcon aria-hidden="true" className="size-4 shrink-0 opacity-70" />
            </Link>
          )}
        </>
      )}
    </section>
  );
}
