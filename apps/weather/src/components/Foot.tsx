import { ChevronUpIcon } from "lucide-react";
import { type ReactNode, useRef } from "react";
import { say } from "../language.ts";

/** Drawn up this many pixels, it opens. */
const PULL = 28;

/** What stands at the foot of the screen, the days or what the colours mean, and the way to all the rest: pressed, or drawn up with a finger. */
export function Foot(props: { name: string; open: boolean; onOpen: () => void; children?: ReactNode }) {
  const from = useRef<number>(undefined);
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-20 mx-auto max-w-xl px-3">
      <div
        data-over-map
        className="pane pointer-events-auto grid touch-none rounded-[1.75rem] p-1.5"
        onPointerDown={(event) => {
          from.current = event.clientY;
        }}
        onPointerMove={(event) => {
          if (from.current === undefined || from.current - event.clientY < PULL) return;
          from.current = undefined;
          props.onOpen();
        }}
        onPointerUp={() => {
          from.current = undefined;
        }}
        onPointerCancel={() => {
          from.current = undefined;
        }}
      >
        <button
          type="button"
          aria-expanded={props.open}
          onClick={props.onOpen}
          className="flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-full px-4 text-sm font-semibold transition-colors hover:bg-white/12 pointer-coarse:h-10"
        >
          <span className="truncate">
            {say("Tudo sobre", "All about")} {props.name}
          </span>
          <ChevronUpIcon aria-hidden="true" className="size-4 shrink-0 opacity-80" />
        </button>
        {props.children}
      </div>
    </div>
  );
}
