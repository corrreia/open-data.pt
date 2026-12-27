import type { ReactNode } from "react";
import { cn } from "../lib/cn.ts";
import { css } from "../scales.ts";

/** A name standing on the land with its value beside it and a dot at its foot. The towns and every layer are labelled with it. */
export function Label(props: {
  name: string;
  value: string;
  icon?: ReactNode;
  /** The colour of the dot, where it says something. */
  colour?: number | undefined;
  /** Whether it is the place being looked at. */
  own: boolean;
}) {
  const { own, colour } = props;
  return (
    <span className={cn("flex flex-col items-center leading-none text-shadow-sky", own ? "gap-1" : "gap-0.5")}>
      <span className={cn("flex items-center gap-1 font-bold whitespace-nowrap", own ? "text-base [&_svg]:size-6" : "text-[0.8125rem] [&_svg]:size-5")}>
        {props.icon}
        {props.name}
        <span className="font-semibold tabular-nums opacity-85">{props.value}</span>
      </span>
      <span
        aria-hidden="true"
        className={cn(
          "rounded-full bg-white",
          own ? "size-2.5 ring-4 ring-white/35" : colour === undefined ? "size-1" : "size-2.5",
          colour === undefined ? "shadow-[0_0_0_2px_rgb(4_14_34/0.35)]" : "border border-white",
        )}
        style={colour === undefined ? undefined : { background: css(colour) }}
      />
    </span>
  );
}
