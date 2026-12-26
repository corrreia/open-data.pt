import Delaunator from "delaunator";
import * as THREE from "three";
import { sunPosition } from "../sun.ts";
import type { Region } from "../regions.ts";
import type { Terrain, Water } from "../terrain/format.ts";
import { Heights, Land, ORIGIN, type Point, project } from "../terrain/geometry.ts";
import { MapControls, type View } from "./controls.ts";

/**
 * The map every layer is drawn on: mainland Portugal in relief, lit as the sun stands, with its
 * districts, rivers and lagoons, and the Azores and Madeira where they lie in the Atlantic. It knows
 * nothing of weather. A layer colours the land by a value, and pins its own marks to places through `toScreen`.
 */

/** The scene's unit is the kilometre: x east, z south, y up. Heights are drawn this many times taller than they are. */
const EXAGGERATION = 7;
const metresToScene = (metres: number): number => (metres / 1000) * EXAGGERATION;
/** How far under the sea the shore's cliff reaches. */
const PLINTH = 3;
/** The spacing of the coarse grid of ground heights. */
const COARSE_KM = 3;
const ISLAND_GRID_KM = 1.5;

const SEA = 0xbfd6e2;
const INK = 0x1b2a33;

/** Hypsometric tints, metres to colour: the pale greens, straws and greys of a school atlas. */
const TINTS: [metres: number, colour: THREE.Color][] = [
  [0, new THREE.Color(0xa9c7a0)],
  [150, new THREE.Color(0xc4d6a4)],
  [400, new THREE.Color(0xe3dcae)],
  [800, new THREE.Color(0xdcc099)],
  [1300, new THREE.Color(0xc9ab95)],
  [2000, new THREE.Color(0xf4f1ea)],
];

function tint(metres: number, into: THREE.Color): THREE.Color {
  let below = TINTS[0] ?? [0, into];
  for (const above of TINTS) {
    if (metres <= above[0]) return into.lerpColors(below[1], above[1], above[0] === below[0] ? 0 : (metres - below[0]) / (above[0] - below[0]));
    below = above;
  }
  return into.copy(below[1]);
}

function ringsOf(terrain: Terrain): Point[][] {
  const rings: Point[][] = [];
  let offset = 0;
  for (const length of terrain.manifest.rings) {
    const ring: Point[] = [];
    for (let index = offset; index < offset + length; index++) ring.push([terrain.points[index * 3] ?? 0, terrain.points[index * 3 + 1] ?? 0]);
    rings.push(ring);
    offset += length;
  }
  return rings;
}

/** The land: every point triangulated, and the triangles that fell in the sea thrown away. */
function landMesh(points: Float32Array, rings: readonly Point[][]): THREE.Mesh {
  const count = points.length / 3;
  const flat = new Float64Array(count * 2);
  const positions = new Float32Array(count * 3);
  const colours = new Float32Array(count * 3);
  const colour = new THREE.Color();
  for (let index = 0; index < count; index++) {
    const x = points[index * 3] ?? 0;
    const y = points[index * 3 + 1] ?? 0;
    const metres = points[index * 3 + 2] ?? 0;
    flat.set([x, y], index * 2);
    positions.set([x, metresToScene(metres), -y], index * 3);
    tint(metres, colour).toArray(colours, index * 3);
  }
  const land = new Land(rings);
  const { triangles } = new Delaunator(flat);
  const kept: number[] = [];
  for (let index = 0; index < triangles.length; index += 3) {
    const a = triangles[index] ?? 0;
    const b = triangles[index + 1] ?? 0;
    const c = triangles[index + 2] ?? 0;
    const centre: Point = [((flat[a * 2] ?? 0) + (flat[b * 2] ?? 0) + (flat[c * 2] ?? 0)) / 3, ((flat[a * 2 + 1] ?? 0) + (flat[b * 2 + 1] ?? 0) + (flat[c * 2 + 1] ?? 0)) / 3];
    // Delaunator winds its triangles the other way up once north becomes -z.
    if (land.has(centre)) kept.push(a, c, b);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.BufferAttribute(colours, 3));
  geometry.setIndex(kept);
  geometry.computeVertexNormals();
  return new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 }));
}

/** The cliff under the shore and the frontier, so the country stands on the sea as a cut block. */
function plinth(points: Float32Array, lengths: readonly number[]): THREE.Mesh {
  const positions: number[] = [];
  let offset = 0;
  for (const length of lengths) {
    for (let index = 0; index < length; index++) {
      const from = (offset + index) * 3;
      const to = (offset + ((index + 1) % length)) * 3;
      const [ax, ay, ah, bx, by, bh] = [points[from] ?? 0, points[from + 1] ?? 0, points[from + 2] ?? 0, points[to] ?? 0, points[to + 1] ?? 0, points[to + 2] ?? 0];
      positions.push(ax, metresToScene(ah), -ay, bx, metresToScene(bh), -by, ax, -PLINTH, -ay, bx, metresToScene(bh), -by, bx, -PLINTH, -by, ax, -PLINTH, -ay);
    }
    offset += length;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  return new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color: 0x8fa9b5, side: THREE.DoubleSide }));
}

/** Lines laid a little above the ground they cross, from runs of x, y, height. */
function draped(runs: Float32Array, lengths: readonly number[], lift: number, material: THREE.LineBasicMaterial): THREE.LineSegments {
  const positions: number[] = [];
  let offset = 0;
  for (const length of lengths) {
    for (let index = offset; index < offset + length - 1; index++) {
      for (const vertex of [index, index + 1]) positions.push(runs[vertex * 3] ?? 0, metresToScene(runs[vertex * 3 + 2] ?? 0) + lift, -(runs[vertex * 3 + 1] ?? 0));
    }
    offset += length;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  return new THREE.LineSegments(geometry, material);
}

/** An island's ground: its outline, and a lattice inside it for colours to vary over. open-data.pt has no heights for the islands, so it is flat. */
function islandPoints(rings: readonly Point[][]): Float32Array {
  const points: number[] = rings.flatMap((ring) => ring.flatMap((point) => [point[0], point[1], 0]));
  const land = new Land(rings);
  const xs = rings.flat().map((point) => point[0]);
  const ys = rings.flat().map((point) => point[1]);
  for (let x = Math.min(...xs); x < Math.max(...xs); x += ISLAND_GRID_KM) {
    for (let y = Math.min(...ys); y < Math.max(...ys); y += ISLAND_GRID_KM) if (land.has([x, y])) points.push(x, y, 0);
  }
  return new Float32Array(points);
}

export interface MapScene {
  /** Where a place falls on the screen, in CSS pixels from the canvas's corner; nothing when it is out of sight. */
  toScreen(longitude: number, latitude: number): [x: number, y: number] | undefined;
  /** Called after every frame drawn, which is whenever the camera has moved. Returns how to stop being called. */
  onMove(listener: () => void): () => void;
  /** Colours the land by a value at each of its points, or back to its heights when given nothing. */
  paint(colourAt: ((point: Point, into: THREE.Color) => void) | undefined): void;
  /** Draws an archipelago from the outlines of its parts. */
  addIslands(region: Region, parts: readonly Point[][][]): void;
  /** Draws rivers and lagoons. */
  addWater(water: Water): void;
  /** Lights the map as the sun stands at this instant. */
  light(at: Date): void;
  /** Draws the map for a dark page or a light one: the sea and the light change, the land's colours do not. */
  setDark(dark: boolean): void;
  /** Says how much of the map's top and bottom is covered, in CSS pixels, so what is shown is framed between. */
  setCover(top: number, bottom: number): void;
  /** Turns the view to north, looking straight down on the whole of a part of the country. */
  show(region: Region): void;
}

export function createMap(canvas: HTMLCanvasElement, terrain: Terrain): MapScene {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(SEA);

  const rings = ringsOf(terrain);
  const land = landMesh(terrain.points, rings);
  /** Everything a layer colours: the ground's own points beside the mesh drawn from them. */
  const grounds = [{ mesh: land, points: terrain.points }];
  const borders = draped(terrain.borders, terrain.manifest.borders, 0.25, new THREE.LineBasicMaterial({ color: INK, transparent: true, opacity: 0.32, depthWrite: false }));
  const shoreline = (ring: readonly Point[]): THREE.LineLoop => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(
        ring.flatMap((point) => [point[0], 0.05, -point[1]]),
        3,
      ),
    );
    return new THREE.LineLoop(geometry, new THREE.LineBasicMaterial({ color: INK, transparent: true, opacity: 0.55 }));
  };
  scene.add(land, plinth(terrain.points, terrain.manifest.rings), borders, ...rings.map(shoreline));

  const sky = new THREE.HemisphereLight(0xffffff, 0x8a8f8c, 1.5);
  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  scene.add(sky, sun, sun.target);

  const box = new THREE.Box3().setFromObject(land);
  const centre = box.getCenter(new THREE.Vector3()).setY(0);
  const span = box.getSize(new THREE.Vector3());
  sun.target.position.copy(centre);

  /** The box each part of the country fits in. */
  const boxes = new Map<Region, THREE.Box3>([["Continente", box]]);
  let region: Region = "Continente";
  let cover = { top: 0, bottom: 0 };

  const camera = new THREE.PerspectiveCamera(30, 1, 1, 9000);
  /** Straight down on the whole of the part shown, north up: how a weather map is read. */
  const whole = (): View => {
    const shown = boxes.get(region) ?? box;
    const middle = shown.getCenter(new THREE.Vector3());
    const size = shown.getSize(new THREE.Vector3());
    const height = Math.max(1, canvas.clientHeight);
    const free = Math.max(0.3, 1 - (cover.top + cover.bottom) / height);
    const tall = (size.z * 1.09) / (2 * free * Math.tan((camera.fov * Math.PI) / 360));
    const wide = (size.x * 1.22) / (2 * Math.tan((camera.fov * Math.PI) / 360) * camera.aspect);
    const distance = Math.max(tall, wide);
    // Kilometres a pixel is worth from there, to put the middle of what is shown in the middle of what is free.
    const perPixel = (2 * distance * Math.tan((camera.fov * Math.PI) / 360)) / height;
    return { x: middle.x, z: middle.z + ((cover.bottom - cover.top) / 2) * perPixel, distance, bearing: 0, tilt: 0 };
  };

  const moved = new Set<() => void>();
  let dirty = true;
  const resize = (): void => {
    const { clientWidth: width, clientHeight: height } = canvas;
    if (width === 0 || height === 0) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    dirty = true;
  };
  resize();
  const controls = new MapControls(camera, canvas, whole());
  // Until a hand has moved the map, it stays framed on the whole country however its box changes shape.
  let framed = true;
  for (const touch of ["pointerdown", "wheel"] as const) canvas.addEventListener(touch, () => (framed = false), { passive: true });
  new ResizeObserver(() => {
    resize();
    if (framed) controls.flyTo(whole(), 1);
  }).observe(canvas);

  const ground = new Heights(3);
  for (let index = 0; index < terrain.points.length; index += 3) ground.add([terrain.points[index] ?? 0, terrain.points[index + 1] ?? 0], terrain.points[index + 2] ?? 0);
  const onLand = new Land(rings);
  // Filled in as it is asked: most of the grid is sea and never is.
  const columns = Math.ceil(span.x / COARSE_KM) + 1;
  const rows = Math.ceil(span.z / COARSE_KM) + 1;
  const coarse = new Float32Array(columns * rows).fill(-1);
  const groundAt = (point: Point): number => {
    const column = Math.round((point[0] - box.min.x) / COARSE_KM);
    const row = Math.round((point[1] + box.max.z) / COARSE_KM);
    if (column < 0 || row < 0 || column >= columns || row >= rows || !onLand.has(point)) return 0;
    const cell = row * columns + column;
    const known = coarse[cell] ?? -1;
    if (known >= 0) return known;
    const height = metresToScene(ground.at(point, 3, 0.3));
    coarse[cell] = height;
    return height;
  };

  const corner = new THREE.Vector3();
  const colour = new THREE.Color();

  let painted: Parameters<MapScene["paint"]>[0];

  const map: MapScene = {
    toScreen(longitude, latitude) {
      const point = project([longitude, latitude]);
      corner.set(point[0], groundAt(point), -point[1]).project(camera);
      if (corner.z > 1 || Math.abs(corner.x) > 1.05 || Math.abs(corner.y) > 1.05) return undefined;
      return [((corner.x + 1) / 2) * canvas.clientWidth, ((1 - corner.y) / 2) * canvas.clientHeight];
    },
    onMove(listener) {
      moved.add(listener);
      return () => void moved.delete(listener);
    },
    paint(colourAt) {
      painted = colourAt;
      for (const ground of grounds) {
        const colours = ground.mesh.geometry.getAttribute("color");
        for (let index = 0; index < ground.points.length / 3; index++) {
          if (colourAt === undefined) tint(ground.points[index * 3 + 2] ?? 0, colour);
          else colourAt([ground.points[index * 3] ?? 0, ground.points[index * 3 + 1] ?? 0], colour);
          colours.setXYZ(index, colour.r, colour.g, colour.b);
        }
        colours.needsUpdate = true;
      }
      dirty = true;
    },
    addIslands(name, parts) {
      const around = new THREE.Box3();
      for (const outlines of parts) {
        const points = islandPoints(outlines);
        const mesh = landMesh(points, outlines);
        grounds.push({ mesh, points });
        scene.add(
          mesh,
          plinth(
            points,
            outlines.map((ring) => ring.length),
          ),
          ...outlines.map(shoreline),
        );
        around.expandByObject(mesh);
      }
      boxes.set(name, around);
      map.paint(painted);
    },
    addWater(water) {
      const lines: number[] = [];
      for (const river of water.rivers) {
        for (let index = 0; index < river.length - 1; index++) {
          for (const vertex of [river[index], river[index + 1]]) if (vertex !== undefined) lines.push(vertex[0], groundAt(vertex) + 0.18, -vertex[1]);
        }
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.Float32BufferAttribute(lines, 3));
      scene.add(new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ color: 0x3f84b8, transparent: true, opacity: 0.45 })));
      const sheet = new THREE.MeshBasicMaterial({ color: 0x6aa6cf, side: THREE.DoubleSide });
      for (const lagoon of water.lagoons) {
        const level = Math.max(...lagoon.map((point) => groundAt(point))) + 0.1;
        // The outline's own points triangulated, less the triangles that fall outside it where it bends inwards.
        const inside = new Land([lagoon], 0.2);
        const corners: number[] = [];
        const { triangles } = new Delaunator(lagoon.flat());
        for (let index = 0; index < triangles.length; index += 3) {
          const [a, b, c] = [lagoon[triangles[index] ?? 0], lagoon[triangles[index + 1] ?? 0], lagoon[triangles[index + 2] ?? 0]];
          if (a === undefined || b === undefined || c === undefined || !inside.has([(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3])) continue;
          for (const each of [a, b, c]) corners.push(each[0], level, -each[1]);
        }
        const outline = new THREE.BufferGeometry();
        outline.setAttribute("position", new THREE.Float32BufferAttribute(corners, 3));
        scene.add(new THREE.Mesh(outline, sheet));
      }
      dirty = true;
    },
    light(at) {
      const { elevation, azimuth } = sunPosition(at, ORIGIN[0], ORIGIN[1]);
      // A map must stay readable at night: the light keeps the sun's side but never sinks low or dims far.
      const shown = Math.max(elevation, 38) * THREE.MathUtils.DEG2RAD;
      const bearing = azimuth * THREE.MathUtils.DEG2RAD;
      sun.position
        .set(Math.sin(bearing) * Math.cos(shown), Math.sin(shown), -Math.cos(bearing) * Math.cos(shown))
        .multiplyScalar(1000)
        .add(centre);
      dirty = true;
    },
    setDark(dark) {
      scene.background = new THREE.Color(dark ? 0x16242d : SEA);
      sky.intensity = dark ? 1.05 : 1.5;
      sun.intensity = dark ? 1.15 : 1.6;
      dirty = true;
    },
    setCover(top, bottom) {
      cover = { top, bottom };
      if (framed) controls.flyTo(whole(), 1);
    },
    show(next) {
      region = next;
      const view = whole();
      controls.middle = { x: view.x, z: view.z };
      // The shorter way round.
      controls.goal.bearing -= Math.round(controls.goal.bearing / (2 * Math.PI)) * 2 * Math.PI;
      // Someone who asked for less motion is taken there at once.
      controls.flyTo(view, window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 1 : 0.006);
      framed = true;
    },
  };

  let last = performance.now();
  const pose = new THREE.Matrix4();
  renderer.setAnimationLoop((now) => {
    controls.update(Math.min(100, now - last));
    last = now;
    // Nothing on this map moves by itself: a frame is drawn only when the view or the land has changed.
    if (!dirty && pose.equals(camera.matrixWorld)) return;
    pose.copy(camera.matrixWorld);
    dirty = false;
    renderer.render(scene, camera);
    for (const listener of moved) listener();
  });

  return map;
}
