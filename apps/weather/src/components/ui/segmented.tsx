import { ToggleGroup } from "radix-ui";
import type { ReactNode } from "react";
import { cn } from "../../lib/cn.ts";

interface Segment {
  value: string;
  label: ReactNode;
}

/** One choice among a few, always with one made: a radio group to whoever hears it. Runs sideways when it is wider than its place. */
export function Segmented(props: { label: string; segments: readonly Segment[]; value: string; onChange: (value: string) => void; className?: string }) {
  return (
    <ToggleGroup.Root
      type="single"
      aria-label={props.label}
      value={props.value}
      onValueChange={(value) => {
        if (value !== "") props.onChange(value);
      }}
      className={cn("pane scrollbar-none flex w-fit max-w-full gap-0.5 overflow-x-auto rounded-full p-1", props.className)}
    >
      {props.segments.map((segment) => (
        <ToggleGroup.Item
          key={segment.value}
          value={segment.value}
          className="flex h-8 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-full px-3 text-sm font-semibold whitespace-nowrap text-white -outline-offset-2 transition-colors hover:bg-white/10 data-[state=on]:bg-white data-[state=on]:text-slate-900 pointer-coarse:h-10 [&_svg]:size-4"
        >
          {segment.label}
        </ToggleGroup.Item>
      ))}
    </ToggleGroup.Root>
  );
}
