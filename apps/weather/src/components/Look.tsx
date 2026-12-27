import type { ReactNode } from "react";
import { cn } from "../lib/cn.ts";

/** What is read first, on the weather and on every layer alike: one value as large as the screen allows, what goes with it, and a line or two under it. */
export function Look(props: { title: string; value: string; unit?: string | undefined; icon?: ReactNode; children?: ReactNode }) {
  // A word is longer than a number, and has to fit beside the tools.
  const long = props.value.length > 4;
  return (
    <section data-over-map aria-label={props.title} className="grid justify-items-start gap-2 text-shadow-sky">
      <h1 className="sr-only">{props.title}</h1>
      <div className="flex items-center gap-2 pl-1">
        <p
          className={cn(
            "font-[720] tabular-nums [font-stretch:88%]",
            long ? "max-w-[9ch] py-2 text-5xl leading-[0.95] tracking-[-0.03em] sm:text-6xl" : "text-[6.5rem] leading-[0.84] tracking-[-0.045em] sm:text-[8.5rem]",
          )}
        >
          {props.value}
          {props.unit === undefined ? null : <span className="ml-2 text-2xl font-bold tracking-normal sm:text-3xl">{props.unit}</span>}
        </p>
        {props.icon}
      </div>
      {props.children}
    </section>
  );
}
