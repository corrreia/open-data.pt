import { ArrowDownIcon, ArrowUpIcon } from "lucide-react";
import { format } from "../format.ts";
import { say } from "../language.ts";
import { colourOn, css, type Scale } from "../scales.ts";

/** A strip of colour with a dot where the value stands. Wherever it is, pressing it colours the land the same way. */
export function Strip(props: { colours: string; at: number | undefined; className?: string }) {
  return (
    <span aria-hidden="true" className={`relative block h-1.5 rounded-full ${props.className ?? ""}`} style={{ background: props.colours }}>
      {props.at === undefined ? null : (
        <span
          className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-slate-900/70 bg-white"
          style={{ left: `${Math.min(Math.max(props.at, 0), 1) * 100}%` }}
        />
      )}
    </span>
  );
}

/** The part of a scale between two values, in its own colours. */
const between = (scale: Scale, low: number, high: number): string =>
  `linear-gradient(90deg, ${Array.from({ length: 7 }, (_, index) => css(colourOn(scale, low + ((high - low) * index) / 6))).join(", ")})`;

/** How low and how high a day goes, with a symbol each, and where between them it is now. */
export function Range(props: { scale: Scale; low: number | null; high: number | null; value: number | undefined }) {
  const { low, high } = props;
  return (
    <span className="flex items-center gap-2 text-lg font-bold tabular-nums">
      <span className="flex items-center gap-0.5">
        <ArrowDownIcon aria-label={say("Mínima", "Low")} strokeWidth={3} className="size-4 text-[#9ad4ff]" />
        {format.degrees(low)}
      </span>
      {low === null || high === null ? null : (
        <Strip colours={between(props.scale, low, high)} at={props.value === undefined ? undefined : (props.value - low) / Math.max(high - low, 0.001)} className="w-20" />
      )}
      <span className="flex items-center gap-0.5">
        <ArrowUpIcon aria-label={say("Máxima", "High")} strokeWidth={3} className="size-4 text-[#ffb27a]" />
        {format.degrees(high)}
      </span>
    </span>
  );
}
