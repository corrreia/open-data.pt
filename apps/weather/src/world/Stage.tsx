import { createContext, type ReactNode, useContext, useEffect, useRef, useState } from "react";
import { readAreas } from "../areas.ts";
import { PLACES } from "../places.ts";
import { decodeTerrain, decodeWater, type TerrainManifest, type WaterManifest } from "../terrain/format.ts";
import type { World } from "./world.ts";

/** The world behind the page. Everything in the page can speak to it, and does without it where a device cannot draw it. */

const Current = createContext<World | undefined>(undefined);
export const useWorld = (): World | undefined => useContext(Current);

const STILL = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

async function open(canvas: HTMLCanvasElement): Promise<World> {
  // The renderer and the relief come together, while the page is already being read.
  const [{ World }, about, bytes] = await Promise.all([import("./world.ts"), fetch("/terrain.json"), fetch("/terrain.bin")]);
  if (!about.ok || !bytes.ok) throw new Error(`o terreno respondeu ${about.status} e ${bytes.status}`);
  // SAFETY: terrain.json is written by bake.ts from a TerrainManifest and ships beside this script.
  const manifest = (await about.json()) as TerrainManifest;
  return new World(canvas, { terrain: decodeTerrain(manifest, await bytes.arrayBuffer()), towns: PLACES, still: STILL });
}

/** What can come after the first frame: the islands, and the map's rivers. */
async function finish(world: World): Promise<void> {
  world.addIslands(await readAreas());
  const [about, bytes] = await Promise.all([fetch("/water.json"), fetch("/water.bin")]);
  if (!about.ok || !bytes.ok || about.headers.get("content-type")?.includes("json") !== true) return;
  // SAFETY: water.json is written by bake.ts from a WaterManifest and ships beside this script.
  world.addWater(decodeWater((await about.json()) as WaterManifest, await bytes.arrayBuffer()));
}

export function Stage(props: { mapped: boolean; children: ReactNode }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [world, setWorld] = useState<World>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (canvas.current === null) return;
    open(canvas.current).then(
      (opened) => {
        setWorld(opened);
        finish(opened).catch(() => {});
      },
      () => setFailed(true),
    );
  }, []);

  useEffect(() => {
    if (world === undefined) return;
    const mouse = (event: PointerEvent): void => {
      if (event.pointerType !== "mouse") return;
      world.sway((event.clientX / window.innerWidth) * 2 - 1, (event.clientY / window.innerHeight) * 2 - 1);
      world.touch(event.clientX, event.clientY, 26);
    };
    // Touches, not pointers: those stop being told of as soon as the page starts to scroll under the finger.
    const finger = (event: TouchEvent): void => {
      const touch = event.touches[0];
      if (touch !== undefined) world.touch(touch.clientX, touch.clientY, 30);
    };
    const release = (): void => world.release();
    const tilt = (event: DeviceOrientationEvent): void => {
      if (event.gamma !== null && event.beta !== null) world.sway(event.gamma / 28, (event.beta - 48) / 32);
    };
    window.addEventListener("pointermove", mouse, { passive: true });
    window.addEventListener("touchmove", finger, { passive: true });
    window.addEventListener("touchend", release);
    document.documentElement.addEventListener("pointerleave", release);
    window.addEventListener("deviceorientation", tilt);
    return () => {
      window.removeEventListener("pointermove", mouse);
      window.removeEventListener("touchmove", finger);
      window.removeEventListener("touchend", release);
      document.documentElement.removeEventListener("pointerleave", release);
      window.removeEventListener("deviceorientation", tilt);
    };
  }, [world]);

  return (
    <Current value={world}>
      <canvas
        ref={canvas}
        tabIndex={props.mapped ? 0 : -1}
        aria-hidden={!props.mapped}
        aria-label="Mapa de Portugal em relevo. Arraste para mover, use a roda ou dois dedos para aproximar; com o mapa selecionado, as setas e as teclas + e − fazem o mesmo."
        className={`fixed inset-0 z-0 block h-lvh w-full -outline-offset-4 transition-opacity duration-1000 ${world === undefined || failed ? "opacity-0" : "opacity-100"} ${props.mapped ? "cursor-grab active:cursor-grabbing" : "pointer-events-none"}`}
      />
      {failed && props.mapped ? (
        <p role="status" className="fixed inset-x-6 top-1/3 z-10 mx-auto max-w-md text-center text-sm font-semibold text-balance text-shadow-sky">
          Este aparelho não conseguiu desenhar o mapa em relevo. Os valores de cada sítio estão na lista, no botão aqui em baixo.
        </p>
      ) : null}
      {props.children}
    </Current>
  );
}
