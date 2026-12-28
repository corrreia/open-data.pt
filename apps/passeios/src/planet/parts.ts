import * as THREE from "three";
// oxlint-disable-next-line anti-slop/no-shape-in-symbol-names -- This is three.js's own name for a flat outline.
import { Shape as Outline } from "three";

/** The planet's radius. A person is about 0.6 tall. */
export const R = 8;
/** How far from the middle line the road runs. */
export const ROAD = 1.7;
export const C = {
  grass: 0x8fb658,
  grass2: 0xa6c464,
  rock: 0x9a8f84,
  dark: 0x5c5450,
  snow: 0xf7f8f4,
  sand: 0xf3dba0,
  wet: 0xd9b978,
  asphalt: 0x55565e,
  white: 0xfffaf0,
  wall: 0xfff6e4,
  roof: 0xd8653a,
  roof2: 0xc4502e,
  blue: 0x2467b8,
  trunk: 0x7a5238,
  cork: 0xa3502f,
  pine: 0x3d7d4c,
  oak: 0x5f8f43,
  cypress: 0x2f6446,
  red: 0xe8452f,
  yellow: 0xffc53d,
  pink: 0xf08a9b,
  teal: 0x1f9aa5,
  slate: 0x4a4b55,
  schist: 0x80634b,
  granite: 0xb3aca0,
  gold: 0xe9d3a2,
};
export const clamp = (v: number, a = 0, b = 1): number => Math.min(b, Math.max(a, v));
export const smooth = (a: number, b: number, v: number): number => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
/** The lie of the land, between about -1.5 and 1.5. */
export const wob = (x: number, y: number, z: number): number =>
  Math.sin(x * 1.7 + 1.3) * Math.sin(y * 1.9 + 0.4) * Math.sin(z * 1.6 + 2.1) + 0.5 * Math.sin(x * 3.9 + z * 2.2) * Math.sin(y * 3.4 - z);

/** Everything is made of these, one unit across and standing on the ground. */
const SOLIDS = {
  box: new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0),
  cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 10).translate(0, 0.5, 0),
  cone: new THREE.ConeGeometry(0.5, 1, 9).translate(0, 0.5, 0),
  pyr: new THREE.ConeGeometry(0.7071, 1, 4).rotateY(Math.PI / 4).translate(0, 0.5, 0),
  ball: new THREE.IcosahedronGeometry(0.5, 1),
  rock: new THREE.IcosahedronGeometry(0.5, 0),
  dome: new THREE.SphereGeometry(0.5, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2),
  disc: new THREE.CylinderGeometry(0.5, 0.5, 0.06, 20),
  // A pitched roof, with its ridge along x.
  gable: (() => {
    const s = new Outline(
      [
        [-0.5, 0],
        [0.5, 0],
        [0, 1],
      ].map(([x, y]) => new THREE.Vector2(x, y)),
    );
    return new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }).translate(0, 0, -0.5).rotateY(Math.PI / 2);
  })(),
};
export type Solid = keyof typeof SOLIDS;
const loose = (geometry: THREE.BufferGeometry): THREE.BufferGeometry => (geometry.index ? geometry.toNonIndexed() : geometry);
export const GEO = {
  box: loose(SOLIDS.box),
  cyl: loose(SOLIDS.cyl),
  cone: loose(SOLIDS.cone),
  pyr: loose(SOLIDS.pyr),
  ball: loose(SOLIDS.ball),
  rock: loose(SOLIDS.rock),
  dome: loose(SOLIDS.dome),
  disc: loose(SOLIDS.disc),
  gable: loose(SOLIDS.gable),
} satisfies Record<Solid, THREE.BufferGeometry>;

const V = new THREE.Vector3(),
  COL = new THREE.Color();
/** Where to stand at angle `t` around the planet, `z` from its middle line and `h` above it: x along the road, y up. */
export function frame(t: number, z: number, h: number): THREE.Matrix4 {
  const f = z / R,
    up = new THREE.Vector3(Math.sin(t) * Math.cos(f), Math.cos(t) * Math.cos(f), Math.sin(f));
  const e = new THREE.Vector3(Math.cos(t), -Math.sin(t), 0),
    s = new THREE.Vector3().crossVectors(e, up);
  return new THREE.Matrix4().makeBasis(e, up, s).setPosition(up.clone().multiplyScalar(R + h));
}
/** Gathers many small solids into one mesh, so that a whole planet is a handful of draw calls. */
export class Bag {
  private readonly positions: number[] = [];
  private readonly colours: number[] = [];

  get empty(): boolean {
    return this.positions.length === 0;
  }

  add(geo: THREE.BufferGeometry, m: THREE.Matrix4, color: THREE.ColorRepresentation, shade = 0): void {
    const a = geo.attributes.position;
    COL.set(color);
    if (shade) COL.offsetHSL(0, 0, shade);
    for (let i = 0; i < a.count; i++) {
      V.fromBufferAttribute(a, i).applyMatrix4(m);
      this.positions.push(V.x, V.y, V.z);
      this.colours.push(COL.r, COL.g, COL.b);
    }
  }

  mesh(mat: THREE.Material, shadow = true): THREE.Mesh {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.positions, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.colours, 3));
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat);
    m.castShadow = m.receiveShadow = shadow;
    return m;
  }
}
export const solid = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide });
export const ground = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
/** Lit at night. */
export const windows = new THREE.MeshBasicMaterial({ color: 0x31506e });
