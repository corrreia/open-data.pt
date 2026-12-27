import type { RefObject } from "react";
import { cn } from "../lib/cn.ts";
import { Link } from "../lib/router.tsx";

/** The way down: from orbit to under the ground, with a light that slides along as the page does. */

export const LEVELS = [
  { path: "/", name: "Céu" },
  { path: "/terra", name: "Terra" },
  { path: "/mar", name: "Mar" },
  { path: "/subsolo", name: "Subsolo" },
] as const;

export function Depth(props: { mapped: boolean; level: number; light: RefObject<HTMLSpanElement | null>; onLevel: (level: number) => void }) {
  const item = "relative grid h-12 place-items-center rounded-full text-sm font-semibold -outline-offset-3 transition-colors";
  return (
    <nav aria-label="Alturas" className="fixed inset-x-0 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-30 flex justify-center px-3">
      <div className="pane relative grid w-full max-w-md grid-cols-5 rounded-full p-1">
        <span
          ref={props.light}
          aria-hidden="true"
          className="absolute inset-y-1 left-1 w-[calc((100%-0.5rem)/5)] rounded-full bg-white shadow-[0_0_24px_rgb(255_255_255/0.45)] transition-transform duration-500 ease-out will-change-transform data-live:transition-none"
        />
        <Link href="/mapa" aria-current={props.mapped ? "page" : undefined} className={cn(item, props.mapped ? "text-slate-900" : "text-white")}>
          Mapa
        </Link>
        {LEVELS.map(({ path, name }, index) => {
          const on = !props.mapped && Math.round(props.level) === index;
          return (
            <a
              key={path}
              href={path}
              aria-current={on ? "location" : undefined}
              className={cn(item, on ? "text-slate-900" : "text-white")}
              onClick={(event) => {
                if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
                event.preventDefault();
                props.onLevel(index);
              }}
            >
              {name}
            </a>
          );
        })}
      </div>
    </nav>
  );
}
