import * as THREE from "three";
// oxlint-disable-next-line anti-slop/no-shape-in-symbol-names -- This is three.js's own name for a flat outline.
import { Shape as Outline } from "three";
import { Bag, C, GEO, R, ROAD, solid } from "./parts.ts";
import { addBike } from "./pieces.ts";
import type { Zone } from "./terrain.ts";

/** The red car. It stays at the top while the planet turns under it. */
export class Car {
  readonly group = new THREE.Group();
  private readonly body: THREE.Mesh;
  private readonly wheels: THREE.Mesh[] = [];
  private readonly rack = new THREE.Group();
  private facing = 0;
  private heading = 0;

  constructor() {
    const g = this.group,
      body = new Bag(),
      prof = (pts: [number, number][], d: number, b: number): THREE.BufferGeometry =>
        new THREE.ExtrudeGeometry(new Outline(pts.map(([x, y]) => new THREE.Vector2(x, y))), {
          depth: d,
          bevelEnabled: true,
          bevelSize: b,
          bevelThickness: b,
          bevelSegments: 2,
        }).translate(0, 0, -d / 2),
      I = new THREE.Matrix4();
    body.add(
      prof(
        [
          [-0.6, 0.16],
          [0.66, 0.16],
          [0.68, 0.38],
          [0.3, 0.44],
          [-0.6, 0.46],
        ],
        0.4,
        0.05,
      ),
      I,
      C.red,
    );
    body.add(
      prof(
        [
          [-0.56, 0.44],
          [0.3, 0.44],
          [0.12, 0.74],
          [-0.5, 0.76],
        ],
        0.34,
        0.045,
      ),
      I,
      C.red,
    );
    body.add(GEO.box, new THREE.Matrix4().makeScale(0.68, 0.05, 0.42).setPosition(-0.19, 0.78, 0), C.white);
    for (const s of [-1, 1]) {
      for (const [x, w] of [
        [-0.36, 0.26],
        [-0.04, 0.28],
      ])
        body.add(GEO.box, new THREE.Matrix4().makeScale(w, 0.2, 0.02).setPosition(x, 0.49, s * 0.215), 0x2d4a63);
      body.add(GEO.ball, new THREE.Matrix4().makeScale(0.05, 0.12, 0.12).setPosition(0.73, 0.33, s * 0.15), 0xfff3b8);
      body.add(GEO.box, new THREE.Matrix4().makeScale(1.2, 0.025, 0.02).setPosition(0.03, 0.31, s * 0.255), C.white);
    }
    body.add(GEO.box, new THREE.Matrix4().makeScale(0.05, 0.07, 0.5).setPosition(0.74, 0.17, 0), C.white);
    body.add(GEO.box, new THREE.Matrix4().makeScale(0.05, 0.07, 0.5).setPosition(-0.67, 0.17, 0), C.white);
    this.body = body.mesh(solid);
    g.add(this.body);
    for (const x of [-0.4, 0.43])
      for (const z of [-0.24, 0.24]) {
        const w = new Bag();
        w.add(GEO.cyl, new THREE.Matrix4().makeRotationX(Math.PI / 2).multiply(new THREE.Matrix4().makeScale(0.29, 0.1, 0.29).setPosition(0, -0.05, 0)), C.dark);
        w.add(GEO.box, new THREE.Matrix4().makeScale(0.13, 0.13, 0.125).setPosition(0, -0.065, 0), C.white);
        const m = w.mesh(solid);
        m.position.set(x, 0.145, z);
        g.add(m);
        this.wheels.push(m);
      }
    this.body.add(this.rack);
    g.position.set(0, R * Math.cos(ROAD / R) + 0.05, R * Math.sin(ROAD / R));
    g.rotation.x = ROAD / R;
    g.scale.setScalar(1.25);
  }

  /** Puts on the roof what the day asks for: a surfboard, a bicycle, a parasol and a basket. */
  load(zones: readonly Zone[]): void {
    for (const thing of this.rack.children) if (thing instanceof THREE.Mesh) thing.geometry.dispose();
    this.rack.clear();
    const b = new Bag(),
      has = (k: Zone["k"]): boolean => zones.some((z) => z.k === k);
    let y = 0.84;
    if (has("s")) {
      b.add(GEO.ball, new THREE.Matrix4().makeScale(1.25, 0.06, 0.26).setPosition(-0.12, y + 0.02, 0), C.yellow);
      y += 0.07;
    }
    if (has("b")) addBike(b, [-0.18, y, 0.02], 0.95);
    else if (has("p") || has("r")) {
      b.add(
        GEO.cyl,
        new THREE.Matrix4()
          .makeRotationZ(Math.PI / 2)
          .multiply(new THREE.Matrix4().makeScale(0.1, 0.85, 0.1))
          .setPosition(0.24, y + 0.06, -0.1),
        C.teal,
      );
      b.add(GEO.box, new THREE.Matrix4().makeScale(0.36, 0.17, 0.24).setPosition(-0.25, y, 0.08), 0xc98a4b);
    }
    if (!b.empty) this.rack.add(b.mesh(solid));
  }

  /** `position` is how many stops it has gone, `speed` how many a second, `size` how grown the planet is. */
  drive(time: number, position: number, speed: number, step: number, size: number): void {
    if (Math.abs(speed) > 0.02) this.heading = speed < 0 ? Math.PI : 0;
    this.facing += (this.heading - this.facing) * 0.16;
    this.group.rotation.y = this.facing;
    const shake = Math.min(1, Math.abs(speed) * 2);
    this.body.position.y = Math.abs(Math.sin(time * 13)) * 0.035 * shake + Math.sin(time * 2.4) * 0.004;
    this.body.rotation.z = Math.sin(time * 11) * 0.02 * shake;
    for (const wheel of this.wheels) wheel.rotation.z = -Math.abs(position) * step * R * 5.5;
    this.group.position.y = R * size * Math.cos(ROAD / R) + 0.05 + (1 - Math.min(1, size)) * 6;
  }
}
