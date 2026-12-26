import { type PointerEvent, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { format } from "../format.ts";
import type { Here } from "../here.ts";
import { cn } from "../lib/cn.ts";
import { sunPosition } from "../sun.ts";
import { WeatherIcon } from "../WeatherIcon.tsx";

/**
 * Four days drawn as the path of the sun over the place, pulled past a needle that stays put. What
 * is under the needle is what the world shows: behind it hours a station measured, ahead of it the
 * days IPMA forecasts.
 */

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
/** Pixels an hour takes. */
const HOUR = 13;
const TALL = 118;
const HORIZON = 74;
/** This close to now is now. */
const LIVE_MS = 20 * 60_000;

/** Midnight in Lisbon at the start of a date. */
function midnight(date: string): number {
  const guess = Date.parse(`${date}T00:00:00Z`);
  const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Lisbon", hour: "2-digit", hourCycle: "h23" }).format(guess));
  return guess - (hour > 12 ? hour - 24 : hour) * HOUR_MS;
}

export function Timeline(props: { here: Here; moment: Date | undefined; onMoment: (moment: Date | undefined) => void }) {
  const { here, onMoment } = props;
  const { place, days, today } = here;
  const strip = useRef<HTMLDivElement>(null);
  const live = props.moment === undefined;
  // The strip's ends hold still for the hour, so that it does not slide under the needle by itself.
  const hour = Math.floor(here.now.getTime() / HOUR_MS) * HOUR_MS;
  const start = hour - 24 * HOUR_MS;
  const last = days.at(-1)?.forecastDate;
  const end = last === undefined ? hour + DAY_MS : midnight(last) + DAY_MS - HOUR_MS;
  const width = ((end - start) / HOUR_MS) * HOUR;
  const x = (time: number): number => ((time - start) / HOUR_MS) * HOUR;

  const path = useMemo(() => {
    const y = (time: number): number => {
      const { elevation } = sunPosition(new Date(time), place.longitude, place.latitude);
      return HORIZON - (elevation > 0 ? elevation ** 0.8 * 2.05 : elevation * 0.3);
    };
    const steps = Array.from({ length: Math.floor((end - start) / (HOUR_MS / 2)) + 1 }, (_, index) => start + (index * HOUR_MS) / 2);
    return steps.map((time) => `${(((time - start) / HOUR_MS) * HOUR).toFixed(1)} ${y(time).toFixed(1)}`).join("L");
  }, [start, end, place]);

  const now = here.now.getTime();
  const settled = useRef(false);
  // While the needle is on now it stays on it, whatever arrives and however the strip grows.
  useLayoutEffect(() => {
    if (live && strip.current !== null) strip.current.scrollLeft = ((now - start) / HOUR_MS) * HOUR;
    settled.current = true;
  }, [live, now, start, width]);

  // A moment chosen elsewhere is brought under the needle; one that came from here is there already.
  const chosen = props.moment?.getTime();
  useLayoutEffect(() => {
    if (chosen === undefined || strip.current === null) return;
    const left = ((chosen - start) / HOUR_MS) * HOUR;
    if (Math.abs(strip.current.scrollLeft - left) > HOUR) strip.current.scrollLeft = left;
  }, [chosen, start]);

  const read = (): void => {
    if (strip.current === null || !settled.current) return;
    const time = start + (strip.current.scrollLeft / HOUR) * HOUR_MS;
    onMoment(Math.abs(time - Date.now()) < LIVE_MS ? undefined : new Date(time));
  };

  // A mouse pulls the strip as a finger does.
  const held = useRef<{ x: number; left: number }>(undefined);
  const down = (event: PointerEvent<HTMLDivElement>): void => {
    if (event.pointerType !== "mouse" || strip.current === null) return;
    held.current = { x: event.clientX, left: strip.current.scrollLeft };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const pull = (event: PointerEvent<HTMLDivElement>): void => {
    if (held.current !== undefined && strip.current !== null) strip.current.scrollLeft = held.current.left + held.current.x - event.clientX;
  };
  useEffect(() => {
    const element = strip.current;
    if (element === null) return;
    const wheel = (event: WheelEvent): void => {
      if (!event.shiftKey || event.deltaY === 0) return;
      event.preventDefault();
      element.scrollLeft += event.deltaY;
    };
    element.addEventListener("wheel", wheel, { passive: false });
    return () => element.removeEventListener("wheel", wheel);
  }, []);

  const shown = props.moment ?? here.now;
  const back = (): void => {
    onMoment(undefined);
    strip.current?.scrollTo({ left: x(now), behavior: "smooth" });
  };

  return (
    <div className="relative">
      <div className="pointer-events-none absolute inset-x-0 -top-9 z-10 flex justify-center">
        <button
          type="button"
          onClick={back}
          disabled={live}
          className={cn("pane pointer-events-auto flex h-8 items-center gap-2 rounded-full px-3.5 text-sm font-semibold tabular-nums", live ? "" : "cursor-pointer")}
        >
          {live ? "Agora" : format.moment(shown, place.longitude)}
          {live ? null : <span className="font-medium text-white/75">voltar a agora</span>}
        </button>
      </div>
      <div aria-hidden="true" className="pointer-events-none absolute top-0 bottom-2 left-1/2 z-10 w-0.5 -translate-x-1/2 rounded-full bg-white shadow-[0_0_10px_rgb(0_0_0/0.5)]" />
      <div
        ref={strip}
        role="slider"
        tabIndex={0}
        aria-label="Hora mostrada: as setas recuam às horas medidas e avançam para os dias previstos"
        aria-valuemin={0}
        aria-valuemax={Math.round((end - start) / HOUR_MS)}
        aria-valuenow={Math.round((shown.getTime() - start) / HOUR_MS)}
        aria-valuetext={live ? "agora" : format.moment(shown, place.longitude)}
        onScroll={read}
        onPointerDown={down}
        onPointerMove={pull}
        onPointerUp={() => (held.current = undefined)}
        onKeyDown={(event) => {
          const by = event.key === "ArrowLeft" ? -1 : event.key === "ArrowRight" ? 1 : event.key === "PageUp" ? 24 : event.key === "PageDown" ? -24 : 0;
          if (by === 0 || strip.current === null) return;
          event.preventDefault();
          strip.current.scrollLeft += by * HOUR;
        }}
        className="scrollbar-none cursor-grab touch-pan-x overflow-x-auto overscroll-x-contain rounded-xl mask-x-from-85% mask-x-to-100% -outline-offset-2 select-none active:cursor-grabbing"
      >
        <div className="flex" style={{ paddingInline: "50%", width: "max-content" }}>
          <svg width={width} height={TALL} aria-hidden="true" className="block shrink-0 overflow-visible [filter:drop-shadow(0_1px_3px_rgb(0_10_30/0.55))]">
            <defs>
              <clipPath id="up">
                <rect x="0" y="0" width={width} height={HORIZON} />
              </clipPath>
              <clipPath id="down">
                <rect x="0" y={HORIZON} width={width} height={TALL - HORIZON} />
              </clipPath>
              <linearGradient id="day" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#fff" stopOpacity="0.38" />
                <stop offset="1" stopColor="#fff" stopOpacity="0.03" />
              </linearGradient>
            </defs>
            <path d={`M0 ${HORIZON}L${path}L${width} ${HORIZON}z`} fill="url(#day)" clipPath="url(#up)" />
            <path d={`M${path}`} fill="none" stroke="#fff" strokeWidth="2.5" clipPath="url(#up)" />
            <path d={`M${path}`} fill="none" stroke="#fff" strokeOpacity="0.4" strokeWidth="1.5" strokeDasharray="2 5" clipPath="url(#down)" />
            <path d={`M0 ${HORIZON}H${width}`} stroke="#fff" strokeOpacity="0.55" />
            {Array.from({ length: Math.floor((end - start) / HOUR_MS) + 1 }, (_, index) => start + index * HOUR_MS).map((time) => {
              const clock = Number(format.hour(new Date(time).toISOString(), place.longitude).slice(0, 2));
              if (clock % 6 !== 0) return <path key={time} d={`M${x(time)} ${HORIZON}v3`} stroke="#fff" strokeOpacity="0.4" />;
              return (
                <g key={time}>
                  <path d={`M${x(time)} ${HORIZON - 4}v11`} stroke="#fff" />
                  <text x={x(time)} y={TALL - 24} textAnchor="middle" fill="#fff" className="text-xs font-medium tabular-nums">
                    {clock} h
                  </text>
                </g>
              );
            })}
            {here.past.temperature
              .filter((point) => new Date(point.eventTime).getUTCHours() % 3 === 0 && Date.parse(point.eventTime) > start && Date.parse(point.eventTime) < now - HOUR_MS)
              .map((point) => (
                <text key={point.eventTime} x={x(Date.parse(point.eventTime))} y={TALL - 6} textAnchor="middle" fill="#fff" className="text-sm font-bold tabular-nums">
                  {Math.round(point.value)}°
                </text>
              ))}
          </svg>
          {days.map((day) => {
            const middle = day.forecastDate === today ? Math.max(now + 4.5 * HOUR_MS, midnight(day.forecastDate) + 16 * HOUR_MS) : midnight(day.forecastDate) + 13 * HOUR_MS;
            // Late in the day there is no room left in it for its own forecast.
            if (day.forecastDate === today && middle > midnight(today) + 23 * HOUR_MS) return null;
            return (
              <div key={day.forecastDate} aria-hidden="true" className="relative w-0" style={{ left: x(middle) - width }}>
                <div className="absolute -bottom-0.5 flex -translate-x-1/2 items-center gap-1.5 whitespace-nowrap text-shadow-sky">
                  <WeatherIcon id={day.weatherTypeId} className="size-5" />
                  <span className="text-sm font-bold tabular-nums">
                    {format.degrees(day.maximumTemperature)} <span className="font-medium opacity-80">{format.degrees(day.minimumTemperature)}</span>
                  </span>
                </div>
                <div className="absolute top-0 -translate-x-1/2 text-xs font-semibold text-shadow-sky">{format.dayWord(day.forecastDate, today)}</div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
