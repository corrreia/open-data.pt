import { type Area, partOf, readAreas } from "../areas.ts";
import { cn } from "../lib/cn.ts";
import { useRead } from "../lib/data.ts";
import { css } from "../scales.ts";
import { AREAS } from "../warnings.ts";
import { Loaded } from "./ui.tsx";

/** The country's warning areas, flat, each in the colour it is given. The islands stand in frames of their own, not to the mainland's scale. */

const PARTS = [
  { name: "Continente", className: "row-span-2 h-80 sm:h-96" },
  { name: "Açores", className: "h-36 sm:h-44" },
  { name: "Madeira", className: "h-36 sm:h-44" },
];

function Part(props: {
  areas: readonly Area[];
  name: string;
  className: string;
  colours: ReadonlyMap<string, number>;
  chosen: string | undefined;
  onChoose: (code: string) => void;
}) {
  const mine = props.areas.filter((area) => partOf(area.code) === props.name);
  const points = mine.flatMap((area) => area.rings.flat());
  const xs = points.map((point) => point[0]);
  const ys = points.map((point) => -point[1]);
  const [left, top] = [Math.min(...xs), Math.min(...ys)];
  const [wide, tall] = [Math.max(...xs) - left, Math.max(...ys) - top];
  const margin = Math.max(wide, tall) * 0.02;
  return (
    <figure className={cn("flex min-w-0 flex-col gap-1", props.className)}>
      <svg viewBox={`${left - margin} ${top - margin} ${wide + margin * 2} ${tall + margin * 2}`} aria-hidden="true" className="min-h-0 w-full flex-1">
        {mine.map((area) => {
          const colour = props.colours.get(area.code);
          const ink = colour === undefined ? "color-mix(in oklab, var(--muted-foreground) 45%, var(--card))" : css(colour);
          return (
            <path
              key={area.code}
              d={area.rings.map((ring) => `M${ring.map((point) => `${point[0].toFixed(1)} ${(-point[1]).toFixed(1)}`).join("L")}z`).join("")}
              vectorEffect="non-scaling-stroke"
              onClick={() => props.onChoose(area.code)}
              className={cn(
                "transition-opacity",
                props.name === "Açores" ? "" : "stroke-card",
                colour === undefined ? "fill-muted-foreground/30" : "cursor-pointer",
                props.chosen !== undefined && props.chosen !== area.code && "opacity-40",
              )}
              // The Azores are specks at this size: each is drawn a little larger than it is.
              strokeWidth={props.name === "Açores" ? 3 : props.name === "Madeira" ? 0.5 : 1.5}
              style={props.name === "Açores" ? { fill: ink, stroke: ink } : colour === undefined ? undefined : { fill: css(colour) }}
            >
              <title>{AREAS.get(area.code)}</title>
            </path>
          );
        })}
      </svg>
      <figcaption className="text-center text-xs text-muted-foreground">{props.name}</figcaption>
    </figure>
  );
}

export function AreaMap(props: { colours: ReadonlyMap<string, number>; chosen: string | undefined; onChoose: (code: string) => void }) {
  const read = useRead("areas", readAreas);
  return (
    <Loaded read={read} what="o mapa" height="h-80 sm:h-96">
      {(areas) => (
        <div className="grid grid-cols-2 gap-x-4 gap-y-2">
          {PARTS.map((part) => (
            <Part key={part.name} areas={areas} {...part} colours={props.colours} chosen={props.chosen} onChoose={props.onChoose} />
          ))}
        </div>
      )}
    </Loaded>
  );
}
