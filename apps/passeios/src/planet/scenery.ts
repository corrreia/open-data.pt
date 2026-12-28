import * as THREE from "three";
import { type Random, seeded } from "../random.ts";
import { addBike, Pieces, type Put, type Triple } from "./pieces.ts";
import { Bag, C, clamp, frame, GEO, ground, mix, R, ROAD, smooth, solid, type Solid, windows, wob } from "./parts.ts";
import { terrain, type Zone } from "./terrain.ts";

const TURN = Math.PI * 2;
/** What each network of villages builds with: walls and roof. */
const VILLAGES = { x: [C.schist, C.slate], h: [C.granite, C.roof2], m: [C.granite, C.roof], v: [C.white, C.roof] };

/** One day's planet: a slice for each stop, with the ground, the road and what stands on it. */
export class Scenery extends Pieces {
  private readonly solids = new Bag();
  private readonly panes = new Bag();

  constructor(zones: readonly Zone[], seed: number) {
    super(zones);
    const rnd = seeded(seed);
    this.world.add(this.land(rnd));
    this.road();
    zones.forEach((zone, i) => this.stop(zone, this.at(i), i, rnd));
    this.between(rnd);
    const panes = this.panes.mesh(windows);
    panes.castShadow = panes.receiveShadow = false;
    this.world.add(this.solids.mesh(solid), panes);
  }

  dispose(): void {
    this.world.traverse((thing) => {
      if (thing instanceof THREE.Mesh && thing.userData["keep"] !== true) thing.geometry.dispose();
    });
  }

  private land(rnd: Random): THREE.Mesh {
    const ball = new THREE.IcosahedronGeometry(1, 46),
      a = ball.getAttribute("position"),
      colours = new Float32Array(a.count * 3),
      v = new THREE.Vector3(),
      colour = new THREE.Color();
    for (let i = 0; i < a.count; i += 3) {
      const corners: [height: number, colour: number][] = [];
      for (let j = 0; j < 3; j++) {
        v.fromBufferAttribute(a, i + j).normalize();
        let t = Math.atan2(v.x, v.y);
        if (t < -this.step / 2) t += TURN;
        const corner = terrain(this.zones, t, Math.asin(v.z) * R, wob(v.x * R * 0.7, v.y * R * 0.7, v.z * R * 0.7));
        corners.push(corner);
        v.multiplyScalar(R + corner[0]);
        a.setXYZ(i + j, v.x, v.y, v.z);
      }
      // A face takes the colour of its middle corner, a little off, so that the facets show.
      corners.sort((p, q) => p[0] - q[0]);
      colour.set(corners[1][1]).offsetHSL((rnd() - 0.5) * 0.012, 0, (rnd() - 0.5) * 0.035);
      for (let j = 0; j < 3; j++) colour.toArray(colours, (i + j) * 3);
    }
    ball.setAttribute("color", new THREE.BufferAttribute(colours, 3));
    ball.computeVertexNormals();
    const land = new THREE.Mesh(ball, ground);
    land.receiveShadow = land.castShadow = true;
    return land;
  }

  /** What puts things on the ground of stop `i`. */
  private at(i: number): Put {
    const turned = new THREE.Matrix4();
    return (geometry, colour, o = {}) => {
      const t = i * this.step + (o.x ?? 0) / R,
        z = o.z ?? 0,
        m = frame(t, z, (o.g ?? this.h(t, z)) - 0.02);
      m.multiply(turned.makeRotationFromEuler(new THREE.Euler(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0, "YXZ")).setPosition(0, o.y ?? 0, 0));
      m.multiply(turned.makeTranslation(o.lx ?? 0, o.ly ?? 0, o.lz ?? 0));
      const s = o.s ?? 1;
      m.multiply(Array.isArray(s) ? turned.makeScale(...s) : turned.makeScale(s, s, s));
      (o.win ? this.panes : this.solids).add(geometry instanceof THREE.BufferGeometry ? geometry : GEO[geometry], m, colour, o.sh);
    };
  }

  private road(): void {
    const pieces = 180,
      length = (TURN * R) / pieces;
    for (let i = 0; i < pieces; i++) {
      const t = (i / pieces) * TURN;
      this.solids.add(GEO.box, frame(t, ROAD, -0.05).multiply(new THREE.Matrix4().makeScale(length * 1.02, 0.09, 0.78)), C.asphalt);
      if (i % 3 === 0) this.solids.add(GEO.box, frame(t, ROAD, 0.035).multiply(new THREE.Matrix4().makeScale(length * 1.1, 0.015, 0.045)), C.white);
    }
  }

  private stop(zone: Zone, put: Put, i: number, rnd: Random): void {
    switch (zone.k) {
      case "home":
        return this.home(put, rnd);
      case "p":
        return this.beach(put, zone, i, rnd);
      case "s":
        return this.surf(put, zone, i);
      case "r":
        return this.riverBeach(put, zone, i, rnd);
      case "w":
        return this.walk(put, zone, i, rnd);
      case "b":
        return this.ride(put, zone, i, rnd);
      case "a":
        return this.village(put, zone, i, rnd);
      case "m":
        return this.museum(put, rnd);
      case "u":
        return this.monument(put, rnd);
      case "f":
        return this.shrine(put, rnd);
      case "t":
        return this.spa(put, i, rnd);
    }
  }

  /** Trees, sheep, flowers and one windmill, where one stop meets the next. */
  private between(rnd: Random): void {
    const { zones, step } = this,
      half = (step * R) / 2;
    for (let n = 0; n < 230; n++) {
      const t = rnd() * TURN,
        z = mix(-9, 9.5, rnd()),
        i = Math.round(t / step),
        x = (t - i * step) * R,
        { k } = zones[i % zones.length];
      if (Math.abs(z - ROAD) < 0.75 || (z > 0 && z < 4 && rnd() < 0.6)) continue;
      if (z < ROAD && Math.abs(x) < half * 0.72 && z > -6.5) continue;
      if ((k === "p" || k === "s") && z < 0.9) continue;
      if (this.h(t, z) < -0.05) continue;
      this.tree(this.at(i), x, z, rnd, rnd() * (k === "a" || k === "w" ? 1 : 0.8), 0.75 + rnd() * 0.5);
    }
    for (let i = 0; i < zones.length; i++) {
      const put = this.at(i);
      for (let n = 0; n < 5; n++) this.sheep(put, half - 0.6 + rnd() * 1.6, 3 + rnd() * 1.5, rnd);
      if (i === 1) this.mill(put, half, -1.2, i);
      for (let n = 0; n < 26; n++) put("ball", [C.white, C.yellow, C.pink, C.red][n % 4], { x: (rnd() - 0.5) * half * 2, z: 2.5 + rnd() * 3.4, y: 0.06, s: 0.09 });
    }
  }

  private home(put: Put, rnd: Random): void {
    this.house(put, 0, -1.0, { w: 1.6, d: 1.1, h: 0.85, trim: C.blue, chimney: true });
    this.house(put, -2.3, -1.3, { w: 1.2, d: 0.9, h: 0.75, trim: C.yellow, ry: 0.15 });
    this.house(put, 2.2, -1.2, { w: 1.1, d: 0.9, h: 1.05, trim: C.red, ry: -0.15, wall: 0xfbe3c4 });
    this.house(put, -0.9, -3, { w: 1.1, h: 1.1, wall: 0xf6d5c6, trim: C.teal });
    this.house(put, 1.2, -3.2, { w: 1, h: 0.8, trim: C.blue });
    this.house(put, -3.4, -3, { w: 1, trim: C.blue, ry: 0.3 });
    this.church(put, 3, -3.4, C.white, C.roof, C.yellow);
    for (const [x, zz] of [
      [-1.2, 0.2],
      [1.25, 0.25],
      [3.3, 0],
      [-3.5, 0],
    ])
      this.tree(put, x, zz, rnd, 0.4, 0.8);
    put("cyl", C.trunk, { x: -1.0, z: 0.75, s: [0.04, 0.5, 0.04] });
    put("box", C.red, { x: -1, z: 0.75, y: 0.46, s: [0.24, 0.16, 0.16] });
    for (let k = 0; k < 4; k++) put("box", [C.red, C.white, C.yellow, C.teal][k], { x: 1.75 + k * 0.26, z: 0.1, y: 0.36, s: [0.2, 0.26, 0.02] });
    for (const x of [1.6, 2.7]) put("cyl", C.trunk, { x, z: 0.1, s: [0.04, 0.68, 0.04] });
    put("box", C.dark, { x: 2.15, z: 0.1, y: 0.62, s: [1.1, 0.012, 0.012] });
  }
  private beach(put: Put, z: Zone, i: number, rnd: Random): void {
    const n = clamp(Math.round(Math.sqrt(z.cap || 200) / 4), 4, 15),
      cols = [C.red, C.blue, C.yellow, C.teal, C.pink];
    if (z.season) for (let k = 0; k < n; k++) this.umbrella(put, -3.2 + ((k * 2.39) % 6.4), -1.1 + ((k * 0.77) % 1.7), cols[k % 5], true, rnd);
    else {
      for (let k = 0; k < 4; k++) this.umbrella(put, 2 + k * 0.42, 0.25 - (k % 2) * 0.3, cols[k], false, rnd);
      this.person(put, -1.2, -0.5, C.yellow);
      this.person(put, -0.85, -0.55, C.teal);
      this.kite(i);
      put("ball", 0xc99355, { x: -2, z: -0.8, y: 0.1, s: [0.24, 0.14, 0.12] });
      put("ball", 0xc99355, { x: -2.13, z: -0.8, y: 0.18, s: 0.11 });
    }
    if (z.blue) {
      put("cyl", C.white, { x: 3.1, z: -0.3, s: [0.05, 1.7, 0.05] });
      const f = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.46, 6, 1), new THREE.MeshLambertMaterial({ color: 0x1567c4, side: 2 }));
      this.moving(f, i, 3.5, -0.3, 1.42, (m, t) => {
        const p = m.geometry.attributes.position;
        for (let q = 0; q < p.count; q++) p.setZ(q, Math.sin(p.getX(q) * 6 - t * 5) * 0.07 * (p.getX(q) + 0.36));
        p.needsUpdate = true;
      });
    }
    if (z.guard && z.season) {
      for (const x of [-0.25, 0.25]) put("box", C.white, { x: x + 1, z: -1, s: [0.05, 0.75, 0.4] });
      put("box", C.red, { x: 1, z: -1, y: 0.7, s: [0.65, 0.08, 0.5] });
      this.person(put, 1, -1, C.red, { y: 0.78 });
    }
    if (z.acc) for (let k = 0; k < 12; k++) put("box", 0xc79a63, { x: 0.2, z: 1.05 - k * 0.15, y: 0.02, s: [0.5, 0.03, 0.12] });
    // The beach bar.
    this.house(put, -3.6, 0.35, { w: 0.9, d: 0.55, h: 0.45, wall: C.teal, roof: 0xe7c88a });
    this.boat(i, -2, -4.2, C.red);
    this.boat(i, 2.4, -5.6, C.yellow);
    this.gulls(i);
  }
  private surf(put: Put, z: Zone, i: number): void {
    // The wave is as high as the forecast: one metre makes a small one, four make a wall.
    const H = clamp(0.55 + (z.wave || 1.4) * 0.42, 0.7, 2.3),
      wave = new Bag(),
      N = 26,
      prof = [
        [-1.25, 0],
        [-0.7, 0.35],
        [-0.3, 0.78],
        [0.02, 1],
        [0.32, 0.97],
        [0.47, 0.78],
        [0.38, 0.66],
        [0.2, 0.62],
        [0.12, 0.4],
        [0.24, 0.12],
        [0.75, -0.16],
      ];
    const pt = (u: number, k: number): THREE.Vector3 => {
      const s = Math.pow(Math.sin(clamp(u) * Math.PI), 0.55),
        p = prof[k],
        curl = smooth(0.15, 0.65, u);
      const X = (u - 0.5) * 6.4;
      return new THREE.Vector3(X, p[1] * H * s - 0.05 - (X * X) / (2 * R), (p[0] < 0.03 ? p[0] : mix(0.05 + p[0] * 0.15, p[0], curl)) * H * 1.05);
    };
    for (let a = 0; a < N; a++)
      for (let k = 0; k < prof.length - 1; k++) {
        const q = [pt(a / N, k), pt((a + 1) / N, k), pt((a + 1) / N, k + 1), pt(a / N, k + 1)],
          g = new THREE.BufferGeometry().setFromPoints([q[0], q[2], q[1], q[0], q[3], q[2]]);
        wave.add(
          g,
          new THREE.Matrix4(),
          k > 2 && k < 6 ? C.white : [0x2089a6, 0x2795af, 0x2fa3b8, 0, 0, 0, 0x6fd0cf, 0x4fbcc4, 0x37a8bb, 0x2f9fb8][k] || C.white,
          ((a * 7) % 5) * 0.008,
        );
      }
    for (let k = 0; k < 26; k++)
      wave.add(
        GEO.ball,
        new THREE.Matrix4().makeScale(0.3, 0.2, 0.3).setPosition(-0.2 + k * 0.125, 0.03 + (k % 3) * 0.06 - (k * 0.125 - 0.2) ** 2 / (2 * R), 0.42 * H + (k % 4) * 0.09),
        C.white,
      );
    const g = this.moving(wave.mesh(solid), i, 0, -2.9, 0, (o, t) => {
      o.position.y = Math.sin(t * 0.9) * 0.05;
      o.position.z = Math.sin(t * 0.5) * 0.18;
    });
    frame(i * this.step, -2.9, -0.2).decompose(g.position, g.quaternion, g.scale);
    const s = new Bag(),
      P = (geo: Solid, sc: Triple, p: Triple, c: number, rz = 0): void =>
        s.add(
          GEO[geo],
          new THREE.Matrix4()
            .makeRotationZ(rz)
            .multiply(new THREE.Matrix4().makeScale(...sc))
            .setPosition(...p),
          c,
        );
    P("ball", [0.95, 0.06, 0.24], [0, 0, 0], C.yellow);
    P("cyl", [0.09, 0.24, 0.09], [-0.12, 0.02, 0], C.slate, -0.3);
    P("cyl", [0.09, 0.24, 0.09], [0.14, 0.02, 0], C.slate, 0.3);
    P("cyl", [0.16, 0.28, 0.13], [0, 0.2, 0], C.slate, -0.25);
    P("ball", [0.16, 0.16, 0.16], [0.1, 0.56, 0], 0xe9b48c);
    P("box", [0.4, 0.05, 0.05], [0.2, 0.38, 0], C.slate, 0.2);
    P("box", [0.36, 0.05, 0.05], [-0.2, 0.36, 0], C.slate, 2.8);
    const sg = this.moving(s.mesh(solid), i, -1.2, -2.2, 0, (o, t) => {
      const u = (Math.sin(t * 0.45) + 1) / 2;
      o.position.set(u * 1.5, H * (0.28 + 0.2 * Math.sin(t * 1.1)), -0.32 * H);
      o.rotation.set(0.45, -0.25, 0.12 + Math.cos(t * 1.1) * 0.12);
      o.scale.setScalar(0.85);
    });
    frame(i * this.step - 1.2 / R, -2.2, -0.1).decompose(sg.position, sg.quaternion, sg.scale);
    [
      [-2.6, C.red],
      [-2.3, C.white],
      [-2, C.teal],
    ].forEach(([x, c], k) => put("ball", c, { x, z: 0.35, y: 0.48, rz: 0.12 * (k - 1), s: [0.24, 1.05, 0.06] }));
    put("box", C.trunk, { x: -2.3, z: 0.27, y: 0.42, s: [1, 0.05, 0.05] });
    // The van.
    put("box", C.teal, { x: 2.5, z: 0.35, y: 0.12, s: [1.15, 0.34, 0.5] });
    put("box", C.white, { x: 2.5, z: 0.35, y: 0.44, s: [1.12, 0.26, 0.48] });
    for (const x of [2.15, 2.5, 2.85]) put("box", 0, { win: true, x, z: 0.35, y: 0.48, lz: 0.24, s: [0.24, 0.15, 0.02] });
    for (const x of [2.15, 2.85]) put("cyl", C.dark, { x, z: 0.65, y: 0.13, rx: Math.PI / 2, s: [0.24, 0.06, 0.24] });
    this.person(put, 1.4, -0.1, C.pink);
    this.gulls(i);
  }
  private riverBeach(put: Put, z: Zone, i: number, rnd: Random): void {
    for (let k = 0; k < 26; k++) {
      const x = -4.2 + rnd() * 8.4;
      this.tree(put, x, -3.7 - rnd() * 2.4, rnd, rnd() * 0.3 + (k % 2) * 0.7, 0.9 + rnd() * 0.4);
    }
    for (const x of [-3.9, 3.8]) this.tree(put, x, 0.2, rnd, 0.4, 1.3);
    const cols = [C.red, C.yellow, C.blue, C.pink];
    for (let k = 0; k < 4; k++) this.umbrella(put, -2.4 + k * 1.3, 0.35 - (k % 2) * 0.2, cols[k], z.season === true, rnd);
    for (let k = 0; k < 7; k++) put("box", 0xb98753, { x: 2.7, z: 0 - k * 0.2, g: 0.02, y: 0.06, s: [0.6, 0.05, 0.17] });
    this.person(put, 2.7, -0.9, C.red, { g: 0.1 });
    this.boat(i, -1.2, -1.75, C.teal);
    if (z.blue) {
      put("cyl", C.white, { x: 3.5, z: 0.4, s: [0.05, 1.4, 0.05] });
      put("box", 0x1567c4, { x: 3.5, z: 0.4, lx: 0.32, y: 1, s: [0.6, 0.38, 0.03] });
    }
  }
  private walk(put: Put, z: Zone, i: number, rnd: Random): void {
    const f = this.trail(put, z, i, rnd, 0xfff4d6),
      b = new Bag(),
      a = (g: Solid, s: Triple, p: Triple, c: number): void => b.add(GEO[g], new THREE.Matrix4().makeScale(...s).setPosition(...p), c);
    a("cyl", [0.14, 0.24, 0.12], [0, 0, 0], C.blue);
    a("cyl", [0.2, 0.28, 0.17], [0, 0.22, 0], C.red);
    a("box", [0.14, 0.26, 0.2], [-0.15, 0.24, 0], C.yellow);
    a("ball", [0.2, 0.2, 0.2], [0, 0.6, 0], 0xe9b48c);
    a("cyl", [0.32, 0.03, 0.32], [0, 0.66, 0], C.white);
    a("cyl", [0.18, 0.1, 0.18], [0, 0.67, 0], C.white);
    a("cyl", [0.025, 0.6, 0.025], [0.2, 0, 0.05], C.trunk);
    this.walker(f, i, b, 1.6);
  }
  private ride(put: Put, z: Zone, i: number, rnd: Random): void {
    const f = this.trail(put, z, i, rnd, 0xffa733),
      b = new Bag();
    addBike(b, [0, 0, 0], 1.15, true);
    this.walker(f, i, b, 3.4);
  }
  private village(put: Put, z: Zone, i: number, rnd: Random): void {
    const st = VILLAGES[z.net ?? "v"],
      spots = [
        [-2.7, -0.4],
        [-1.45, -0.15],
        [1.5, -0.2],
        [2.75, -0.5],
        [-2, -1.6],
        [-0.75, -1.2],
        [0.75, -1.25],
        [2, -1.7],
        [-3.2, -2],
        [-1.3, -2.7],
        [0.2, -2.4],
        [1.2, -2.9],
        [3.2, -2.3],
      ];
    spots.forEach(([x, zz], k) =>
      this.house(put, x + (rnd() - 0.5) * 0.2, zz, {
        w: 0.8 + rnd() * 0.35,
        d: 0.7 + rnd() * 0.15,
        h: 0.5 + rnd() * 0.45,
        ry: (rnd() - 0.5) * 0.7,
        wall: new THREE.Color(st[0]).offsetHSL(0, 0, (rnd() - 0.5) * 0.08),
        roof: st[1],
        trim: z.net === "v" ? [C.blue, C.yellow, C.red][k % 3] : undefined,
        chimney: k % 3 === 0,
      }),
    );
    if (z.net === "h") {
      for (const [x, zz, s] of [
        [-1.3, -4.2, 0.8],
        [1.3, -4.2, 0.8],
        [0, -4.3, 1.1],
      ])
        this.tower(put, x, zz, s, 1.9 * s + 0.4, C.granite);
      put("box", C.granite, { x: 0, z: -4.2, y: -0.4, s: [2.7, 1.3, 0.3] });
      for (let k = 0; k < 8; k++) put("box", C.granite, { x: -1.15 + k * 0.33, z: -4.2, y: 0.9, s: [0.17, 0.17, 0.3] });
    } else this.church(put, 0.3, -3.6, z.net === "x" ? C.schist : C.white, st[1], z.net === "x" ? C.slate : C.blue);
    if (z.net === "v")
      for (let r = 0; r < 5; r++) for (let k = 0; k < 17; k++) put("ball", r % 2 ? 0x6b8f34 : 0x8a3d4d, { x: -4.4 + k * 0.55, z: -3.5 - r * 0.5, y: 0.1, s: [0.34, 0.24, 0.17] });
    else
      for (let k = 0; k < 14; k++) this.tree(put, (k % 2 ? 1 : -1) * (3.2 + rnd() * 1.3), -0.6 - rnd() * 4.6, rnd, z.net === "x" || z.net === "m" ? 0.6 + rnd() * 0.4 : 0.4, 0.8);
    this.person(put, 0.2, 0.35, C.red);
    this.person(put, 0.6, 0.4, C.teal);
    for (const k of [0, 5]) this.smoke(i, spots[k][0] + 0.25, spots[k][1], 1.35);
  }
  private museum(put: Put, rnd: Random): void {
    this.plaza(put, 6.4, 1.7, 0.7);
    const w = 0xf6cf9d,
      g = 0.08;
    put("box", w, { z: -2.4, g, s: [4.6, 1.5, 1.7] });
    put("box", C.white, { z: -2.4, g, y: 1.5, s: [4.8, 0.14, 1.9] });
    put("box", C.white, { z: -2.4, g, s: [4.8, 0.12, 1.95] });
    for (let k = 0; k < 3; k++) put("box", C.white, { z: -1.25 + k * 0.14 - 0.1, g, y: k * 0.08, s: [2.2, 0.08, 0.5 - k * 0.1] });
    put("box", C.white, { z: -1.45, g, y: 1.36, s: [2.1, 0.16, 0.55] });
    put("gable", C.white, { z: -1.45, g, y: 1.52, s: [0.55, 0.5, 2.1], ry: Math.PI / 2 });
    for (let k = 0; k < 4; k++) put("cyl", C.white, { x: -0.84 + k * 0.56, z: -1.3, g, y: 0.2, s: [0.17, 1.17, 0.17] });
    put("box", C.trunk, { z: -1.54, g, y: 0.22, s: [0.42, 0.8, 0.05] });
    for (const x of [-1.95, -1.4, 1.4, 1.95]) for (const y of [0.35, 0.95]) put("box", 0, { win: true, x, z: -1.54, g, y, s: [0.24, 0.36, 0.03] });
    for (const [x, c] of [
      [-2.05, C.red],
      [2.05, C.teal],
    ]) {
      put("cyl", C.white, { x: x * 1.35, z: -0.6, g, s: [0.05, 1.75, 0.05] });
      put("box", c, { x: x * 1.35, z: -0.6, g, lx: 0.2, y: 0.7, s: [0.36, 0.95, 0.03] });
    }
    put("cyl", C.granite, { x: -1.9, z: -0.1, g, s: [0.4, 0.35, 0.4] });
    put("cyl", 0x5d8a76, { x: -1.9, z: -0.1, g, y: 0.35, s: [0.16, 0.42, 0.14] });
    put("ball", 0x5d8a76, { x: -1.9, z: -0.1, g, y: 0.86, s: 0.17 });
    this.person(put, 0.5, 0.2, C.yellow, { g: 0.1 });
    this.person(put, 0.9, 0.05, C.blue, { g: 0.1 }, C.dark);
    this.person(put, 2.3, 0.3, C.red, { g: 0.1 });
    for (const x of [-3.7, 3.7]) for (const zz of [-0.4, -1.6, -2.8]) this.tree(put, x, zz, rnd, 0.6, 1.1);
  }
  private monument(put: Put, rnd: Random): void {
    this.plaza(put, 6.4, 1.4, 0.7);
    const c = 0xefdcb2,
      g = 0.14;
    put("box", c, { z: -2.6, g, s: [4.4, 1.2, 1.5] });
    for (let k = 0; k < 7; k++) {
      put("cyl", c, { x: -2.1 + k * 0.7, z: -1.8, g, s: [0.2, 1.45, 0.2], sh: 0.03 });
      put("cone", c, { x: -2.1 + k * 0.7, z: -1.8, g, y: 1.45, s: [0.24, 0.5, 0.24] });
      if (k < 6) put("box", 0, { win: true, x: -1.75 + k * 0.7, z: -1.84, g, y: 0.35, s: [0.22, 0.55, 0.04] });
    }
    put("gable", C.roof2, { z: -2.7, g, y: 1.2, s: [4.3, 0.5, 1.3] });
    for (const x of [-1.15, 1.15]) {
      put("box", c, { x, z: -2.9, g, s: [0.8, 2.6, 0.8] });
      put("box", c, { x, z: -2.9, g, y: 2.6, s: [0.94, 0.12, 0.94], sh: 0.03 });
      put("dome", C.granite, { x, z: -2.9, g, y: 2.7, s: [0.76, 0.9, 0.76] });
      put("cyl", C.yellow, { x, z: -2.9, g, y: 3.1, s: [0.04, 0.4, 0.04] });
      for (const y of [1.5, 2.05]) put("box", 0, { win: true, x, z: -2.5, g, y, s: [0.2, 0.34, 0.03] });
    }
    put("box", C.trunk, { z: -1.82, g, s: [0.44, 0.75, 0.06] });
    this.person(put, -0.6, 0.1, C.teal, { g: 0.1 });
    this.person(put, 1.6, 0.2, C.red, { g: 0.1 });
    this.person(put, 1.9, 0.1, C.yellow, { g: 0.1 });
    for (const x of [-3.3, 3.3]) for (const zz of [-0.3, -1.5, -2.7]) this.tree(put, x, zz, rnd, 0.65, 1.25);
  }
  private shrine(put: Put, rnd: Random): void {
    this.plaza(put, 4, 1.2, 0.7);
    const g = 0.08;
    put("box", C.white, { z: -2.3, g, s: [1.7, 1.35, 2.2] });
    put("gable", C.roof, { z: -2.4, g, y: 1.35, ry: Math.PI / 2, s: [2.2, 0.65, 1.9] });
    put("box", C.white, { z: -1.16, g, s: [1.85, 1.5, 0.14] });
    put("gable", C.white, { z: -1.16, g, y: 1.5, ry: Math.PI / 2, s: [0.14, 0.72, 1.85] });
    put("box", C.blue, { z: -1.13, g, s: [1.9, 0.3, 0.14] });
    for (const x of [-0.88, 0.88]) put("box", C.blue, { x, z: -1.12, g, s: [0.12, 1.5, 0.14] });
    put("box", C.blue, { z: -1.07, g, s: [0.52, 0.86, 0.05] });
    put("box", 0x6b4a33, { z: -1.05, g, s: [0.38, 0.76, 0.06] });
    put("ball", 0, { win: true, z: -1.08, g, y: 1.35, s: [0.34, 0.34, 0.06] });
    put("box", C.white, { x: -1.2, z: -1.5, g, s: [0.6, 2.2, 0.6] });
    put("box", C.blue, { x: -1.2, z: -1.5, g, y: 2.15, s: [0.68, 0.08, 0.68] });
    put("pyr", C.roof, { x: -1.2, z: -1.5, g, y: 2.22, s: [0.62, 0.55, 0.62] });
    put("box", 0, { win: true, x: -1.2, z: -1.19, g, y: 1.6, s: [0.22, 0.36, 0.03] });
    for (const x of [-2.4, 2.1, 3.1, -3.3]) for (const zz of [-0.5, -1.9, -3.2]) this.tree(put, x, zz, rnd, zz === -1.9 ? 0.45 : 0.6, 1.2);
    this.person(put, 0.9, 0.1, C.red, { g: 0.1 });
    for (let k = 0; k < 9; k++) put("ball", [C.pink, C.yellow, C.white][k % 3], { x: 1.2 + k * 0.17, z: -0.5, y: 0.12, s: 0.18 });
  }
  private spa(put: Put, i: number, rnd: Random): void {
    const g = 0.06;
    this.house(put, -2.2, -2.4, { w: 2.2, d: 1.3, h: 1.1, wall: 0xf7c9b8, trim: C.white, g });
    this.house(put, -0.2, -2.7, { w: 1.8, d: 1, h: 0.8, wall: 0xf7c9b8, trim: C.white, g });
    for (let k = 0; k < 5; k++) put("cyl", C.white, { x: -0.9 + k * 0.42, z: -1.95, g, s: [0.12, 0.8, 0.12] });
    const pool = (x: number, zz: number, r: number): void => {
      put("disc", C.white, { x, z: zz, g, y: 0.06, s: [r * 2.3, 2.4, r * 1.9] });
      put("disc", 0x4cc9cf, { x, z: zz, g, y: 0.1, s: [r * 2, 2.1, r * 1.6] });
      this.smoke(i, x - r * 0.4, zz, 0.3, 1.5);
      this.smoke(i, x + r * 0.4, zz - 0.1, 0.3, 1.3);
    };
    pool(1.7, -0.9, 1.15);
    pool(-1.3, -0.4, 0.75);
    for (const [x, zz] of [
      [1.2, -0.9],
      [2.1, -1.1],
      [-1.4, -0.4],
    ]) {
      put("ball", 0xe9b48c, { x, z: zz, g, y: 0.3, s: 0.2 });
      put("ball", [C.red, C.yellow, C.white][Math.round(x + 1.4) % 3], { x, z: zz, g, y: 0.38, s: [0.2, 0.12, 0.2] });
    }
    for (let k = 0; k < 6; k++) put("rock", C.granite, { x: 0.5 + k * 0.5, z: -2.0 - (k % 2) * 0.2, g, y: 0.1, ry: k, s: 0.35 + (k % 3) * 0.12 });
    for (let k = 0; k < 20; k++) this.tree(put, -4.2 + rnd() * 8.4, -3.6 - rnd() * 2, rnd, 0.75 + rnd() * 0.25, 1);
    for (const x of [-3.9, 3.7]) this.tree(put, x, -0.3, rnd, 0.1, 1.3);
  }
}
