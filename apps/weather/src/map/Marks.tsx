import { useEffect, useRef, useState } from "react";
import { cn } from "../lib/cn.ts";
import { useWorld } from "../world/Stage.tsx";
import type { Pinned } from "./layer.ts";

/** How wide, in CSS pixels, a fingertip is taken to be. */
const FINGER = 36;
/** Seen from this far or farther the names are given more room, so that fewer of them stand on the land. */
const ROOMY_KM = 130;
const ROOM = 12;

/**
 * What a layer has pinned to the map. The marks are part of the page, kept over their places as the
 * world moves under them: sharp at any zoom, and pressable. A finger goes through them to the map, so
 * that a drag can begin on a name; the map says when it was a tap, and here it is found what was under it. Whatever a mark says is also in the
 * layer's list, so the keyboard's way to it is the list, and the marks stay out of the tab order.
 */
export function Marks(props: { marks: readonly Pinned[]; chosen: string | undefined; first?: string | undefined; onChoose: (id: string | undefined) => void }) {
  const { marks, chosen, first = chosen } = props;
  const world = useWorld();
  const overlay = useRef<HTMLDivElement>(null);
  const [lettered, setLettered] = useState(false);
  useEffect(() => void document.fonts.ready.then(() => setLettered(true)), []);

  // Marks are given most important first, and the one that is to come first before them all. One that would cover a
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
      .toSorted((a, b) => Number(b.mark.id === first) - Number(a.mark.id === first));
    // What is written over the map keeps its place clear.
    const over = [...document.querySelectorAll("[data-over-map]")];
    let written: DOMRect[] = [];
    const place = (): void => {
      const taken: [left: number, top: number, right: number, bottom: number][] = written.map((box) => [box.left, box.top, box.right, box.bottom]);
      const room = world.distance > ROOMY_KM ? ROOM : 0;
      for (const { mark, element, halfWide, halfTall } of order) {
        const at = mark.within !== undefined && mark.id !== first && world.distance > mark.within ? undefined : world.toScreen(mark.longitude, mark.latitude);
        if (at === undefined) {
          element.style.visibility = "hidden";
          continue;
        }
        const top = at[1] - (mark.stands === true ? halfTall * 2 - 2 : halfTall);
        const box: [number, number, number, number] = [at[0] - halfWide, top, at[0] + halfWide, top + halfTall * 2];
        const crowded = halfWide > 9 && taken.some((other) => box[0] - room < other[2] && box[2] + room > other[0] && box[1] - room < other[3] && box[3] + room > other[1]);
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
  }, [world, marks, first, lettered]);

  const onChoose = useRef(props.onChoose);
  onChoose.current = props.onChoose;
  useEffect(() => {
    if (world === undefined) return;
    world.onMark = (x, y) => {
      let found: { id: string; away: number } | undefined;
      marks.forEach((mark, index) => {
        const element = overlay.current?.children[index];
        if (!(element instanceof HTMLElement) || element.style.visibility === "hidden") return;
        const box = element.getBoundingClientRect();
        // A mark smaller than a fingertip still takes a fingertip.
        const [spareX, spareY] = [Math.max(0, FINGER - box.width) / 2, Math.max(0, FINGER - box.height) / 2];
        if (x < box.left - spareX || x > box.right + spareX || y < box.top - spareY || y > box.bottom + spareY) return;
        const away = Math.hypot(x - (box.left + box.right) / 2, y - (box.top + box.bottom) / 2);
        if (found === undefined || away < found.away) found = { id: mark.id, away };
      });
      if (found === undefined) return false;
      onChoose.current(found.id === chosen ? undefined : found.id);
      return true;
    };
    return () => {
      world.onMark = undefined;
    };
  }, [world, marks, chosen]);

  return (
    <div ref={overlay} className="pointer-events-none fixed inset-0 z-10 h-lvh animate-in overflow-hidden delay-1000 duration-500 fill-mode-both fade-in-0">
      {marks.map((mark) => (
        <button
          key={mark.id}
          type="button"
          tabIndex={-1}
          aria-label={`${mark.name}: ${mark.value}`}
          onClick={() => props.onChoose(mark.id === chosen ? undefined : mark.id)}
          className={cn("absolute top-0 left-0 whitespace-nowrap", mark.id === chosen && "z-10 rounded-lg outline-3 outline-offset-2 outline-primary")}
          style={{ visibility: "hidden" }}
        >
          {mark.node}
        </button>
      ))}
    </div>
  );
}
