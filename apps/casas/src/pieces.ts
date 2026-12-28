// Furniture and people, each built once from a few blocks and painted with vertex colours. Every piece has its back to -z.
import * as THREE from "three";
// oxlint-disable-next-line anti-slop/no-shape-in-symbol-names -- three.js names its class so.
import { Shape as Outline } from "three";

export { Outline };
import type { Piece } from "./plan.ts";

/** The numbers of an attribute of a geometry built here. */
export function numbers(geometry: THREE.BufferGeometry, name: string): Float32Array {
  const { array } = geometry.getAttribute(name);
  if (!(array instanceof Float32Array)) throw new Error(`${name} is not made of floats`);
  return array;
}

const paint = (geometry: THREE.BufferGeometry, colour: string): THREE.BufferGeometry => {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry;
  const c = new THREE.Color(colour);
  const colours = new Float32Array(numbers(flat, "position").length);
  for (let i = 0; i < colours.length; i += 3) colours.set([c.r, c.g, c.b], i);
  flat.setAttribute("color", new THREE.BufferAttribute(colours, 3));
  flat.deleteAttribute("uv");
  return flat;
};
export function merge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const merged = new THREE.BufferGeometry();
  for (const name of ["position", "normal", "color"]) {
    const all = new Float32Array(parts.reduce((n, part) => n + numbers(part, name).length, 0));
    let at = 0;
    for (const part of parts) {
      const own = numbers(part, name);
      all.set(own, at);
      at += own.length;
    }
    merged.setAttribute(name, new THREE.BufferAttribute(all, 3));
  }
  return merged;
}
/** A block standing at height y, its middle at x, z. */
export const block = (x: number, y: number, z: number, w: number, h: number, d: number, colour: string): THREE.BufferGeometry =>
  paint(new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z), colour);
/** The same with soft edges, for cushions and porcelain. */
function soft(x: number, y: number, z: number, w: number, h: number, d: number, colour: string, radius = 0.06): THREE.BufferGeometry {
  const r = Math.min(radius, w / 2.1, d / 2.1, h / 2.1);
  const [a, b] = [w / 2 - r, d / 2 - r];
  const s = new Outline().moveTo(-a, -b).lineTo(a, -b).lineTo(a, b).lineTo(-a, b).closePath();
  return paint(
    new THREE.ExtrudeGeometry(s, { depth: h - 2 * r, bevelThickness: r, bevelSize: r, bevelSegments: 3, curveSegments: 4 }).rotateX(-Math.PI / 2).translate(x, y + r, z),
    colour,
  );
}
const tube = (x: number, y: number, z: number, r: number, h: number, colour: string, top = r): THREE.BufferGeometry =>
  paint(new THREE.CylinderGeometry(top, r, h, 18).translate(x, y + h / 2, z), colour);
const ball = (x: number, y: number, z: number, r: number, colour: string, squash = 1): THREE.BufferGeometry =>
  paint(new THREE.IcosahedronGeometry(r, 2).scale(1, squash, 1).translate(x, y, z), colour);

const WOOD = "#b9783f",
  DARK = "#6d4326",
  WHITE = "#ffffff",
  STEEL = "#b8c4cc",
  COBALT = "#2456c9",
  YELLOW = "#ffc531",
  CORAL = "#ff6b57",
  MINT = "#8fd9c0",
  INK = "#22283a",
  LEAF = "#3f9b57";
const legs = (w: number, d: number, h: number, colour: string): THREE.BufferGeometry[] =>
  [-1, 1].flatMap((i) => [-1, 1].map((j) => block(i * (w / 2 - 0.05), 0, j * (d / 2 - 0.05), 0.06, h, 0.06, colour)));
const chair = (x: number, z: number, back: number): THREE.BufferGeometry[] => [
  block(x, 0.42, z, 0.4, 0.05, 0.4, YELLOW),
  block(x, 0.47, z + back * 0.18, 0.4, 0.42, 0.05, YELLOW),
  block(x - 0.16, 0, z - 0.16, 0.04, 0.42, 0.04, DARK),
  block(x + 0.16, 0, z - 0.16, 0.04, 0.42, 0.04, DARK),
  block(x - 0.16, 0, z + 0.16, 0.04, 0.42, 0.04, DARK),
  block(x + 0.16, 0, z + 0.16, 0.04, 0.42, 0.04, DARK),
];
const books = (w: number, y: number): THREE.BufferGeometry[] =>
  ["#ff6b57", "#ffc531", "#2456c9", "#8fd9c0", "#fff", "#ff9e5e", "#22283a"].map((c, i) =>
    block(-w / 2 + 0.12 + i * ((w - 0.2) / 7), y, 0.02, 0.09, 0.2 + (i % 3) * 0.035, 0.2, c),
  );

const MAKE = {
  bed: () => [
    block(0, 0, -0.98, 1.5, 0.95, 0.07, WOOD),
    block(0, 0.08, 0.02, 1.46, 0.2, 1.95, WOOD),
    soft(0, 0.26, 0.02, 1.42, 0.24, 1.92, WHITE),
    soft(0, 0.36, 0.36, 1.5, 0.19, 1.28, COBALT),
    soft(-0.36, 0.48, -0.7, 0.58, 0.15, 0.38, WHITE),
    soft(0.36, 0.48, -0.7, 0.58, 0.15, 0.38, WHITE),
    soft(0, 0.52, 0.72, 1.51, 0.07, 0.4, YELLOW, 0.03),
  ],
  bedSingle: () => [
    block(0, 0, -0.96, 0.95, 0.85, 0.06, WOOD),
    block(0, 0.08, 0.02, 0.9, 0.2, 1.9, WOOD),
    soft(0, 0.26, 0.02, 0.88, 0.22, 1.88, WHITE),
    soft(0, 0.35, 0.34, 0.94, 0.18, 1.22, CORAL),
    soft(0, 0.46, -0.7, 0.55, 0.14, 0.36, WHITE),
  ],
  bedside: () => [block(0, 0, 0, 0.42, 0.45, 0.36, WOOD), tube(0, 0.45, 0, 0.03, 0.2, DARK), tube(0, 0.62, 0, 0.15, 0.2, "#fff0b8", 0.09)],
  wardrobe: () => [
    block(0, 0, 0, 1.5, 2.05, 0.58, "#f3e6d2"),
    block(0, 0.06, 0.295, 0.015, 1.93, 0.01, DARK),
    block(-0.08, 0.95, 0.3, 0.03, 0.22, 0.03, DARK),
    block(0.08, 0.95, 0.3, 0.03, 0.22, 0.03, DARK),
  ],
  desk: () => [
    block(0, 0.7, -0.22, 1.2, 0.05, 0.55, WOOD),
    ...legs(1.2, 0.5, 0.7, WHITE).map((g) => g.translate(0, 0, -0.22)),
    block(0, 0.75, -0.36, 0.5, 0.32, 0.03, INK),
    block(0, 0.755, -0.12, 0.36, 0.015, 0.13, STEEL),
    ...chair(0, 0.28, 1),
  ],
  sofa: () => [
    soft(0, 0.1, 0.05, 1.9, 0.32, 0.8, CORAL),
    soft(0, 0.3, -0.33, 1.9, 0.52, 0.24, CORAL),
    soft(-0.86, 0.2, 0.05, 0.2, 0.42, 0.8, CORAL),
    soft(0.86, 0.2, 0.05, 0.2, 0.42, 0.8, CORAL),
    soft(-0.38, 0.4, 0.1, 0.72, 0.13, 0.62, "#ff8573"),
    soft(0.38, 0.4, 0.1, 0.72, 0.13, 0.62, "#ff8573"),
    soft(0.52, 0.5, -0.12, 0.38, 0.34, 0.13, YELLOW),
  ],
  armchair: () => [
    soft(0, 0.1, 0.04, 0.85, 0.34, 0.76, MINT),
    soft(0, 0.3, -0.3, 0.85, 0.5, 0.2, MINT),
    soft(-0.35, 0.2, 0.04, 0.15, 0.4, 0.76, MINT),
    soft(0.35, 0.2, 0.04, 0.15, 0.4, 0.76, MINT),
  ],
  tv: () => [block(0, 0, 0, 1.4, 0.4, 0.38, WOOD), block(0, 0.45, -0.04, 1.1, 0.62, 0.05, INK), block(0, 0.4, -0.04, 0.3, 0.06, 0.16, INK)],
  rug: () => [block(0, 0, 0, 2.0, 0.02, 1.3, MINT), block(0, 0.004, 0, 1.75, 0.02, 1.05, "#eafff7"), block(0, 0.02, 0, 0.8, 0.3, 0.45, WOOD)],
  table: () => [
    block(0, 0.72, 0, 1.45, 0.05, 0.8, WOOD),
    ...legs(1.4, 0.75, 0.72, WOOD),
    ...chair(-0.38, -0.62, -1),
    ...chair(0.38, -0.62, -1),
    ...chair(-0.38, 0.62, 1),
    ...chair(0.38, 0.62, 1),
    tube(0, 0.77, 0, 0.16, 0.06, WHITE, 0.2),
    ball(-0.05, 0.86, 0, 0.055, "#ff9e2e"),
    ball(0.06, 0.86, 0.03, 0.055, "#ff9e2e"),
  ],
  tableSmall: () => [tube(0, 0.72, 0, 0.36, 0.04, WHITE), tube(0, 0, 0, 0.04, 0.72, DARK), tube(0, 0, 0, 0.2, 0.03, DARK), ...chair(0, -0.52, -1), ...chair(0, 0.52, 1)],
  shelf: () => [
    block(-0.48, 0, 0, 0.04, 1.8, 0.33, WOOD),
    block(0.48, 0, 0, 0.04, 1.8, 0.33, WOOD),
    block(0, 0, -0.15, 1, 1.8, 0.03, WOOD),
    ...[0.05, 0.48, 0.91, 1.34, 1.77].map((y) => block(0, y, 0, 1, 0.03, 0.33, WOOD)),
    ...books(1, 0.51),
    ...books(1, 0.94),
    ...books(1, 1.37),
  ],
  plant: () => [
    tube(0, 0, 0, 0.13, 0.28, CORAL, 0.18),
    ball(0, 0.62, 0, 0.24, LEAF, 1.2),
    ball(0.12, 0.85, 0.04, 0.16, "#57b56f", 1.2),
    ball(-0.11, 0.8, -0.05, 0.15, "#57b56f", 1.2),
  ],
  counter: () => kitchen(2.4),
  counterShort: () => kitchen(1.6),
  fridge: () => [
    soft(0, 0, 0, 0.6, 1.8, 0.62, WHITE, 0.04),
    block(0, 1.15, 0.315, 0.56, 0.015, 0.01, STEEL),
    block(-0.22, 1.25, 0.33, 0.03, 0.3, 0.03, STEEL),
    block(-0.22, 0.7, 0.33, 0.03, 0.35, 0.03, STEEL),
  ],
  island: () => [block(0, 0, 0, 1.5, 0.86, 0.7, COBALT), block(0, 0.86, 0, 1.6, 0.05, 0.8, WHITE), tube(0.4, 0.91, 0, 0.12, 0.1, YELLOW, 0.17)],
  shower: () => [
    block(0, 0, 0, 0.85, 0.08, 0.85, WHITE),
    block(0, 0.08, -0.4, 0.85, 1.9, 0.03, "#9fd2ff"),
    block(-0.41, 0.08, 0, 0.03, 1.9, 0.85, "#9fd2ff"),
    tube(0, 0.9, -0.36, 0.015, 1.05, STEEL),
    tube(0, 1.92, -0.24, 0.1, 0.03, STEEL),
  ],
  bath: () => [soft(0, 0, 0, 1.7, 0.55, 0.75, WHITE, 0.1), soft(0, 0.5, 0, 1.45, 0.07, 0.52, "#8fd0ff", 0.03)],
  toilet: () => [soft(0, 0.35, -0.25, 0.4, 0.42, 0.18, WHITE, 0.04), soft(0, 0, 0.05, 0.3, 0.36, 0.44, WHITE), soft(0, 0.36, 0.06, 0.38, 0.06, 0.5, "#eef4fa", 0.03)],
  sink: () => [
    block(0, 0, 0, 0.55, 0.75, 0.4, MINT),
    soft(0, 0.75, 0, 0.6, 0.12, 0.45, WHITE, 0.04),
    tube(0, 0.87, -0.15, 0.02, 0.15, STEEL),
    block(0, 1.15, -0.2, 0.5, 0.65, 0.02, "#cfe8ff"),
  ],
  washer: () => [soft(0, 0, 0, 0.6, 0.85, 0.58, WHITE, 0.03), paint(new THREE.CylinderGeometry(0.19, 0.19, 0.03, 20).rotateX(Math.PI / 2).translate(0, 0.42, 0.3), INK)],
  ball: () => [ball(0, 0.16, 0, 0.16, YELLOW)],
  treadmill: () => [
    block(0, 0.05, 0.1, 0.7, 0.13, 1.4, INK),
    block(-0.32, 0.15, -0.55, 0.05, 1.05, 0.05, STEEL),
    block(0.32, 0.15, -0.55, 0.05, 1.05, 0.05, STEEL),
    block(0, 1.15, -0.55, 0.7, 0.2, 0.08, CORAL),
  ],
  pool: () => [
    block(0, 0.62, 0, 1.5, 0.18, 2.7, WOOD),
    block(0, 0.76, 0, 1.3, 0.05, 2.5, "#1f9a6a"),
    ...legs(1.3, 2.4, 0.62, DARK),
    ball(-0.2, 0.84, 0.5, 0.05, WHITE),
    ball(0.1, 0.84, -0.6, 0.05, CORAL),
    ball(0.2, 0.84, -0.75, 0.05, YELLOW),
    ball(0, 0.84, -0.75, 0.05, COBALT),
  ],
  person: () => [
    block(-0.09, 0, 0, 0.13, 0.8, 0.15, "#28407e"),
    block(0.09, 0, 0, 0.13, 0.8, 0.15, "#28407e"),
    soft(0, 0.76, 0, 0.42, 0.62, 0.24, YELLOW, 0.08),
    soft(-0.27, 0.8, 0, 0.11, 0.54, 0.13, YELLOW, 0.05),
    soft(0.27, 0.8, 0, 0.11, 0.54, 0.13, YELLOW, 0.05),
    ball(0, 1.54, 0, 0.16, "#d79a72", 1.1),
    ball(0, 1.62, -0.03, 0.165, "#3b2418", 0.85),
  ],
  cat: () => [
    soft(0, 0.1, 0, 0.14, 0.17, 0.36, INK, 0.06),
    ball(0, 0.3, 0.2, 0.09, INK),
    block(-0.05, 0.36, 0.2, 0.04, 0.06, 0.03, INK),
    block(0.05, 0.36, 0.2, 0.04, 0.06, 0.03, INK),
    block(0, 0.2, -0.2, 0.035, 0.28, 0.035, INK),
    ...legs(0.16, 0.34, 0.12, INK),
  ],
} satisfies Record<Piece | "person" | "cat", () => THREE.BufferGeometry[]>;
function kitchen(w: number): THREE.BufferGeometry[] {
  return [
    block(0, 0, 0, w, 0.86, 0.58, WHITE),
    block(0, 0.86, 0, w, 0.04, 0.62, DARK),
    block(0, 1.5, -0.15, w, 0.6, 0.3, MINT),
    block(w / 2 - 0.4, 0.9, 0, 0.55, 0.015, 0.48, INK),
    block(w / 2 - 0.4, 0.12, 0.295, 0.5, 0.5, 0.01, INK),
    block(-w / 2 + 0.45, 0.9, 0, 0.5, 0.01, 0.38, STEEL),
    tube(-w / 2 + 0.45, 0.9, -0.22, 0.02, 0.25, STEEL),
    tube(w / 2 - 0.5, 0.915, 0.05, 0.11, 0.13, CORAL),
  ];
}

const ready = new Map<keyof typeof MAKE, THREE.BufferGeometry>();
export function piece(name: keyof typeof MAKE): THREE.BufferGeometry {
  let geometry = ready.get(name);
  if (!geometry) {
    geometry = merge(MAKE[name]());
    ready.set(name, geometry);
  }
  return geometry;
}
