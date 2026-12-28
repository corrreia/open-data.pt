// The model of Portugal: one tile and one house per municipality, and the house you open. One metre of house is one kilometre of map.
import * as THREE from "three";
import type { Homes, Point, Town } from "./data.ts";
import { block, merge, numbers, Outline, piece } from "./pieces.ts";
import { type Plan, planOf, type Side } from "./plan.ts";

const EMPTY = "#c9ccd6";
const RISE = 5;
/** Open sea: where the house of an island town stands when the API does not say where the town is. */
const ALONE: Point = [-320, 160];
const LOW = 0.35,
  TALL = 2.6;
const FLOORS = {
  wc: "#bfe3ff",
  wc2: "#bfe3ff",
  kitchen: "#fff3d1",
  living: "#e3b27a",
  studio: "#e3b27a",
  library: "#c98f58",
  gym: "#b9c3d6",
  games: "#c98f58",
};
const floorColour = (kind: string): string => Object.entries(FLOORS).find(([room]) => room === kind)?.[1] ?? "#eec592";
const LOOKS = {
  day: {
    sea: "#2b6cf0",
    sky: "#dfeaff",
    ground: "#8fa7e8",
    sun: "#fff2dc",
    power: 2.7,
    fill: 1.55,
    indoors: 1.55,
    edge: "#ffffff",
    wash: "#ffffff",
    here: "#1d55d0",
    away: "#2a66e4",
  },
  night: {
    sea: "#0b1a45",
    sky: "#dbe2ff",
    ground: "#4a5590",
    sun: "#ffe3b8",
    power: 1.9,
    fill: 1.0,
    indoors: 1.45,
    edge: "#0b1a45",
    wash: "#16265c",
    here: "#2a4596",
    away: "#142a66",
  },
};
const still = matchMedia("(prefers-reduced-motion: reduce)");

/** What a town's money buys: square metres and the colour of its tile. Featured towns carry a house on the map. */
export interface Answer {
  area: number;
  colour: string;
  featured: boolean;
}
/** Pixels along each side of the screen that words or panels cover. */
export interface Margins {
  left: number;
  right: number;
  top: number;
  bottom: number;
}
type Ring = Point[];
type Triple = [number, number, number];
interface Bounds {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}
interface Placed extends Town {
  /** Where it is drawn: the islands are brought closer. */
  spot: Point;
  size: number;
  shown: number;
  dress: [wall: string, band: string];
  roof?: string;
  colour?: string;
  /** Its share of the ground's vertices: where it starts and how many numbers it takes. */
  range?: [number, number];
}
/** The islands beside the mainland. */
interface Moorings {
  /** Where each island town went, by its code. */
  moved: Map<string, Point>;
  shores: Ring[];
}
/** A wall, a floor or a piece of furniture of the open house, on its way to where the plan wants it. */
interface Part {
  mesh: THREE.Mesh;
  position: THREE.Vector3;
  scale: THREE.Vector3;
  side?: Side;
  gone: boolean;
}

/** Granite in the north, whitewash with a blue or yellow band to the south, as houses are painted there. */
function dress(town: Town): [wall: string, band: string] {
  if (town.code > "1900" || !town.at) return ["#ffffff", "#2456c9"];
  if (town.at[1] > 95) return ["#d9d6d0", "#8b8f99"];
  if (town.at[1] < -240) return ["#ffffff", "#ffc531"];
  return town.at[1] < -60 ? ["#ffffff", "#2456c9"] : ["#fff4e2", town.at[0] < -40 ? "#ff9d8a" : "#ffc531"];
}

const boundsOf = (ring: Ring): Bounds => {
  const xs = ring.map((p) => p[0]),
    ys = ring.map((p) => p[1]);
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
};

/** Brings the islands in from the ocean, each at its true size, and tells every island town where it went. */
function moor(data: Homes, wide: boolean): Moorings {
  const clusters: (Bounds & { rings: Ring[] })[] = [];
  for (const { rings } of data.islands)
    for (const ring of rings) {
      const box = boundsOf(ring);
      if ((box.x1 - box.x0) * (box.y1 - box.y0) < 12) continue;
      const near = clusters.filter((c) => box.x0 < c.x1 + 3 && box.x1 > c.x0 - 3 && box.y0 < c.y1 + 3 && box.y1 > c.y0 - 3);
      const joined = { x0: box.x0, x1: box.x1, y0: box.y0, y1: box.y1, rings: [ring] };
      for (const c of near) {
        clusters.splice(clusters.indexOf(c), 1);
        Object.assign(joined, { x0: Math.min(joined.x0, c.x0), x1: Math.max(joined.x1, c.x1), y0: Math.min(joined.y0, c.y0), y1: Math.max(joined.y1, c.y1) });
        joined.rings.push(...c.rings);
      }
      clusters.push(joined);
    }
  const moved = new Map<string, Point>();
  const shores: Ring[] = [];
  for (const madeira of [true, false]) {
    const group = clusters.filter((c) => c.x0 > -1000 === madeira).sort((a, b) => a.x0 - b.x0);
    // Rows to the west on a wide screen, under the Algarve on a tall one.
    let [x, y, tallest] = wide ? [-345, madeira ? -235 : -45, 0] : [madeira ? 28 : -150, -338, 0];
    const [from, to] = wide ? [-345, -170] : [x, madeira ? 160 : 12];
    for (const c of group) {
      const [w, h] = [c.x1 - c.x0, c.y1 - c.y0];
      if (x + w > to && x > from) {
        x = from;
        y -= tallest + 14;
        tallest = 0;
      }
      const [east, north] = [x - c.x0, y - c.y1];
      shores.push(...c.rings.map((ring) => ring.map(([a, b]): Point => [a + east, b + north])));
      for (const town of data.towns) {
        if (town.code < "1900" || moved.has(town.code) || !town.at) continue;
        const [a, b] = town.at;
        if (a > c.x0 - 4 && a < c.x1 + 4 && b > c.y0 - 4 && b < c.y1 + 4) moved.set(town.code, [a + east, b + north]);
      }
      x += w + 13;
      tallest = Math.max(tallest, h);
    }
  }
  return { moved, shores };
}

function slab(rings: Ring[], height: number): THREE.BufferGeometry {
  const outline = (ring: Ring): Outline => new Outline(ring.map(([x, y]) => new THREE.Vector2(x, y)));
  const flat = new THREE.ExtrudeGeometry(rings.map(outline), { depth: height, bevelEnabled: false }).rotateX(-Math.PI / 2);
  flat.deleteAttribute("uv");
  return flat.index ? flat.toNonIndexed() : flat;
}

/** A gable roof over one by one, ridge along x. */
function gable(): THREE.BufferGeometry {
  const [e, t] = [0.54, 0.05];
  const side = new Outline().moveTo(-e, 0).lineTo(0, 0.5).lineTo(e, 0).lineTo(e, -t).lineTo(-e, -t).closePath();
  return new THREE.ExtrudeGeometry(side, { depth: 2 * e, bevelEnabled: false }).translate(0, t, -e).rotateY(Math.PI / 2);
}

export interface World {
  /** Free space around the picture, in pixels, that panels do not cover. */
  leave(space: Margins): void;
  paint(name: keyof typeof LOOKS): void;
  show(answers: Map<string, Answer>): void;
  /** Opens a town's house, of `area` square metres. */
  enter(code: string, area: number): void;
  leaveHome(): void;
  /** Where a town stands on the screen. */
  screen(code: string): Point;
  /** The code of the town at a point of the screen. */
  at(x: number, y: number): string | null;
  /** Skips to the end of every movement. */
  settle(): void;
}

export function createWorld(canvas: HTMLCanvasElement, data: Homes, { onPick, onFrame }: { onPick(code: string): void; onFrame(): void }): World {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.NoToneMapping;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(26, 1, 5, 6000);
  const sky = new THREE.HemisphereLight();
  const sun = new THREE.DirectionalLight();
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  scene.add(sky, sun, sun.target);
  const solid = new THREE.MeshLambertMaterial({ vertexColors: true });

  const sea = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial());
  sea.position.y = -0.2;
  const shade = new THREE.Mesh(sea.geometry, new THREE.ShadowMaterial({ opacity: 0.22 }));
  shade.position.y = -0.1;
  shade.receiveShadow = true;
  scene.add(sea, shade);

  // --- the ground ---------------------------------------------------------------------------------------------------
  const towns = data.towns.map((town): Placed => ({ ...town, spot: town.at ?? ALONE, size: 0, shown: 0, dress: dress(town) }));
  const tiles = towns.flatMap((town) => (town.rings ? [{ town, rings: town.rings, slab: slab(town.rings, RISE) }] : []));
  const ground = new THREE.BufferGeometry();
  {
    const count = tiles.reduce((n, tile) => n + numbers(tile.slab, "position").length, 0);
    for (const name of ["position", "normal"]) {
      const all = new Float32Array(count);
      let at = 0;
      for (const tile of tiles) {
        const own = numbers(tile.slab, name);
        tile.town.range = [at, own.length];
        all.set(own, at);
        at += own.length;
      }
      ground.setAttribute(name, new THREE.BufferAttribute(all, 3));
    }
    ground.setAttribute("color", new THREE.BufferAttribute(new Float32Array(count), 3));
  }
  const land = new THREE.Mesh(ground, solid);
  land.castShadow = land.receiveShadow = true;
  const ink = new THREE.LineBasicMaterial({ transparent: true, opacity: 0.3 });
  const points: number[] = [];
  for (const { rings } of tiles)
    for (const ring of rings)
      ring.forEach(([x, y], i) => {
        const [u, v] = ring.at(i - 1) ?? [x, y];
        points.push(x, RISE + 0.03, -y, u, RISE + 0.03, -v);
      });
  const edges = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(points, 3)), ink);
  scene.add(land, edges);
  const isles = new THREE.Mesh<THREE.BufferGeometry, THREE.MeshLambertMaterial>(new THREE.BufferGeometry(), new THREE.MeshLambertMaterial({ color: "#f3efe4" }));
  isles.castShadow = isles.receiveShadow = true;
  scene.add(isles);

  const tint = new THREE.Color(),
    pale = new THREE.Color();
  /** Up close the map steps back to the colour of the sea, so only the house and the words stand out. */
  function colourTiles(): void {
    for (const town of towns) {
      const far = town.roof ? `#${tint.set(town.roof).lerp(pale.set(look.wash), 0.2).getHexString()}` : EMPTY;
      colourTile(town, !selected ? far : town === selected ? look.here : look.away);
    }
    isles.material.color.set(selected ? look.away : "#f3efe4");
    ink.opacity = selected ? 0.12 : 0.3;
    sky.intensity = selected ? look.indoors : look.fill;
  }
  function colourTile(town: Placed, colour: string): void {
    if (!town.range || town.colour === colour) return;
    town.colour = colour;
    tint.set(colour);
    const array = numbers(ground, "color");
    const [from, length] = town.range;
    for (let i = from; i < from + length; i += 3) array.set([tint.r, tint.g, tint.b], i);
    ground.getAttribute("color").needsUpdate = true;
  }

  // --- the small houses ---------------------------------------------------------------------------------------------
  const unit = (geometry: THREE.BufferGeometry): THREE.InstancedMesh => new THREE.InstancedMesh(geometry, solid, towns.length);
  const walls = unit(merge([block(0, 0, 0, 1, 1, 1, "#ffffff")]));
  const trims = unit(merge([block(0, 0, 0, 1.012, 0.17, 1.012, "#ffffff"), block(0.3, 0, 0.5, 0.13, 0.68, 0.03, "#ffffff")]));
  const panes = new THREE.InstancedMesh(
    merge([-0.3, 0].map((x) => block(x, 0.38, 0.5, 0.14, 0.34, 0.03, "#ffffff"))),
    new THREE.MeshBasicMaterial({ color: "#3b4a70" }),
    towns.length,
  );
  const tileRed = "#e8603c";
  const roofGeometry = gable();
  const roofs = new THREE.InstancedMesh(roofGeometry, new THREE.MeshLambertMaterial(), towns.length);
  towns.forEach((town, i) => {
    walls.setColorAt(i, tint.set(town.dress[0]));
    trims.setColorAt(i, tint.set(town.dress[1]));
    roofs.setColorAt(i, tint.set(tileRed));
  });
  // The islands come without municipality outlines, so each island town is a disc in its colour.
  const offshore = towns.filter((town) => !town.rings && town.at);
  const discs = new THREE.InstancedMesh(new THREE.CylinderGeometry(3.4, 3.4, 1, 24), new THREE.MeshLambertMaterial(), offshore.length);
  discs.frustumCulled = false;
  offshore.forEach((_, i) => discs.setColorAt(i, tint.set(EMPTY)));
  scene.add(discs);
  const small = [walls, trims, panes, roofs];
  for (const mesh of small) {
    mesh.frustumCulled = false;
    mesh.castShadow = mesh !== panes;
    mesh.receiveShadow = true;
    scene.add(mesh);
  }

  // --- the open house -----------------------------------------------------------------------------------------------
  const home = new THREE.Group();
  home.visible = false;
  scene.add(home);
  const cube = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const plaster = new THREE.MeshLambertMaterial({ color: "#ffffff" });
  const band = new THREE.MeshLambertMaterial();
  const lid = new THREE.Mesh(roofGeometry, new THREE.MeshLambertMaterial({ color: tileRed, transparent: true }));
  lid.castShadow = true;
  const yard = new THREE.Mesh(cube, new THREE.MeshLambertMaterial({ color: "#f3e7d0" }));
  yard.receiveShadow = true;
  const person = new THREE.Mesh(piece("person"), solid),
    cat = new THREE.Mesh(piece("cat"), solid);
  for (const mesh of [person, cat]) mesh.castShadow = true;
  home.add(lid, yard, person, cat);
  const pool = new Map<string, Part>();

  let plan: Plan | null = null;
  function build(area: number): void {
    plan = planOf(area);
    const live = new Set<string>();
    /** Sends a part to its place, made there on the spot when it is new. Furniture then grows out of the floor. */
    const aim = (
      key: string,
      make: () => THREE.Mesh,
      position: Triple,
      scale: Triple,
      { side, turn = 0, grows = false }: { side?: Side; turn?: number; grows?: boolean } = {},
    ): void => {
      live.add(key);
      let part = pool.get(key);
      if (!part) {
        const mesh = make();
        mesh.position.set(...position);
        mesh.scale.set(scale[0], grows ? 0.01 : scale[1], scale[2]);
        part = { mesh, position: new THREE.Vector3(), scale: new THREE.Vector3(), side, gone: false };
        pool.set(key, part);
        home.add(mesh);
      }
      part.gone = false;
      part.position.set(...position);
      part.scale.set(...scale);
      part.mesh.rotation.y = turn;
    };
    const shaded = (geometry: THREE.BufferGeometry, material: THREE.Material): THREE.Mesh => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.castShadow = mesh.receiveShadow = true;
      return mesh;
    };
    for (const wall of plan.walls) {
      aim(`wall-${wall.key}`, () => shaded(cube, plaster), [wall.x, 0, wall.z], [wall.w, wall.side === "in" ? 1.15 : LOW, wall.d], { side: wall.side });
      if (wall.side !== "in") aim(`band-${wall.key}`, () => new THREE.Mesh(cube, band), [wall.x, 0, wall.z], [wall.w + 0.03, 0.3, wall.d + 0.03]);
    }
    for (const room of plan.rooms) {
      const floorOf = (): THREE.Mesh => {
        const mesh = new THREE.Mesh(cube, new THREE.MeshLambertMaterial({ color: floorColour(room.kind) }));
        mesh.receiveShadow = true;
        return mesh;
      };
      aim(`floor-${room.kind}`, floorOf, [(room.x0 + room.x1) / 2, 0, (room.z0 + room.z1) / 2], [room.x1 - room.x0, 0.06, room.z1 - room.z0]);
      for (const item of room.items) aim(`${item.key}-${item.piece}`, () => shaded(piece(item.piece), solid), [item.x, 0.06, item.z], [1, 1, 1], { turn: item.turn, grows: true });
    }
    for (const [key, part] of pool) if (!live.has(key)) part.gone = true;
    yard.scale.set(plan.width + 3.2, 0.3, plan.depth + 3.8);
    yard.position.set(0, -0.28, 0.3);
    person.position.set(plan.entry - 1.0, 0.03, plan.depth / 2 + 0.75);
    person.rotation.y = 0.35;
    cat.position.set(plan.entry - 1.75, 0.03, plan.depth / 2 + 0.7);
    cat.rotation.y = 0.9;
  }

  // --- camera -------------------------------------------------------------------------------------------------------
  const eye = { x: 0, z: 0, y: RISE, far: 900, lift: 0.95, turn: 0 };
  type View = typeof eye;
  const goal: View = { ...eye };
  /** How far the camera stands to see the whole country. */
  let whole = 900;
  let free: Margins = { left: 0, right: 0, top: 0, bottom: 0 };
  let [vw, vh] = [1, 1];
  let selected: Placed | null = null;
  let wide: boolean | null = null;
  let look = LOOKS.day;
  let moorings: Ring[] = [];
  let [open, last, busy] = [0, 0, true];

  const place = (view: View): void => {
    camera.position.set(
      view.x + view.far * Math.sin(view.turn) * Math.cos(view.lift),
      view.y + view.far * Math.sin(view.lift),
      view.z + view.far * Math.cos(view.turn) * Math.cos(view.lift),
    );
    camera.lookAt(view.x, view.y, view.z);
    camera.updateMatrixWorld();
  };
  const seen = new THREE.Vector3();
  /** Moves a view until the given points fill the part of the screen that no panel covers. */
  function frame(view: View, corners: Triple[], fill = 0.94): void {
    const [w, h] = [vw - free.left - free.right, vh - free.top - free.bottom];
    for (let round = 0; round < 14; round++) {
      place(view);
      let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity];
      for (const [x, y, z] of corners) {
        seen.set(x, y, z).project(camera);
        x0 = Math.min(x0, seen.x);
        x1 = Math.max(x1, seen.x);
        y0 = Math.min(y0, seen.y);
        y1 = Math.max(y1, seen.y);
      }
      // One unit of the view's height, in kilometres at the target.
      const reach = view.far * Math.tan((camera.fov * Math.PI) / 360);
      const [dx, dy] = [((x0 + x1) / 2 - (free.left - free.right) / vw) * reach * camera.aspect, (((y0 + y1) / 2 - (free.bottom - free.top) / vh) * reach) / Math.sin(view.lift)];
      view.x += dx * Math.cos(view.turn) - dy * Math.sin(view.turn);
      view.z += -dx * Math.sin(view.turn) - dy * Math.cos(view.turn);
      view.far *= Math.max((((x1 - x0) / 2) * vw) / (w * fill), (((y1 - y0) / 2) * vh) / (h * fill));
    }
  }
  const country = (): Triple[] => {
    const corners: Triple[] = [
      [-140, RISE, -268],
      [112, RISE, -285],
      [135, RISE, -245],
      [-140, RISE, 272],
      [60, RISE, 288],
    ];
    for (const ring of moorings) {
      const box = boundsOf(ring);
      corners.push([box.x0, 0, -box.y1], [box.x1, 0, -box.y0], [box.x0, 0, -box.y0]);
    }
    return corners;
  };
  function aimCamera(): void {
    if (selected && plan) {
      Object.assign(goal, { x: selected.spot[0], z: -selected.spot[1], y: RISE, lift: 0.82, turn: goal.turn || 0.42, far: 30 });
      const { width, depth } = plan;
      const corners: Triple[] = [];
      for (const x of [-width / 2 - 0.7, width / 2 + 0.7])
        for (const z of [-depth / 2 - 0.3, depth / 2 + 1.4]) for (const y of [0, z < 0 ? TALL : 0.3]) corners.push([selected.spot[0] + x, RISE + y, -selected.spot[1] + z]);
      frame(goal, corners, 0.9);
    } else {
      Object.assign(goal, { x: 0, z: 0, y: RISE, lift: 1.0, turn: 0, far: 900 });
      frame(goal, country());
      whole = goal.far;
    }
    wake();
  }

  function resize(): void {
    [vw, vh] = [canvas.clientWidth, canvas.clientHeight];
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(vw, vh, false);
    camera.aspect = vw / vh;
    camera.setViewOffset(vw, vh, (free.right - free.left) / 2, (free.bottom - free.top) / 2, vw, vh);
    if (wide !== vw > vh) {
      wide = vw > vh;
      const { moved, shores } = moor(data, wide);
      moorings = shores;
      isles.geometry.dispose();
      isles.geometry = slab(shores, RISE);
      for (const town of towns) town.spot = moved.get(town.code) ?? town.at ?? ALONE;
    }
    aimCamera();
  }

  // --- drawing ------------------------------------------------------------------------------------------------------
  const matrix = new THREE.Matrix4(),
    turnless = new THREE.Quaternion(),
    at = new THREE.Vector3(),
    by = new THREE.Vector3();
  function drawHouses(): void {
    // A few towns carry a house, all enlarged by the same amount so their sizes compare.
    const boost = 2.3;
    towns.forEach((town, i) => {
      const area = Math.min(town.shown, 330);
      const hidden = selected || area < 0.5;
      const w = hidden ? 0 : Math.sqrt(area * 1.32) * boost,
        d = w / 1.32;
      const tall = TALL * boost * 1.7 * 0.62;
      const [x, z] = [town.spot[0], -town.spot[1]];
      matrix.compose(at.set(x, RISE, z), turnless, by.set(w || 1e-6, tall || 1e-6, d || 1e-6));
      walls.setMatrixAt(i, matrix);
      trims.setMatrixAt(i, matrix);
      panes.setMatrixAt(i, matrix);
      matrix.compose(at.set(x, RISE + tall, z), turnless, by.set(w || 1e-6, d * 0.72 || 1e-6, d || 1e-6));
      roofs.setMatrixAt(i, matrix);
    });
    offshore.forEach((town, i) => discs.setMatrixAt(i, matrix.makeTranslation(town.spot[0], RISE + 0.4, -town.spot[1])));
    discs.instanceMatrix.needsUpdate = true;
    discs.visible = !selected;
    for (const mesh of small) mesh.instanceMatrix.needsUpdate = true;
  }

  function drawHome(ease: number): boolean {
    let moving = false;
    home.visible = Boolean(selected);
    if (!selected || !plan) return false;
    home.position.set(selected.spot[0], RISE + 0.3, -selected.spot[1]);
    for (const [key, { mesh, position, scale, side, gone }] of pool) {
      if (gone) {
        mesh.scale.multiplyScalar(1 - ease);
        if (mesh.scale.y < 0.03) {
          home.remove(mesh);
          pool.delete(key);
        }
        moving = true;
        continue;
      }
      const height = side === "tall" ? TALL : side === "low" ? TALL + (LOW - TALL) * open : scale.y;
      moving ||= Math.abs(mesh.position.x - position.x) + Math.abs(mesh.position.z - position.z) + Math.abs(mesh.scale.y - height) + Math.abs(mesh.scale.x - scale.x) > 0.004;
      mesh.position.lerp(position, ease);
      mesh.scale.lerp(by.set(scale.x, height, scale.z), side === "low" ? 1 : ease);
    }
    lid.visible = open < 0.98;
    lid.scale.set(plan.width, plan.depth * 0.55, plan.depth);
    lid.position.y = TALL + open * open * 13;
    lid.material.opacity = 1 - open * open;
    return moving;
  }

  function tick(time: number): void {
    const step = Math.min(0.05, (time - last) / 1000 || 0.016);
    last = time;
    const quick = still.matches ? 1 : 1 - Math.exp(-step * 9),
      slow = still.matches ? 1 : 1 - Math.exp(-step * 4.2);
    let moving = false;
    for (const key of ["x", "z", "y", "far", "lift", "turn"] as const) {
      const off = goal[key] - eye[key];
      moving ||= Math.abs(off) > (key === "lift" || key === "turn" ? 0.0005 : eye.far * 0.0003);
      eye[key] += off * (dragging ? 1 : slow);
    }
    const opened = selected && Math.abs(goal.far - eye.far) < goal.far * 1.2 ? 1 : 0;
    moving ||= Math.abs(opened - open) > 0.002;
    open += (opened - open) * slow;
    for (const town of towns) {
      const off = town.size - town.shown;
      if (Math.abs(off) > 0.05) {
        town.shown += off * quick;
        moving = true;
      }
    }
    drawHouses();
    moving = drawHome(quick) || moving;
    camera.near = eye.far * 0.05;
    camera.far = eye.far * 6 + 400;
    camera.updateProjectionMatrix();
    place(eye);
    const reach = selected ? Math.max(24, eye.far * 0.5) : Math.min(430, eye.far * 0.5);
    sun.target.position.set(eye.x, 0, eye.z);
    sun.position.set(eye.x - reach * 1.1, reach * 2.1, eye.z + reach * 0.75);
    Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: reach * 0.3, far: reach * 5 });
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.normalBias = reach * 0.0022;
    renderer.render(scene, camera);
    onFrame();
    busy = moving || dragging;
    if (busy) requestAnimationFrame(tick);
  }
  let asleep = true;
  function wake(): void {
    if (busy && !asleep) return;
    asleep = false;
    busy = true;
    last = performance.now();
    requestAnimationFrame(tick);
  }

  // --- hands --------------------------------------------------------------------------------------------------------
  let dragging = false;
  const fingers = new Map<number, Point>();
  let travelled = 0,
    spread = 0;
  const ray = new THREE.Raycaster(),
    floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), -RISE);
  function under(clientX: number, clientY: number): THREE.Vector3 | null {
    const box = canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((clientX - box.left) / box.width) * 2 - 1, 1 - ((clientY - box.top) / box.height) * 2), camera);
    return ray.ray.intersectPlane(floor, new THREE.Vector3());
  }
  const inside = (ring: Ring, x: number, y: number): boolean =>
    ring.reduce((is, [a, b], i) => {
      const [c, d] = ring.at(i - 1) ?? [a, b];
      return b > y !== d > y && x < ((c - a) * (y - b)) / (d - b) + a ? !is : is;
    }, false);
  function townAt(clientX: number, clientY: number): Placed | null {
    const hit = under(clientX, clientY);
    if (!hit) return null;
    const [x, y] = [hit.x, -hit.z];
    const tile = tiles.find(({ rings }) => rings.some((ring) => inside(ring, x, y)));
    if (tile) return tile.town;
    let [closest, reach]: [Placed | null, number] = [null, 14];
    for (const town of offshore) {
      const far = Math.hypot(town.spot[0] - x, town.spot[1] - y);
      if (far < reach) [closest, reach] = [town, far];
    }
    return closest;
  }
  const limit = (): void => {
    goal.x = THREE.MathUtils.clamp(goal.x, -330, 150);
    goal.z = THREE.MathUtils.clamp(goal.z, -290, 400);
  };
  function zoom(factor: number, x: number, y: number): void {
    if (selected) {
      goal.far = THREE.MathUtils.clamp(goal.far * factor, 12, 90);
      wake();
      return;
    }
    const hit = under(x, y);
    const far = THREE.MathUtils.clamp(goal.far * factor, 110, whole * 1.05);
    const pull = 1 - far / goal.far;
    if (hit) {
      goal.x += (hit.x - goal.x) * pull;
      goal.z += (hit.z - goal.z) * pull;
    }
    goal.far = far;
    limit();
    wake();
  }
  canvas.addEventListener("pointerdown", (event) => {
    canvas.setPointerCapture(event.pointerId);
    fingers.set(event.pointerId, [event.clientX, event.clientY]);
    if (fingers.size === 1) travelled = 0;
    spread = 0;
  });
  canvas.addEventListener("pointermove", (event) => {
    const was = fingers.get(event.pointerId);
    if (!was) return;
    const [dx, dy] = [event.clientX - was[0], event.clientY - was[1]];
    fingers.set(event.pointerId, [event.clientX, event.clientY]);
    travelled += Math.abs(dx) + Math.abs(dy);
    if (travelled < 7) return;
    if (fingers.size > 1) {
      const [a, b] = [...fingers.values()];
      if (!a || !b) return;
      const now = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (spread) zoom(spread / now, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
      spread = now;
      return;
    }
    dragging = true;
    if (selected) {
      goal.turn = THREE.MathUtils.clamp(goal.turn - dx * 0.006, -0.35, 1.25);
      goal.lift = THREE.MathUtils.clamp(goal.lift + dy * 0.005, 0.45, 1.4);
    } else {
      const scale = (2 * goal.far * Math.tan((camera.fov * Math.PI) / 360)) / vh;
      goal.x -= dx * scale;
      goal.z -= (dy * scale) / Math.sin(goal.lift);
      limit();
    }
    wake();
  });
  const lift = (event: PointerEvent): void => {
    const tapped = fingers.size === 1 && travelled < 7 && event.type === "pointerup";
    fingers.delete(event.pointerId);
    spread = 0;
    dragging = false;
    if (tapped && !selected) {
      const town = townAt(event.clientX, event.clientY);
      if (town?.price) onPick(town.code);
    }
  };
  canvas.addEventListener("pointerup", lift);
  canvas.addEventListener("pointercancel", lift);
  canvas.addEventListener(
    "wheel",
    (event) => {
      event.preventDefault();
      zoom(Math.exp(event.deltaY * 0.0012), event.clientX, event.clientY);
    },
    { passive: false },
  );

  return {
    leave(space) {
      free = space;
      resize();
    },
    paint(name) {
      look = LOOKS[name];
      sea.material.color.set(look.sea);
      sky.color.set(look.sky);
      sky.groundColor.set(look.ground);
      sun.color.set(look.sun);
      sun.intensity = look.power;
      ink.color.set(look.edge);
      colourTiles();
      panes.material.color.set(name === "night" ? "#ffd76a" : "#3b4a70");
      wake();
    },
    show(answers) {
      towns.forEach((town, i) => {
        const answer = answers.get(town.code);
        town.size = answer?.featured ? answer.area : 0;
        if (answer && town.roof !== answer.colour) {
          town.roof = answer.colour;
          roofs.setColorAt(i, tint.set(answer.colour).lerp(pale.set("#1b2a5c"), 0.2));
          if (roofs.instanceColor) roofs.instanceColor.needsUpdate = true;
        }
      });
      offshore.forEach((town, i) => discs.setColorAt(i, tint.set(town.roof ?? EMPTY)));
      if (discs.instanceColor) discs.instanceColor.needsUpdate = true;
      colourTiles();
      wake();
    },
    enter(code, area) {
      const next = towns.find((town) => town.code === code) ?? null;
      const changed = next !== selected;
      if (changed) {
        for (const part of pool.values()) home.remove(part.mesh);
        pool.clear();
        open = 0;
        goal.turn = 0.42;
      }
      selected = next;
      if (selected) {
        band.color.set(selected.dress[1]);
        lid.material.color.set(selected.roof ?? tileRed);
        build(area);
      }
      if (changed) colourTiles();
      aimCamera();
    },
    leaveHome() {
      selected = null;
      open = 0;
      colourTiles();
      aimCamera();
    },
    screen(code) {
      const town = towns.find((other) => other.code === code);
      if (!town) return [-999, 0];
      const rise = town.shown ? 8 + Math.sqrt(Math.min(town.shown, 330)) * 1.5 : 0;
      seen.set(town.spot[0], RISE + rise, -town.spot[1]).project(camera);
      return [((seen.x + 1) / 2) * vw, ((1 - seen.y) / 2) * vh];
    },
    at: (x, y) => townAt(x, y)?.code ?? null,
    settle() {
      Object.assign(eye, goal);
      open = selected ? 1 : 0;
      for (const town of towns) town.shown = town.size;
      busy = true;
      for (let i = 0; i < 40; i++) drawHome(0.5);
      tick(performance.now());
    },
  };
}
