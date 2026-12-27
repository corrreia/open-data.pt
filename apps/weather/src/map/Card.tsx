import { XIcon } from "lucide-react";
import { useEffect, useRef } from "react";
import { Button } from "../components/ui/button.tsx";
import { say } from "../language.ts";
import { useWorld } from "../world/Stage.tsx";
import type { MapMark } from "./layer.ts";

/** Kept this far from its mark and from the edges, in CSS pixels. */
const GAP = 16;
const EDGE = 12;

/** What there is to say of something on the map, said beside it, and going with it as the map moves. */
export function Card(props: { mark: MapMark; onClose: () => void }) {
  const { mark, onClose } = props;
  const world = useWorld();
  const card = useRef<HTMLElement>(null);

  useEffect(() => {
    if (world === undefined) return;
    const place = (): void => {
      const element = card.current;
      if (element === null) return;
      const at = world.toScreen(mark.longitude, mark.latitude);
      element.style.visibility = at === undefined ? "hidden" : "visible";
      if (at === undefined) return;
      const { offsetWidth: wide, offsetHeight: tall } = element;
      // Over the mark where there is room between it and what is written at the top, and under it where there is not.
      const ceiling = document.querySelector("section[data-over-map]")?.getBoundingClientRect().bottom ?? 0;
      const over = at[1] - GAP - tall;
      const top = over > ceiling ? over : at[1] + GAP;
      const left = Math.min(Math.max(at[0] - wide / 2, EDGE), window.innerWidth - wide - EDGE);
      element.style.translate = `${left.toFixed(1)}px ${Math.min(top, window.innerHeight - tall - EDGE).toFixed(1)}px`;
    };
    place();
    return world.onMove(place);
  }, [world, mark]);

  useEffect(() => {
    const escape = (event: KeyboardEvent): void => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [onClose]);

  return (
    <article ref={card} role="status" className="pane animate-in fixed top-0 left-0 z-20 w-72 max-w-[calc(100vw-1.5rem)] rounded-3xl bg-deep/70! p-4 pt-3 duration-200 fade-in-0">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className="text-2xl leading-tight font-bold [font-stretch:88%]">
            {mark.big}
            {mark.unit === undefined ? null : <span className="ml-1 text-base font-semibold">{mark.unit}</span>}
          </p>
          <h2 className="font-semibold">{mark.name}</h2>
        </div>
        <Button variant="ghost" size="icon" className="-mt-1 -mr-2" aria-label={say("Fechar", "Close")} onClick={onClose}>
          <XIcon className="size-5" />
        </Button>
      </div>
      <div className="mt-1.5 grid gap-1.5 text-sm text-white/85">
        <p>{mark.line}</p>
        {mark.more?.()}
      </div>
    </article>
  );
}
