import * as THREE from "three";
import type { Random } from "../random.ts";
import { Bag, C, frame, GEO, mix, R, solid, type Solid, wob } from "./parts.ts";
import { terrain, type Zone } from "./terrain.ts";

export type Triple = [number, number, number];
/** A line on the ground of one stop, as x along the road and z away from it. */
export type Line = [x: number, z: number][];

/** Where a solid goes, how it is turned and how large it is. */
export interface Spot {
  x?: number;
  z?: number;
  /** Height above the ground. */
  y?: number;
  /** The height of the ground itself, where it should be level and not follow the terrain. */
  g?: number;
  rx?: number;
  ry?: number;
  rz?: number;
  /** Moved after it is turned. */
  lx?: number;
  ly?: number;
  lz?: number;
  s?: number | Triple;
  /** Lighter or darker than its colour. */
  sh?: number;
  /** A window, which lights up at night. */
  win?: boolean;
}
/** Puts a solid on the ground of one stop. */
export type Put = (geometry: Solid | THREE.BufferGeometry, colour: THREE.ColorRepresentation, spot?: Spot) => void;

interface House {
  w?: number;
  d?: number;
  h?: number;
  ry?: number;
  g?: number;
  wall?: THREE.ColorRepresentation;
  roof?: number;
  trim?: number;
  chimney?: boolean;
}

/** A bicycle, with or without someone on it. The car carries one too. */
export function addBike(b: Bag, at: Triple = [0, 0, 0], k = 1, rider = false): void {
  const add = (g: THREE.BufferGeometry, m: THREE.Matrix4, c: number): void =>
      b.add(
        g,
        new THREE.Matrix4()
          .makeTranslation(...at)
          .multiply(new THREE.Matrix4().makeScale(k, k, k))
          .multiply(m),
        c,
      ),
    wheel = new THREE.TorusGeometry(0.17, 0.028, 5, 14).toNonIndexed(),
    bar = (x0: number, y0: number, x1: number, y1: number, c: number): void => {
      const L = Math.hypot(x1 - x0, y1 - y0);
      add(
        GEO.box,
        new THREE.Matrix4()
          .makeRotationZ(Math.atan2(y1 - y0, x1 - x0) - Math.PI / 2)
          .setPosition(x0, y0, 0)
          .multiply(new THREE.Matrix4().makeScale(0.04, L, 0.04)),
        c,
      );
    };
  for (const x of [-0.24, 0.24]) add(wheel, new THREE.Matrix4().makeTranslation(x, 0.18, 0), C.dark);
  bar(-0.24, 0.18, -0.08, 0.42, C.teal);
  bar(-0.08, 0.42, 0.16, 0.42, C.teal);
  bar(0.24, 0.18, 0.15, 0.5, C.teal);
  bar(0, 0.18, 0.16, 0.42, C.teal);
  bar(0, 0.18, -0.09, 0.48, C.teal);
  if (rider) {
    bar(-0.08, 0.5, 0.05, 0.74, C.yellow);
    add(GEO.ball, new THREE.Matrix4().makeScale(0.16, 0.2, 0.15).setPosition(0, 0.64, 0), C.yellow);
    add(GEO.ball, new THREE.Matrix4().makeScale(0.17, 0.17, 0.17).setPosition(0.1, 0.86, 0), 0xe9b48c);
    add(GEO.dome, new THREE.Matrix4().makeScale(0.21, 0.2, 0.2).setPosition(0.1, 0.88, 0), C.red);
    bar(0.04, 0.7, 0.16, 0.52, C.yellow);
    bar(-0.06, 0.5, 0.06, 0.24, C.blue);
  }
}

/** The things the stops are made of, and what moves among them. */
export class Pieces {
  readonly world = new THREE.Group();
  /** Called at every frame with the seconds gone by. */
  readonly moves: ((time: number) => void)[] = [];
  /** The angle each stop takes. */
  protected readonly step: number;

  constructor(protected readonly zones: readonly Zone[]) {
    this.step = (Math.PI * 2) / zones.length;
  }

  /** The height of the ground. */
  protected h(t: number, z: number): number {
    const f = z / R,
      x = Math.sin(t) * Math.cos(f) * R,
      y = Math.cos(t) * Math.cos(f) * R;
    let tt = t % (Math.PI * 2);
    if (tt < -this.step / 2) tt += Math.PI * 2;
    return terrain(this.zones, tt, z, wob(x * 0.7, y * 0.7, Math.sin(f) * R * 0.7))[0];
  }

  tree(put: Put, x: number, z: number, rnd: Random, kind: number, s: number): void {
    const o = (e: Spot): Spot => ({ x, z, ...e });
    if (kind < 0.3) {
      put("cyl", C.trunk, o({ s: [0.09 * s, 0.75 * s, 0.09 * s] }));
      put("ball", C.pine, o({ y: 0.92 * s, s: [1.1 * s, 0.5 * s, 1.1 * s], sh: rnd() * 0.05 }));
    } else if (kind < 0.55) {
      put("cyl", C.cork, o({ s: [0.16 * s, 0.42 * s, 0.16 * s] }));
      put("ball", C.oak, o({ y: 0.68 * s, s: [0.85 * s, 0.68 * s, 0.85 * s], sh: rnd() * 0.05 }));
      put("ball", C.oak, o({ y: 0.6 * s, lx: 0.28 * s, s: 0.5 * s, sh: 0.04 }));
    } else if (kind < 0.75) put("cone", C.cypress, o({ s: [0.36 * s, 1.35 * s, 0.36 * s], sh: rnd() * 0.05 }));
    else {
      put("cyl", C.trunk, o({ s: [0.1 * s, 0.3 * s, 0.1 * s] }));
      put("cone", C.pine, o({ y: 0.22 * s, s: [0.85 * s, 0.7 * s, 0.85 * s] }));
      put("cone", C.pine, o({ y: 0.6 * s, s: [0.6 * s, 0.6 * s, 0.6 * s], sh: 0.05 }));
    }
  }
  sheep(put: Put, x: number, z: number, rnd: Random): void {
    const ry = rnd() * 6;
    put("ball", C.white, { x, z, y: 0.2, ry, s: [0.36, 0.26, 0.26] });
    put("ball", C.dark, { x, z, y: 0.24, ry, lx: 0.2, s: 0.13 });
  }
  person(put: Put, x: number, z: number, color: number, o: Spot = {}, legs: number = C.blue): void {
    put("cyl", legs, { x, z, ...o, s: [0.1, 0.18, 0.09] });
    put("cyl", color, { x, z, ...o, y: (o.y || 0) + 0.17, s: [0.14, 0.2, 0.12] });
    put("ball", 0xe9b48c, { x, z, ...o, y: (o.y || 0) + 0.45, s: 0.14 });
    put("ball", 0x4a2f22, { x, z, ...o, y: (o.y || 0) + 0.49, lz: -0.02, s: [0.14, 0.09, 0.14] });
  }
  house(put: Put, x: number, z: number, o: House = {}): void {
    const { w = 0.8, d = 0.7, h = 0.55, ry = 0, wall = C.wall, roof = C.roof, trim, g } = o,
      q = { x, z, ry, g };
    put("box", wall, { ...q, y: -0.25, s: [w, h + 0.25, d] });
    put("gable", roof, { ...q, y: h, s: [w * 1.12, 0.32 * (d / 0.7), d * 1.18] });
    if (trim) put("box", trim, { ...q, y: -0.02, s: [w * 1.02, 0.12, d * 1.02] });
    put("box", trim || C.trunk, { ...q, lz: d / 2, s: [0.14, 0.26, 0.03] });
    for (const s of [-1, 1]) if (w > 0.55) put("box", 0, { ...q, win: true, lx: s * w * 0.31, lz: d / 2, ly: h * 0.48, s: [0.13, 0.15, 0.03] });
    if (o.chimney) put("box", C.white, { ...q, lx: w * 0.3, y: h + 0.1, s: [0.12, 0.34, 0.12] });
  }
  church(put: Put, x: number, z: number, wall: number, roof: number, trim: number): void {
    this.house(put, x, z, { w: 0.8, d: 1.2, h: 0.7, wall, roof, ry: Math.PI / 2 });
    put("box", wall, { x, z: z + 0.42, lx: -0.62, s: [0.36, 1.35, 0.36] });
    put("pyr", trim, { x, z: z + 0.42, lx: -0.62, y: 1.35, s: [0.38, 0.4, 0.38] });
    put("box", 0, { win: true, x, z: z + 0.42, lx: -0.62, y: 0.95, lz: 0.18, s: [0.13, 0.2, 0.03] });
    put("cyl", trim, { x, z: z + 0.42, lx: -0.62, y: 1.72, s: [0.03, 0.22, 0.03] });
  }
  mill(put: Put, half: number, z: number, i: number): void {
    put("cyl", C.white, { x: half, z, s: [0.85, 1.05, 0.85] });
    put("cyl", C.blue, { x: half, z, s: [0.88, 0.16, 0.88] });
    put("cone", C.slate, { x: half, z, y: 1.05, s: [1, 0.5, 1] });
    const sails = new Bag();
    for (let k = 0; k < 4; k++) {
      const m = new THREE.Matrix4().makeRotationZ((k * Math.PI) / 2);
      sails.add(GEO.box, m.clone().multiply(new THREE.Matrix4().makeScale(0.03, 0.85, 0.03)), C.trunk);
      sails.add(GEO.pyr, m.clone().multiply(new THREE.Matrix4().makeScale(0.4, 0.68, 0.02).setPosition(0.17, 0.16, 0)), C.white);
    }
    this.moving(sails.mesh(solid), i, half, z, 1.02, (m, t) => (m.rotation.z = -t * 0.7), 0.5);
  }
  /** Adds something that moves, standing at a place of stop `i`. */
  moving<Thing extends THREE.Object3D>(m: Thing, i: number, x: number, z: number, y: number, fn: (thing: Thing, time: number) => void, front = 0): THREE.Group {
    const g = new THREE.Group(),
      t = i * this.step + x / R;
    frame(t, z, this.h(t, z)).decompose(g.position, g.quaternion, g.scale);
    m.position.set(0, y, front);
    g.add(m);
    this.world.add(g);
    this.moves.push((time) => fn(m, time));
    return g;
  }
  umbrella(put: Put, x: number, z: number, color: number, open: boolean, rnd: Random): void {
    const rz = (rnd() - 0.5) * 0.3;
    put("cyl", C.white, { x, z, rz, s: [0.035, 0.8, 0.035] });
    if (!open) {
      put("cone", color, { x, z, rz, y: 0.3, s: [0.12, 0.55, 0.12] });
      return;
    }
    const seg = 8;
    for (let k = 0; k < seg; k++) {
      const g = new THREE.ConeGeometry(0.48, 0.26, 1, 1, true, (k / seg) * Math.PI * 2, (Math.PI * 2) / seg).translate(0, 0.79, 0).toNonIndexed();
      put(g, k % 2 ? C.white : color, { x, z, rz });
    }
    put("box", [C.teal, C.yellow, C.pink, C.blue][Math.floor(rnd() * 4)], { x: x + 0.3, z: z + 0.2, y: 0, ry: rnd(), s: [0.26, 0.03, 0.56] });
  }
  palmless() {}

  kite(i: number): void {
    const k = new Bag(),
      m = new THREE.Matrix4();
    k.add(GEO.pyr, m.makeScale(0.6, 0.4, 0.03), C.red);
    k.add(GEO.pyr, new THREE.Matrix4().makeScale(0.6, -0.7, 0.03), C.yellow);
    for (let j = 1; j < 5; j++) k.add(GEO.box, new THREE.Matrix4().makeScale(0.14, 0.07, 0.02).setPosition(Math.sin(j) * 0.07, -0.7 - j * 0.2, 0), j % 2 ? C.teal : C.pink);
    this.moving(k.mesh(solid), i, -0.4, -0.9, 2.5, (o, t) => {
      o.position.x = Math.sin(t * 0.7) * 0.35;
      o.position.y = 2.4 + Math.sin(t * 1.1) * 0.2;
      o.rotation.z = Math.sin(t * 1.3) * 0.3;
    });
  }
  boat(i: number, x: number, z: number, color: number): void {
    const b = new Bag(),
      put = (g: Solid, s: Triple, p: Triple, c: number, r = 0): void =>
        b.add(
          GEO[g],
          new THREE.Matrix4()
            .makeRotationZ(r)
            .multiply(new THREE.Matrix4().makeScale(...s))
            .setPosition(...p),
          c,
        );
    put("box", [0.75, 0.16, 0.3], [0, 0, 0], color);
    put("pyr", [0.3, 0.3, 0.16], [0.36, 0.08, 0], color, -Math.PI / 2);
    put("box", [0.76, 0.04, 0.31], [0, 0.15, 0], C.white);
    put("cyl", [0.03, 0.9, 0.03], [0, 0.15, 0], C.trunk);
    put("pyr", [0.55, 0.75, 0.02], [0.04, 0.24, 0], C.white);
    const g = this.moving(b.mesh(solid), i, x, z, 0, (o, t) => {
      o.rotation.z = Math.sin(t * 1.2 + x) * 0.09;
      o.position.y = Math.sin(t * 1.4 + x) * 0.04;
    });
    const f = frame(i * this.step + x / R, z, -0.17);
    f.decompose(g.position, g.quaternion, g.scale);
  }
  gulls(i: number): void {
    for (let k = 0; k < 3; k++) {
      const g = new THREE.Group(),
        geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, -0.06, 0, 0, 0.08, 0.34, 0.06, 0], 3));
      geo.computeVertexNormals();
      const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: 2 }),
        a = new THREE.Mesh(geo, mat),
        b = new THREE.Mesh(geo, mat);
      b.scale.x = -1;
      g.add(a, b);
      this.moving(g, i, k - 1, -2.6, 2, (o, t) => {
        const s = t * 0.35 + k * 2.1;
        o.position.set(Math.sin(s) * (1.4 + k * 0.4), 1.9 + k * 0.35, Math.cos(s) * 1.1);
        o.rotation.y = s + 1.57;
        a.rotation.z = Math.sin(t * 6 + k) * 0.45;
        b.rotation.z = -a.rotation.z;
      });
    }
  }
  trail(put: Put, z: Zone, i: number, rnd: Random, color: number): Line {
    // The real line, with north at the back.
    const g = z.g ?? [0, 0, 1, 1],
      pts: Line = [];
    let X = g[0],
      Y = g[1];
    pts.push([X, Y]);
    for (let k = 2; k < g.length; k += 2) {
      X += g[k];
      Y += g[k + 1];
      pts.push([X, Y]);
    }
    const cos = Math.cos(((z.a ?? 39.5) * Math.PI) / 180),
      xs = pts.map((p) => p[0] * cos),
      ys = pts.map((p) => p[1]),
      x0 = Math.min(...xs),
      x1 = Math.max(...xs),
      y0 = Math.min(...ys),
      y1 = Math.max(...ys),
      s = Math.min(6 / (x1 - x0 || 1), 4.4 / (y1 - y0 || 1));
    const line: Line = pts.map((p) => [(p[0] * cos - (x0 + x1) / 2) * s, -2.35 - (p[1] - (y0 + y1) / 2) * s]),
      fine: Line = [];
    line.forEach((p, k) => {
      if (k === 0) {
        fine.push(p);
        return;
      }
      const q = line[k - 1],
        n = Math.max(1, Math.ceil(Math.hypot(p[0] - q[0], p[1] - q[1]) / 0.14));
      for (let j = 1; j <= n; j++) fine.push([mix(q[0], p[0], j / n), mix(q[1], p[1], j / n)]);
    });
    const P = fine.map(([x, zz]) => {
      const t = i * this.step + x / R;
      return new THREE.Vector3().setFromMatrixPosition(frame(t, zz, this.h(t, zz) + 0.09));
    });
    if (P.length > 2) {
      const c = new THREE.CatmullRomCurve3(P),
        n = Math.min(500, P.length * 2),
        m = new THREE.Mesh(new THREE.TubeGeometry(c, n, 0.065, 5), new THREE.MeshLambertMaterial({ color, emissive: color, emissiveIntensity: 0.35 }));
      m.castShadow = true;
      this.world.add(m);
    }
    [fine[0], fine[fine.length - 1]].forEach(([x, zz], k) => {
      put("cyl", C.white, { x, z: zz, s: [0.05, 0.75, 0.05] });
      put("box", k ? C.yellow : C.red, { x, z: zz, lx: 0.19, y: 0.5, s: [0.36, 0.24, 0.03] });
    });
    const near = (x: number, zz: number): boolean => fine.some((p) => Math.hypot(p[0] - x, p[1] - zz) < 0.42);
    for (let k = 0; k < 46; k++) {
      const x = -4.4 + rnd() * 8.8,
        zz = 0.4 - rnd() * 6;
      if (!near(x, zz)) this.tree(put, x, zz, rnd, rnd(), 0.5 + rnd() * 0.35);
    }
    for (let k = 0; k < 12; k++) {
      const x = -4 + rnd() * 8,
        zz = -1 - rnd() * 5;
      if (!near(x, zz)) put("rock", C.rock, { x, z: zz, y: 0.05, ry: rnd() * 6, s: 0.2 + rnd() * 0.3 });
    }
    return fine;
  }
  walker(fine: Line, i: number, bag: Bag, speed: number): void {
    const g = new THREE.Group(),
      body = bag.mesh(solid);
    g.add(body);
    this.world.add(g);
    const q = new THREE.Quaternion(),
      p = new THREE.Vector3(),
      s = new THREE.Vector3(),
      n = fine.length - 1;
    this.moves.push((t) => {
      const u = (((t * speed) % (n * 2)) + n * 2) % (n * 2),
        v = u > n ? n * 2 - u : u,
        k = Math.min(n - 1, Math.floor(v)),
        f = v - k,
        x = mix(fine[k][0], fine[k + 1][0], f),
        z = mix(fine[k][1], fine[k + 1][1], f),
        tt = i * this.step + x / R;
      frame(tt, z, this.h(tt, z) + 0.1 + Math.abs(Math.sin(t * 7)) * 0.03).decompose(p, q, s);
      g.position.copy(p);
      g.quaternion.copy(q);
      body.scale.x = (fine[k + 1][0] - fine[k][0]) * (u > n ? -1 : 1) < 0 ? -1 : 1;
    });
  }
  tower(put: Put, x: number, z: number, w: number, h: number, color: number): void {
    put("cyl", color, { x, z, y: -0.4, s: [w, h + 0.4, w] });
    put("cyl", color, { x, z, y: h - 0.12, s: [w * 1.18, 0.14, w * 1.18], sh: 0.03 });
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * Math.PI * 2;
      put("box", color, { x, z, lx: Math.cos(a) * w * 0.5, lz: Math.sin(a) * w * 0.5, y: h, s: [0.16 * w + 0.04, 0.2, 0.16 * w + 0.04] });
    }
    put("box", 0, { win: true, x, z, y: h * 0.55, lz: w * 0.49, s: [0.1, 0.24, 0.04] });
  }
  smoke(i: number, x: number, z: number, y: number, big = 1): void {
    const mat = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x777777, transparent: true, opacity: 0.6, flatShading: true });
    for (let k = 0; k < 4; k++) {
      const m = new THREE.Mesh(GEO.ball, mat.clone());
      m.userData["keep"] = true;
      this.moving(m, i, x, z, y, (o, t) => {
        const u = (t * 0.22 + k / 4) % 1;
        o.position.set(Math.sin(u * 4 + k) * 0.12 * big + u * 0.2, y + u * 1.1 * big, 0);
        o.scale.setScalar((0.12 + u * 0.4) * big);
        o.material.opacity = 0.55 * (1 - u);
      });
    }
  }
  plaza(put: Put, w: number, d: number, z0: number): void {
    const n = 15,
      m = 10;
    for (let a = 0; a < n; a++)
      for (let b = 0; b < m; b++) {
        const x = (a / (n - 1) - 0.5) * w,
          zz = z0 - (b / (m - 1)) * d;
        put("box", Math.sin(a * 1.05 + Math.sin(b * 0.9) * 1.7) > 0.25 ? 0x4f5159 : 0xf1ebde, { x, z: zz, y: 0.0, g: 0.05, s: [w / n + 0.02, 0.05, d / m + 0.03] });
      }
  }
}
