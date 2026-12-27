import type { ReactNode } from "react";
import { format } from "../format.ts";
import { cn } from "../lib/cn.ts";

/** Today and the days after it side by side, each at a glance; pressing one shows the world as it is to be then. */
export function DayStrip(props: {
  label: string;
  days: readonly { date: string; icon: ReactNode; value: string; minor: string; said: string }[];
  today: string;
  chosen: string | undefined;
  onChoose: (date: string | undefined) => void;
}) {
  // More than three only fit without their drawings standing beside them.
  const many = props.days.length > 3;
  return (
    <div role="group" aria-label={props.label} className="grid w-full auto-cols-fr grid-flow-col gap-1">
      {props.days.map((day) => {
        const on = day.date === (props.chosen ?? props.today);
        return (
          <button
            key={day.date}
            type="button"
            aria-pressed={on}
            onClick={() => props.onChoose(day.date === props.today ? undefined : day.date)}
            className={cn(
              "grid min-w-0 cursor-pointer items-center gap-x-1.5 rounded-[1.4rem] px-2 py-2 text-left -outline-offset-2 transition-colors duration-300 sm:px-4",
              many ? "px-3" : "grid-cols-[auto_1fr]",
              on ? "bg-white/92 text-slate-900 [--cloud-back:#b9c7d6] [--cloud:#8fa3b8] [--drop:#2f86d6] [--sun:#f2a900]" : "hover:bg-white/12",
            )}
          >
            {many ? null : day.icon}
            <span className="grid min-w-0">
              <span className="truncate text-xs font-semibold tracking-tight opacity-80">{format.dayWord(day.date, props.today)}</span>
              <span className="flex items-center gap-1.5 truncate text-lg leading-tight font-bold tabular-nums">
                {many ? day.icon : null}
                <span className="truncate">{day.value}</span>
                <span className="text-sm font-semibold opacity-65">{day.minor}</span>
              </span>
            </span>
            <span className="sr-only">{day.said}</span>
          </button>
        );
      })}
    </div>
  );
}
