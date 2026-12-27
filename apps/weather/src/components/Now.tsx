import { titleOf } from "../../worker/language.ts";
import { LANGUAGE, say } from "../language.ts";
import { ChevronRightIcon } from "lucide-react";
import type { CityForecast } from "../api.ts";
import type { Burning } from "../fires.ts";
import { format } from "../format.ts";
import type { Here } from "../here.ts";
import { Link } from "../lib/router.tsx";
import { css, FIRE_COLOURS, fireName, TEMPERATURE, WARNING_LEVELS } from "../scales.ts";
import { sunPosition } from "../sun.ts";
import { inForce, kindOf } from "../warnings.ts";
import { nameOf, WeatherIcon } from "../WeatherIcon.tsx";
import { Failed } from "./ui.tsx";
import { Look } from "./Look.tsx";
import { Range } from "./Range.tsx";

/** From this class up fire danger is said without being asked for. */
const DANGER = 2;

/** The weather in one look: the temperature, a drawing of the sky, and how high and low it goes. Whatever is urgent comes under it, and the rest is a press away. */

const PILL = "pane pointer-events-auto flex w-fit max-w-full items-center gap-2.5 rounded-full py-2 pr-3.5 pl-3 text-sm";

export function Now(props: {
  here: Here;
  /** The day to come that is being shown instead of now. */
  day: CityForecast | undefined;
  fire: { item: Burning; km: number } | undefined;
  onFire: (fire: Burning) => void;
}) {
  const { here, fire } = props;
  const danger = here.fire;
  const shown = props.day ?? here.days.find((each) => each.forecastDate === here.today);
  const reading = here.readings.get("temperature");
  const value = (props.day === undefined ? reading?.value : props.day.maximumTemperature) ?? null;
  const night = props.day === undefined && sunPosition(here.now, here.place.longitude, here.place.latitude).elevation < -1;
  const warning = here.warnings[0];
  const level = warning === undefined ? undefined : WARNING_LEVELS.get(warning.level);
  const titled = titleOf(LANGUAGE, here.place.name);
  return (
    <Look
      title={titled}
      value={format.degrees(value).replace("-", "−")}
      icon={shown === undefined ? null : <WeatherIcon id={shown.weatherTypeId} night={night} className="size-16 [filter:drop-shadow(0_2px_10px_rgb(4_14_34/0.35))] sm:size-20" />}
    >
      {shown === undefined ? null : (
        <div className="grid justify-items-start gap-0.5 pl-1.5">
          <Link
            href="/mapa/temperatura"
            title={say("Pintar o mapa com a temperatura", "Colour the map by temperature")}
            className="pointer-events-auto -mx-1.5 rounded-full px-1.5 py-1 hover:bg-white/12"
          >
            <Range scale={TEMPERATURE} low={shown.minimumTemperature} high={shown.maximumTemperature} value={props.day === undefined ? reading?.value : undefined} />
            <span className="sr-only">{say("Pintar o mapa com a temperatura", "Colour the map by temperature")}</span>
          </Link>
          <p className="text-base font-semibold">{nameOf(shown)}</p>
        </div>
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
        <button type="button" onClick={() => props.onFire(fire.item)} className={`${PILL} cursor-pointer`}>
          <span aria-hidden="true" className="size-3 shrink-0 rounded-full bg-[#ff7a2e]" />
          <b className="truncate font-bold">
            {fire.item.sure ? say("Provável incêndio", "Likely fire") : say("Possível incêndio", "Possible fire")} {format.away(fire.km)}
          </b>
          <ChevronRightIcon aria-hidden="true" className="size-4 shrink-0 opacity-70" />
        </button>
      )}
      {danger === undefined || danger.riskLevel < DANGER || props.day !== undefined ? null : (
        <Link href="/mapa/incendio" className={PILL}>
          <span aria-hidden="true" className="size-3 shrink-0 rounded-full" style={{ background: css(FIRE_COLOURS[danger.riskLevel] ?? 0x999999) }} />
          <b className="truncate font-bold">
            {say("Perigo de incêndio", "Fire danger")}: {fireName(danger.riskLevel, danger.riskLabel).toLowerCase()}
          </b>
          <ChevronRightIcon aria-hidden="true" className="size-4 shrink-0 opacity-70" />
        </Link>
      )}
    </Look>
  );
}
