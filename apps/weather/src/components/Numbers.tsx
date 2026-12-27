import type { ReactNode } from "react";
import { type Here, NEAR_KM } from "../here.ts";
import { format } from "../format.ts";
import { say } from "../language.ts";
import { cn } from "../lib/cn.ts";
import { Link } from "../lib/router.tsx";
import { LAYERS } from "../map/layers.tsx";
import { alongStrip, FIRE_SCALE, fireName, type Scale, strip, UV_SCALE, WAVES } from "../scales.ts";
import { MEASURES } from "../measures.ts";
import { known } from "../regions.ts";
import { From } from "./ui.tsx";
import { Strip } from "./Range.tsx";

/** Everything measured or forecast for the place, a number each. Pressing one colours the country by it, and pressing it again puts the colour away. */

interface Figure {
  /** The layer that shows it across the country. */
  layer: string;
  value: string;
  unit?: string;
  icon?: ReactNode;
  scale: Scale;
  at: number;
}

function figuresOf(here: Here): Figure[] {
  const figures: Figure[] = [];
  for (const measure of MEASURES) {
    const reading = here.readings.get(measure.key);
    if (reading === undefined || reading.km > NEAR_KM) continue;
    const { value, station } = reading;
    figures.push({
      layer: measure.slug,
      value: measure.key === "temperature" ? format.degrees(value) : format.number(measure.key === "precipitation" ? value : Math.round(value)),
      unit: measure.key === "temperature" ? "" : measure.unit,
      icon: measure.key === "wind-speed" ? <From point={station.windDirection} className="size-5" /> : null,
      scale: measure.scale,
      at: value,
    });
  }
  const waves = here.coast?.item.waveHeightMax;
  if (known(waves))
    figures.push({
      layer: "mar",
      value: format.number(waves),
      unit: "m",
      icon: <From point={here.coast?.item.waveDirection ?? null} className="size-5" />,
      scale: WAVES,
      at: waves,
    });
  if (here.uv !== undefined) figures.push({ layer: "uv", value: format.number(Math.round(here.uv.uvIndex)), scale: UV_SCALE, at: here.uv.uvIndex });
  if (here.fire !== undefined) figures.push({ layer: "incendio", value: fireName(here.fire.riskLevel, here.fire.riskLabel), scale: FIRE_SCALE, at: here.fire.riskLevel });
  return figures;
}

export function Numbers(props: { here: Here; layer: string | undefined; onChoose: () => void }) {
  return (
    <ul className="grid grid-cols-3 gap-2" aria-label={say("Números do sítio. Escolher um pinta o mapa.", "The place in numbers. Choosing one colours the map.")}>
      {figuresOf(props.here).map((figure) => {
        const on = figure.layer === props.layer;
        const long = figure.value.length > 5;
        return (
          <li key={figure.layer}>
            <Link
              href={on ? "/" : `/mapa/${figure.layer}`}
              aria-current={on ? "true" : undefined}
              onClick={props.onChoose}
              className={cn("grid h-full content-between gap-2 rounded-2xl px-2.5 pt-2.5 pb-3 transition-colors", on ? "bg-white text-slate-900" : "bg-white/8 hover:bg-white/16")}
            >
              <span className="truncate text-xs font-semibold opacity-80">
                {figure.layer === "incendio" ? say("Perigo de fogo", "Fire danger") : LAYERS.find((each) => each.slug === figure.layer)?.name}
              </span>
              <span className="flex h-8 items-center gap-1 font-bold tabular-nums [font-stretch:88%]">
                <span className={cn("truncate leading-none", long ? "text-lg" : "text-3xl")}>{figure.value}</span>
                {figure.unit === undefined || figure.unit === "" ? null : <span className="self-end pb-0.5 text-xs font-semibold opacity-80">{figure.unit}</span>}
                {figure.icon}
              </span>
              <Strip colours={strip(figure.scale)} at={alongStrip(figure.scale, figure.at)} />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
