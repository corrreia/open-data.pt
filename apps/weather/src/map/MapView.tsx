import { useEffect, useRef, useState } from "react";
import { partOf, readAreas } from "../areas.ts";
import { cn } from "../lib/cn.ts";
import { useDark } from "../lib/theme.ts";
import { useWide } from "../lib/useWide.ts";
import type { Region } from "../regions.ts";
import type { Drawn } from "./layer.ts";
import { decodeTerrain, decodeWater, type TerrainManifest, type WaterManifest } from "../terrain/format.ts";
import { createMap, type MapScene } from "./scene.ts";

/**
 * The map and what a layer has pinned to it. The marks are part of the page, kept over their
 * places as the map moves: sharp at any zoom, and pressable. Whatever a mark says is also in the
 * layer's list, so the keyboard's way to it is the list, and the marks stay out of the tab order.
 */

async function openMap(canvas: HTMLCanvasElement): Promise<MapScene> {
  const [about, bytes] = await Promise.all([fetch("/terrain.json"), fetch("/terrain.bin")]);
  if (!about.ok || !bytes.ok) throw new Error(`o terreno respondeu ${about.status} e ${bytes.status}`);
  // SAFETY: terrain.json is written by bake.ts from a TerrainManifest and ships beside this script.
  const map = createMap(canvas, decodeTerrain((await about.json()) as TerrainManifest, await bytes.arrayBuffer()));
  // Rivers and lagoons are baked like the terrain; a build without them still draws everything else.
  const [aboutWater, waterBytes] = await Promise.all([fetch("/water.json"), fetch("/water.bin")]);
  if (aboutWater.ok && waterBytes.ok && aboutWater.headers.get("content-type")?.includes("json") === true) {
    // SAFETY: water.json is written by bake.ts from a WaterManifest and ships beside this script.
    map.addWater(decodeWater((await aboutWater.json()) as WaterManifest, await waterBytes.arrayBuffer()));
  }
  const areas = await readAreas();
  for (const region of ["Açores", "Madeira"] as const) {
    map.addIslands(
      region,
      areas.filter((area) => partOf(area.code) === region).map((area) => area.rings),
    );
  }
  return map;
}

export function MapView(props: { drawn: Drawn; region: Region; visits: number; chosen: string | undefined; onChoose: (id: string | undefined) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const overlay = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<MapScene>();
  const [failure, setFailure] = useState<string>();
  const { marks, paint } = props.drawn;
  const { chosen, region, visits } = props;
  const dark = useDark();
  const wide = useWide();

  useEffect(() => {
    if (canvas.current === null) return;
    let current = true;
    openMap(canvas.current).then(
      (opened) => current && setMap(opened),
      (error: Error) => current && setFailure(error.message),
    );
    return () => {
      current = false;
    };
  }, []);

  // Lit as the sun stands, and drawn for the page's own light or dark.
  useEffect(() => {
    if (map === undefined) return;
    const light = (): void => map.light(new Date());
    light();
    map.setDark(dark);
    const timer = setInterval(light, 60_000);
    return () => clearInterval(timer);
  }, [map, dark]);

  useEffect(() => map?.paint(paint), [map, paint]);

  // On a phone the days stand over the map's top, and the parts of the country and the key over its foot.
  useEffect(() => map?.setCover(wide ? 0 : 60, wide ? 0 : 138), [map, wide]);

  // Asking again for the part already shown brings back a map that was moved.
  useEffect(() => map?.show(region), [map, region, visits]);

  // Marks are given most important first, and the chosen one before them all. One that would cover a
  // mark already placed waits until the map is zoomed in far enough for both to fit; dots are let touch.
  useEffect(() => {
    if (map === undefined) return;
    const place = (): void => {
      const taken: [left: number, top: number, right: number, bottom: number][] = [];
      const elements = overlay.current?.children ?? [];
      const order = marks.map((mark, index) => ({ mark, element: elements[index] })).toSorted((a, b) => Number(b.mark.id === chosen) - Number(a.mark.id === chosen));
      for (const { mark, element } of order) {
        if (!(element instanceof HTMLElement)) continue;
        const at = map.toScreen(mark.longitude, mark.latitude);
        if (at === undefined) {
          element.style.visibility = "hidden";
          continue;
        }
        const halfWide = element.offsetWidth / 2;
        const halfTall = element.offsetHeight / 2;
        const box: [number, number, number, number] = [at[0] - halfWide, at[1] - halfTall, at[0] + halfWide, at[1] + halfTall];
        const crowded = halfWide > 9 && taken.some((other) => box[0] < other[2] && box[2] > other[0] && box[1] < other[3] && box[3] > other[1]);
        element.style.visibility = crowded ? "hidden" : "visible";
        if (crowded) continue;
        taken.push(box);
        element.style.translate = `${at[0].toFixed(1)}px ${at[1].toFixed(1)}px`;
      }
    };
    place();
    return map.onMove(place);
  }, [map, marks, chosen]);

  return (
    <div className="absolute inset-0 overflow-hidden bg-[light-dark(#bfd6e2,#16242d)]">
      <canvas
        ref={canvas}
        aria-label="Mapa de Portugal em relevo. Arraste para mover, use a roda ou dois dedos para aproximar; com o mapa selecionado, as setas e as teclas + e − fazem o mesmo."
        tabIndex={0}
        className="absolute inset-0 block size-full cursor-grab touch-none -outline-offset-4 active:cursor-grabbing"
      />
      {map === undefined && failure === undefined ? (
        <p role="status" className="absolute inset-0 grid place-items-center text-sm text-muted-foreground">
          A desenhar o mapa…
        </p>
      ) : null}
      <div ref={overlay} className="pointer-events-none absolute inset-0 overflow-hidden">
        {marks.map((mark) => (
          <button
            key={mark.id}
            type="button"
            tabIndex={-1}
            aria-label={`${mark.name}: ${mark.value}`}
            onClick={() => props.onChoose(mark.id === chosen ? undefined : mark.id)}
            // A mark smaller than a fingertip still takes a fingertip: its hit area reaches past what is drawn.
            className={cn(
              "pointer-events-auto absolute top-0 left-0 -translate-1/2 cursor-pointer whitespace-nowrap before:absolute before:top-1/2 before:left-1/2 before:size-full before:min-h-8 before:min-w-8 before:-translate-1/2",
              mark.id === chosen && "z-10 rounded-lg outline-3 outline-offset-2 outline-primary",
            )}
            style={{ visibility: "hidden" }}
          >
            {mark.node}
          </button>
        ))}
      </div>
      {failure === undefined ? null : (
        <p role="alert" className="absolute inset-0 grid place-items-center bg-muted p-6 text-center text-sm text-muted-foreground">
          Não foi possível desenhar o mapa: {failure}. O botão «Lista» tem os mesmos dados.
        </p>
      )}
    </div>
  );
}
