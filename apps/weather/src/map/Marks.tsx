import { useEffect, useRef, useState } from "react";
import { cn } from "../lib/cn.ts";
import { useWorld } from "../world/Stage.tsx";
import type { MapMark } from "./layer.ts";

/**
 * What a layer has pinned to the map. The marks are part of the page, kept over their places as the
 * world moves under them: sharp at any zoom, and pressable. Whatever a mark says is also in the
 * layer's list, so the keyboard's way to it is the list, and the marks stay out of the tab order.
 */
export function Marks(props: { marks: readonly MapMark[]; chosen: string | undefined; onChoose: (id: string | undefined) => void }) {
  const { marks, chosen } = props;
  const world = useWorld();
  const overlay = useRef<HTMLDivElement>(null);
  const [lettered, setLettered] = useState(false);
  useEffect(() => void document.fonts.ready.then(() => setLettered(true)), []);

  // Marks are given most important first, and the chosen one before them all. One that would cover a
  // mark already placed waits until the map is zoomed in far enough for both to fit; dots are let touch.
  useEffect(() => {
    if (world === undefined) return;
    // Measured once: asking for sizes between moves would have the page laid out again for each mark.
    const elements = [...(overlay.current?.children ?? [])];
    const order = marks
      .flatMap((mark, index) => {
        const element = elements[index];
        return element instanceof HTMLElement ? [{ mark, element, halfWide: element.offsetWidth / 2, halfTall: element.offsetHeight / 2 }] : [];
      })
      .toSorted((a, b) => Number(b.mark.id === chosen) - Number(a.mark.id === chosen));
    // What is written over the map keeps its place clear.
    const over = [...document.querySelectorAll("[data-over-map]")];
    let written: DOMRect[] = [];
    const place = (): void => {
      const taken: [left: number, top: number, right: number, bottom: number][] = written.map((box) => [box.left, box.top, box.right, box.bottom]);
      for (const { mark, element, halfWide, halfTall } of order) {
        const at = mark.within !== undefined && mark.id !== chosen && world.distance > mark.within ? undefined : world.toScreen(mark.longitude, mark.latitude);
        if (at === undefined) {
          element.style.visibility = "hidden";
          continue;
        }
        const top = at[1] - (mark.stands === true ? halfTall * 2 - 2 : halfTall);
        const box: [number, number, number, number] = [at[0] - halfWide, top, at[0] + halfWide, top + halfTall * 2];
        const crowded = halfWide > 9 && taken.some((other) => box[0] < other[2] && box[2] > other[0] && box[1] < other[3] && box[3] > other[1]);
        element.style.visibility = crowded ? "hidden" : "visible";
        if (crowded) continue;
        taken.push(box);
        element.style.translate = `${box[0].toFixed(1)}px ${box[1].toFixed(1)}px`;
      }
    };
    const measure = (): void => {
      written = over.map((element) => element.getBoundingClientRect());
      place();
    };
    measure();
    // What is written changes size and place with the screen, and as its own words come in.
    const watch = new ResizeObserver(measure);
    for (const element of [document.documentElement, ...over]) watch.observe(element);
    const still = world.onMove(place);
    return () => {
      watch.disconnect();
      still();
    };
  }, [world, marks, chosen, lettered]);

  return (
    <div ref={overlay} className="pointer-events-none fixed inset-0 z-10 h-lvh animate-in overflow-hidden delay-1000 duration-500 fill-mode-both fade-in-0">
      {marks.map((mark) => (
        <button
          key={mark.id}
          type="button"
          tabIndex={-1}
          aria-label={`${mark.name}: ${mark.value}`}
          onClick={() => props.onChoose(mark.id === chosen ? undefined : mark.id)}
          // A mark smaller than a fingertip still takes a fingertip: its hit area reaches past what is drawn.
          className={cn(
            "pointer-events-auto absolute top-0 left-0 cursor-pointer whitespace-nowrap before:absolute before:top-1/2 before:left-1/2 before:size-full before:min-h-8 before:min-w-8 before:-translate-1/2",
            mark.id === chosen && "z-10 rounded-lg outline-3 outline-offset-2 outline-primary",
          )}
          style={{ visibility: "hidden" }}
        >
          {mark.node}
        </button>
      ))}
    </div>
  );
}
