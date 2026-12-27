import { say } from "../language.ts";
import { type KeyboardEvent, type PointerEvent, useEffect, useId, useRef, useState } from "react";
import type { SeriesPoint } from "../api.ts";
import { format } from "../format.ts";
import { ticksOf } from "../scales.ts";

/**
 * A chart of one or two series over the same times: lines for a state, bars for sums. A finger, a
 * pointer or the arrow keys read it time by time, and the same numbers stand in a table for
 * whoever cannot see it.
 */

export interface Series {
  name: string;
  /** A CSS colour. */
  colour: string;
  points: readonly SeriesPoint[];
}

const HEIGHT = 190;
const TOP = 14;
const BOTTOM = 26;
const LEFT = 36;
const RIGHT = 12;

function useWidth(): [ref: (element: HTMLDivElement | null) => void, width: number] {
  const [element, setElement] = useState<HTMLDivElement | null>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    if (element === null) return;
    const watch = new ResizeObserver(() => setWidth(element.clientWidth));
    watch.observe(element);
    return () => watch.disconnect();
  }, [element]);
  return [setElement, width];
}

export function Chart(props: { series: readonly Series[]; bars?: boolean; unit: string; name: string; time: (time: string) => string }) {
  const { series, unit } = props;
  const bars = props.bars === true;
  const [ref, width] = useWidth();
  const [at, setAt] = useState<number>();
  const plot = useRef<HTMLDivElement>(null);
  const caption = useId();
  // Every time any series has a value at, in order: what the reader steps through.
  const times = [...new Set(series.flatMap((each) => each.points.map((point) => point.eventTime)))].toSorted();
  const first = times[0];
  const last = times.at(-1);
  if (first === undefined || last === undefined) return null;

  const values = series.flatMap((each) => each.points.map((point) => point.value));
  const ticks = ticksOf(bars ? 0 : Math.min(...values), Math.max(...values));
  const low = ticks[0] ?? 0;
  const high = ticks.at(-1) ?? 1;
  const start = Date.parse(first);
  const span = Math.max(1, Date.parse(last) - start);
  const inner = Math.max(1, width - LEFT - RIGHT);
  // Bars are as wide as their share of the chart, so the first and last are set in by half of one.
  const slot = bars ? inner / times.length : 0;
  const x = (time: string): number => LEFT + slot / 2 + ((Date.parse(time) - start) / span) * (inner - slot);
  const y = (value: number): number => TOP + (1 - (value - low) / (high - low)) * (HEIGHT - TOP - BOTTOM);
  const valueAt = (each: Series, time: string): number | undefined => each.points.find((point) => point.eventTime === time)?.value;
  const chosen = at === undefined ? undefined : times[at];

  const point = (event: PointerEvent): void => {
    const box = plot.current?.getBoundingClientRect();
    if (box === undefined) return;
    const from = event.clientX - box.left;
    let best = 0;
    times.forEach((time, index) => {
      if (Math.abs(x(time) - from) < Math.abs(x(times[best] ?? first) - from)) best = index;
    });
    setAt(best);
  };
  const step = (event: KeyboardEvent): void => {
    const by = event.key === "ArrowLeft" ? -1 : event.key === "ArrowRight" ? 1 : 0;
    if (by === 0) return;
    event.preventDefault();
    setAt((now) => Math.max(0, Math.min(times.length - 1, (now ?? times.length) + by)));
  };

  const barWide = Math.min(24, Math.max(2, slot - 2));
  const bar = (value: number, middle: number): string => {
    const top = y(value);
    const base = y(0);
    const round = Math.min(4, barWide / 2, base - top);
    const left = middle - barWide / 2;
    return `M${left} ${base}V${top + round}q0 ${-round} ${round} ${-round}h${barWide - round * 2}q${round} 0 ${round} ${round}V${base}z`;
  };
  // As many times along the bottom as fit without touching.
  const labels = Math.max(2, Math.min(times.length, Math.floor(inner / 84)));
  const marked = [...new Set(Array.from({ length: labels }, (_, index) => times[Math.round((index * (times.length - 1)) / (labels - 1))] ?? first))];

  return (
    <figure className="grid min-w-0 gap-2" aria-labelledby={caption}>
      <figcaption id={caption} className="sr-only">
        {props.name}, {say("de", "from")} {props.time(first)} {say("a", "to")} {props.time(last)}
      </figcaption>
      {series.length < 2 ? null : (
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-white/80">
          {series.map((each) => (
            <li key={each.name} className="flex items-center gap-1.5">
              <span aria-hidden="true" className="h-0.5 w-4 rounded-full" style={{ background: each.colour }} />
              {each.name}
            </li>
          ))}
        </ul>
      )}
      <div ref={ref} className="min-w-0">
        <div
          ref={plot}
          role="slider"
          tabIndex={0}
          aria-label={`${props.name}: ${say("percorrer com as setas", "step through with the arrow keys")}`}
          aria-valuemin={0}
          aria-valuemax={times.length - 1}
          aria-valuenow={at ?? times.length - 1}
          aria-valuetext={`${props.time(chosen ?? last)}: ${series.map((each) => `${series.length > 1 ? `${each.name} ` : ""}${format.measure(valueAt(each, chosen ?? last), unit)}`).join(", ")}`}
          onPointerMove={point}
          onPointerDown={point}
          onPointerLeave={(event) => {
            // A finger lifted leaves what it was reading; a mouse gone takes it away.
            if (event.pointerType === "mouse") setAt(undefined);
          }}
          onKeyDown={step}
          onBlur={() => setAt(undefined)}
          className="relative cursor-crosshair touch-pan-y rounded-lg select-none"
          style={{ height: HEIGHT }}
        >
          {width === 0 ? null : (
            <svg width={width} height={HEIGHT} aria-hidden="true" className="block text-white/80">
              {ticks.map((tick) => (
                <g key={tick}>
                  <line x1={LEFT} x2={width - RIGHT} y1={y(tick)} y2={y(tick)} stroke="#fff" strokeOpacity="0.18" />
                  <text x={LEFT - 8} y={y(tick) + 4} textAnchor="end" className="fill-current text-xs tabular-nums">
                    {format.number(tick)}
                  </text>
                </g>
              ))}
              {marked.map((time, index) => (
                <text
                  key={time}
                  x={x(time)}
                  y={HEIGHT - 6}
                  textAnchor={index === 0 ? "start" : index === marked.length - 1 ? "end" : "middle"}
                  className="fill-current text-xs tabular-nums"
                >
                  {props.time(time)}
                </text>
              ))}
              {chosen === undefined || bars ? null : <line x1={x(chosen)} x2={x(chosen)} y1={TOP} y2={HEIGHT - BOTTOM} stroke="currentColor" opacity="0.5" />}
              {series.map((each) => {
                if (bars)
                  return each.points.map((one) =>
                    one.value <= 0 ? null : (
                      <path key={one.eventTime} d={bar(one.value, x(one.eventTime))} fill={each.colour} opacity={chosen === undefined || chosen === one.eventTime ? 1 : 0.45} />
                    ),
                  );
                const line = each.points.map((one) => `${x(one.eventTime).toFixed(1)} ${y(one.value).toFixed(1)}`).join("L");
                const from = each.points[0];
                const to = each.points.at(-1);
                return (
                  <g key={each.name}>
                    {series.length > 1 || from === undefined || to === undefined ? null : (
                      <path d={`M${x(from.eventTime)} ${HEIGHT - BOTTOM}L${line}L${x(to.eventTime)} ${HEIGHT - BOTTOM}z`} fill={each.colour} opacity="0.1" />
                    )}
                    <path d={`M${line}`} fill="none" stroke={each.colour} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
                    {[chosen ?? last].map((time) => {
                      const value = valueAt(each, time);
                      return value === undefined ? null : <circle key={time} cx={x(time)} cy={y(value)} r="4.5" fill={each.colour} stroke="#0b1622" strokeWidth="2" />;
                    })}
                  </g>
                );
              })}
            </svg>
          )}
          {chosen === undefined ? null : (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-0 z-10 grid gap-0.5 rounded-xl bg-deep/90 px-2.5 py-1.5 text-xs whitespace-nowrap shadow-md"
              style={x(chosen) > width / 2 ? { right: width - x(chosen) + 10 } : { left: x(chosen) + 10 }}
            >
              <span className="text-white/80">{props.time(chosen)}</span>
              {series.map((each) => (
                <span key={each.name} className="flex items-center gap-1.5 font-semibold tabular-nums">
                  <span className="size-2 rounded-full" style={{ background: each.colour }} />
                  {format.measure(valueAt(each, chosen), unit)}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
      <table className="sr-only">
        <caption>{props.name}</caption>
        <thead>
          <tr>
            <th scope="col">{say("Quando", "When")}</th>
            {series.map((each) => (
              <th key={each.name} scope="col">
                {each.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {times.map((time) => (
            <tr key={time}>
              <th scope="row">{props.time(time)}</th>
              {series.map((each) => (
                <td key={each.name}>{format.measure(valueAt(each, time), unit)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
