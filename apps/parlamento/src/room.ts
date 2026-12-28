import * as THREE from "three";
import { BLOCKS, FIRST_ROW, ROW_DEPTH, ROWS, blockArc, rowHeight, rowRadius } from "./layout.ts";

/** The chamber as a model on a table: benches in dark wood, a carpet, and an arcade of pale stone behind them. */

export const BACKDROP = "#4b1522";
const WOOD = "#7a4526";
const WOOD_TOP = "#a8683c";
const LEATHER = "#5a2a1c";
const STONE = "#e9dfd0";
const CARPET = "#7d2232";
const WALL = 15.7;

/** A curved slab: part of a ring, from one height to another. Angles run from the middle of the room, left to right. */
const slab = (inner: number, outer: number, low: number, high: number, from: number, to: number): THREE.BufferGeometry => {
  const steps = Math.max(2, Math.ceil((to - from) / 0.045));
  const positions: number[] = [];
  const at = (radius: number, height: number, angle: number): [number, number, number] => [radius * Math.sin(angle), height, -radius * Math.cos(angle)];
  type Corner = [number, number, number];
  const face = (a: Corner, b: Corner, c: Corner, d: Corner): void => {
    positions.push(...a, ...b, ...c, ...a, ...c, ...d);
  };
  for (let step = 0; step < steps; step += 1) {
    const a = from + ((to - from) * step) / steps;
    const b = from + ((to - from) * (step + 1)) / steps;
    face(at(inner, high, a), at(inner, high, b), at(outer, high, b), at(outer, high, a));
    face(at(inner, low, a), at(inner, low, b), at(inner, high, b), at(inner, high, a));
    face(at(outer, low, b), at(outer, low, a), at(outer, high, a), at(outer, high, b));
  }
  face(at(outer, low, from), at(inner, low, from), at(inner, high, from), at(outer, high, from));
  face(at(inner, low, to), at(outer, low, to), at(outer, high, to), at(inner, high, to));
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return geometry;
};

const merge = (parts: THREE.BufferGeometry[]): THREE.BufferGeometry => {
  const positions: number[] = [];
  const normals: number[] = [];
  for (const part of parts) {
    const flat = part.index ? part.toNonIndexed() : part;
    positions.push(...flat.getAttribute("position").array);
    normals.push(...flat.getAttribute("normal").array);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  return geometry;
};

const solid = (geometry: THREE.BufferGeometry, colour: string, roughness = 0.8): THREE.Mesh => {
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: colour, roughness }));
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
};

/** The open floor: pale marble in twenty-four leaves, with a darker border. */
const marble = (): THREE.CanvasTexture => {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 1024;
  const context = canvas.getContext("2d");
  if (context) {
    const disc = (radius: number, colour: string): void => {
      context.fillStyle = colour;
      context.beginPath();
      context.arc(512, 512, radius, 0, Math.PI * 2);
      context.fill();
    };
    disc(512, "#b98f74");
    disc(484, "#e6d9c6");
    for (let leaf = 0; leaf < 24; leaf += 2) {
      context.fillStyle = "#dbcab4";
      context.beginPath();
      context.moveTo(512, 512);
      context.arc(512, 512, 484, (leaf * Math.PI) / 12, ((leaf + 1) * Math.PI) / 12);
      context.fill();
    }
    context.lineWidth = 5;
    context.strokeStyle = "#b98f74";
    context.beginPath();
    context.arc(512, 512, 462, 0, Math.PI * 2);
    context.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
};

const HALF = (90 * Math.PI) / 180;

const benches = (): THREE.Group => {
  const group = new THREE.Group();
  const steps: THREE.BufferGeometry[] = [];
  const runners: THREE.BufferGeometry[] = [];
  const fronts: THREE.BufferGeometry[] = [];
  const tops: THREE.BufferGeometry[] = [];
  const backs: THREE.BufferGeometry[] = [];
  ROWS.forEach((_, row) => {
    const radius = rowRadius(row);
    const height = rowHeight(row);
    const inner = radius - ROW_DEPTH * 0.62;
    const outer = row === ROWS.length - 1 ? WALL - 0.2 : inner + ROW_DEPTH;
    steps.push(slab(inner, outer, 0, height, -HALF, HALF));
    // The aisles are carpeted, one flight between each pair of blocks.
    for (let block = 1; block < BLOCKS; block += 1) {
      const from = blockArc(block - 1, radius).to + 0.1 / radius;
      const to = blockArc(block, radius).from - 0.1 / radius;
      runners.push(slab(inner - 0.012, outer, 0, height + 0.012, from, to));
    }
    for (let block = 0; block < BLOCKS; block += 1) {
      const { from, to } = blockArc(block, radius);
      fronts.push(slab(inner + 0.06, inner + 0.13, height, height + 0.5, from, to));
      tops.push(slab(inner + 0.02, inner + 0.36, height + 0.5, height + 0.56, from, to));
      backs.push(slab(radius + 0.3, radius + 0.37, height, height + 0.52, from, to));
    }
  });
  group.add(solid(merge(steps), WOOD), solid(merge(runners), CARPET, 1), solid(merge(fronts), "#8b5230"), solid(merge(tops), WOOD_TOP, 0.55), solid(merge(backs), LEATHER, 0.6));
  return group;
};

const BAYS = 15;

const arcade = (): THREE.Group => {
  const group = new THREE.Group();
  const width = 2 * WALL * Math.sin(HALF / BAYS) + 0.01;
  const base = 3.1;
  const height = 7.4;
  // oxlint-disable-next-line anti-slop/no-shape-in-symbol-names -- three.js calls an outline with holes a Shape.
  const bay = new THREE.Shape();
  bay
    .moveTo(-width / 2, 0)
    .lineTo(width / 2, 0)
    .lineTo(width / 2, height)
    .lineTo(-width / 2, height)
    .closePath();
  const half = width * 0.3;
  const spring = base + 2.1;
  const opening = new THREE.Path();
  opening
    .moveTo(-half, base + 0.5)
    .lineTo(-half, spring)
    .absarc(0, spring, half, Math.PI, 0, true)
    .lineTo(half, base + 0.5)
    .closePath();
  bay.holes.push(opening);
  const wall = new THREE.ExtrudeGeometry(bay, { depth: 0.35, bevelEnabled: false, curveSegments: 14 });
  const column = new THREE.CylinderGeometry(0.17, 0.2, 3.3, 14);
  const cap = new THREE.BoxGeometry(0.56, 0.2, 0.5);
  const parts: THREE.BufferGeometry[] = [];
  const place = (geometry: THREE.BufferGeometry, radius: number, angle: number, y: number): void => {
    const turned = geometry.clone();
    turned.applyMatrix4(new THREE.Matrix4().makeRotationY(-angle).setPosition(radius * Math.sin(angle), y, -radius * Math.cos(angle)));
    parts.push(turned);
  };
  const flat = WALL * Math.cos(HALF / BAYS);
  for (let index = 0; index < BAYS; index += 1) {
    place(wall, flat + 0.35, -HALF + ((index + 0.5) * 2 * HALF) / BAYS, 0);
  }
  for (let index = 0; index <= BAYS; index += 1) {
    const angle = -HALF + (index * 2 * HALF) / BAYS;
    place(column, WALL - 0.22, angle, base + 2.1);
    place(cap, WALL - 0.22, angle, base + 3.82);
    place(cap, WALL - 0.22, angle, base + 0.4);
  }
  parts.push(
    slab(WALL - 0.5, WALL + 0.5, height - 0.12, height + 0.2, -HALF, HALF),
    slab(WALL - 0.68, WALL + 0.5, height + 0.2, height + 0.42, -HALF, HALF),
    slab(WALL - 0.42, WALL + 0.4, base + 0.2, base + 0.36, -HALF, HALF),
  );
  group.add(solid(merge(parts), STONE, 0.9), solid(slab(WALL + 0.45, WALL + 0.6, 0, height, -HALF, HALF), "#8a2436", 1));
  return group;
};

export interface Room {
  /** Sinks through the floor to leave it clear. */
  hall: THREE.Group;
  /** How near is near, drawn on the open floor. */
  rings: THREE.Group;
  floor: THREE.Group;
}

export const buildRoom = (): Room => {
  const hall = new THREE.Group();
  hall.add(benches(), arcade());

  const floor = new THREE.Group();
  const table = solid(new THREE.CylinderGeometry(WALL + 0.9, WALL + 1.1, 0.7, 128), WOOD);
  table.position.y = -0.36;
  const stone = new THREE.Mesh(new THREE.CircleGeometry(WALL + 0.62, 128).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: marble(), roughness: 0.85 }));
  stone.receiveShadow = true;
  const carpet = solid(new THREE.CylinderGeometry(FIRST_ROW - 1.05, FIRST_ROW - 1.05, 0.03, 96), CARPET, 1);
  floor.add(table, stone);
  hall.add(carpet);

  const rings = new THREE.Group();
  return { hall, rings, floor };
};
