import { say } from "../language.ts";
import { createContext, type ReactNode, useContext, useEffect, useRef, useState } from "react";
import { readAreas } from "../areas.ts";
import { PLACES } from "../places.ts";
import { decodeTerrain, decodeWater, type TerrainManifest, type WaterManifest } from "../terrain/format.ts";
import { decodeTraffic, type TrafficManifest } from "../terrain/tiles.ts";
import { regionOf } from "../regions.ts";
import type { World } from "./world.ts";

/** The world behind the page. Everything in the page can speak to it, and does without it where a device cannot draw it. */

const Current = createContext<World | undefined>(undefined);
export const useWorld = (): World | undefined => useContext(Current);

const STILL = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

async function open(canvas: HTMLCanvasElement): Promise<World> {
  // The renderer and the relief come together, while the page is already being read.
  const drawing = Promise.all([import("./world.ts"), import("./photograph.ts")]);
  const [[{ World }, { Photograph }], about, bytes] = await Promise.all([drawing, fetch("/terrain.json"), fetch("/terrain.bin")]);
  if (!about.ok || !bytes.ok) throw new Error(`o terreno respondeu ${about.status} e ${bytes.status}`);
  // SAFETY: terrain.json is written by bake.ts from a TerrainManifest and ships beside this script.
  const manifest = (await about.json()) as TerrainManifest;
  const photograph = new Photograph(STILL);
  await photograph.open();
  return new World(canvas, {
    terrain: decodeTerrain(manifest, await bytes.arrayBuffer()),
    photograph,
    towns: PLACES.filter((place) => regionOf(place.longitude) !== "Continente"),
    still: STILL,
  });
}

async function addTraffic(world: World): Promise<void> {
  const [lines, roads] = await Promise.all([fetch("/ground/roads.json"), fetch("/ground/roads.bin")]);
  if (!lines.ok || !roads.ok) return;
  // SAFETY: roads.json is written by bake-ground.ts from a TrafficManifest and ships beside this script.
  const manifest = (await lines.json()) as TrafficManifest;
  world.addTraffic(decodeTraffic(manifest, await roads.arrayBuffer()));
}

async function addWater(world: World): Promise<void> {
  const [about, bytes] = await Promise.all([fetch("/water.json"), fetch("/water.bin")]);
  if (!about.ok || !bytes.ok || about.headers.get("content-type")?.includes("json") !== true) return;
  // SAFETY: water.json is written by bake.ts from a WaterManifest and ships beside this script.
  world.addWater(decodeWater((await about.json()) as WaterManifest, await bytes.arrayBuffer()));
}

/** What can come after the first frame, each whether or not the others do: the islands, the cars, and the map's rivers. */
async function finish(world: World): Promise<void> {
  await Promise.allSettled([readAreas().then((areas) => world.addIslands(areas)), addTraffic(world), addWater(world)]);
}

export function Stage(props: { children: ReactNode }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [world, setWorld] = useState<World>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (canvas.current === null) return;
    open(canvas.current).then(
      (opened) => {
        setWorld(opened);
        void finish(opened);
      },
      () => setFailed(true),
    );
  }, []);

  useEffect(() => {
    if (world === undefined) return;
    const mouse = (event: PointerEvent): void => {
      if (event.pointerType !== "mouse") return;
      world.touch(event.clientX, event.clientY, 26);
    };
    const finger = (event: TouchEvent): void => {
      const touch = event.touches[0];
      if (touch !== undefined) world.touch(touch.clientX, touch.clientY, 30);
    };
    const release = (): void => world.release();
    window.addEventListener("pointermove", mouse, { passive: true });
    window.addEventListener("touchmove", finger, { passive: true });
    window.addEventListener("touchend", release);
    document.documentElement.addEventListener("pointerleave", release);
    return () => {
      window.removeEventListener("pointermove", mouse);
      window.removeEventListener("touchmove", finger);
      window.removeEventListener("touchend", release);
      document.documentElement.removeEventListener("pointerleave", release);
    };
  }, [world]);

  return (
    <Current value={world}>
      <canvas
        ref={canvas}
        tabIndex={0}
        aria-label={say(
          "Mapa de Portugal em relevo. Arraste para mover, use a roda ou dois dedos para aproximar e rodar, e toque num sítio para ver o tempo lá; com o mapa selecionado, as setas e as teclas + e − fazem o mesmo.",
          "Relief map of Portugal. Drag to move it, use the wheel or two fingers to zoom and turn, and tap a place to see its weather; with the map selected, the arrow keys and + and − do the same.",
        )}
        className={`fixed inset-0 z-0 block h-lvh w-full -outline-offset-4 transition-opacity duration-1000 cursor-grab touch-none active:cursor-grabbing ${world === undefined || failed ? "opacity-0" : "opacity-100"}`}
      />
      {failed ? (
        <p role="status" className="fixed inset-x-6 top-1/3 z-10 mx-auto max-w-md text-center text-sm font-semibold text-balance text-shadow-sky">
          {say(
            "Este aparelho não conseguiu desenhar o mapa em relevo. O tempo e a previsão continuam aqui, e os outros concelhos na pesquisa.",
            "This device could not draw the relief map. The weather and the forecast are still here, and the other municipalities are in the search.",
          )}
        </p>
      ) : null}
      {props.children}
    </Current>
  );
}
