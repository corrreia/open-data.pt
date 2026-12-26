import * as THREE from "three";
import { CLOUD_FRAGMENT, CLOUD_VERTEX } from "./shaders.ts";

/**
 * The clouds: heaps of Gaussian splats about whoever is looking. Each is shaped once, from a fixed
 * seed; the weather then says how many stand, how tall they climb and how fast they go by.
 */

/** Clouds are strewn over a square of this side, in kilometres, and come round again as the wind carries them off it. */
const SPAN = 210;
const HEAPS = 60;
const SHEETS = 170;

interface Splat {
  /** Which of its cloud's kind it belongs to, by rank: the higher the cover, the more ranks stand. */
  rank: number;
  heap: boolean;
  centre: [x: number, z: number];
  base: number;
  offset: [x: number, y: number, z: number];
  spread: [x: number, y: number, z: number];
  within: [x: number, y: number, z: number];
  solid: number;
  seed: number;
}

/** The same numbers in the same order every time: the sky is made up, but not made up anew at each visit. */
function dice(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1_664_525 + 1_013_904_223) % 4_294_967_296;
    return state / 4_294_967_296;
  };
}

function raise(share: number): Splat[] {
  const roll = dice(20_261);
  const between = (low: number, high: number): number => low + (high - low) * roll();
  const splats: Splat[] = [];
  for (let heap = 0; heap < HEAPS; heap++) {
    const wide = between(4.5, 12) * (heap % 6 === 0 ? 1.6 : 1);
    const tall = wide * between(0.42, 0.62);
    const centre: Splat["centre"] = [between(-SPAN / 2, SPAN / 2), between(-SPAN / 2, SPAN / 2)];
    const base = between(12.5, 24);
    const lobes = Array.from({ length: 4 }, () => [between(-0.6, 0.6), between(0.35, 1), between(-0.5, 0.5)] as const);
    const count = Math.round((30 + wide * 2.8) * share);
    for (let index = 0; index < count; index++) {
      const lobe = lobes[index % lobes.length] ?? [0, 1, 0];
      const turn = between(0, Math.PI * 2);
      const out = Math.sqrt(roll());
      // Flat underneath, heaped above: that is what a fair-weather cloud is.
      const up = roll() ** 1.35;
      const narrow = 1 - up * 0.55;
      const x = THREE.MathUtils.clamp(lobe[0] * up + Math.cos(turn) * out * narrow * 0.8, -1.2, 1.2);
      const z = THREE.MathUtils.clamp(lobe[2] * up + Math.sin(turn) * out * narrow * 0.8, -1.2, 1.2);
      const y = up * lobe[1];
      const size = wide * between(0.11, 0.24) * (1.2 - up * 0.5);
      splats.push({
        rank: heap / HEAPS,
        heap: true,
        centre,
        base,
        offset: [x * wide, y * tall * 1.5, z * wide * 0.8],
        spread: [size * between(0.9, 1.35), size * between(0.6, 0.85), size * between(0.9, 1.3)],
        within: [x, y * 2 - 1, z],
        solid: between(0.7, 1),
        seed: roll(),
      });
    }
  }
  for (let sheet = 0; sheet < SHEETS * share; sheet++) {
    splats.push({
      rank: sheet / (SHEETS * share),
      heap: false,
      centre: [between(-SPAN / 2, SPAN / 2), between(-SPAN / 2, SPAN / 2)],
      base: between(23, 33),
      offset: [0, 0, 0],
      spread: [between(9, 17), between(1.3, 2.8), between(8, 15)],
      within: [between(-0.4, 0.4), between(-1, 0.2), between(-0.4, 0.4)],
      solid: between(0.35, 0.65),
      seed: roll(),
    });
  }
  return splats;
}

interface CloudWeather {
  cover: number;
  storm: number;
  /** Kilometres a second they are seen to move, east and south. */
  wind: readonly [x: number, z: number];
}

export class Clouds {
  /** Farther than the number in the sky, and nearer than it. */
  readonly far: THREE.Mesh;
  readonly near: THREE.Mesh;
  readonly #splats: Splat[];
  readonly #order: { at: number; index: number }[];
  readonly #drift: [x: number, z: number] = [0, 0];
  readonly #sets: {
    geometry: THREE.InstancedBufferGeometry;
    place: THREE.InstancedBufferAttribute;
    spread: THREE.InstancedBufferAttribute;
    within: THREE.InstancedBufferAttribute;
  }[];

  /** `share` is how much of the full count of splats this device is asked for. */
  constructor(uniforms: Record<string, THREE.IUniform>, share: number) {
    this.#splats = raise(share);
    this.#order = this.#splats.map((_, index) => ({ at: 0, index }));
    const material = new THREE.ShaderMaterial({
      vertexShader: CLOUD_VERTEX,
      fragmentShader: CLOUD_FRAGMENT,
      uniforms,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
    });
    this.#sets = [0, 1].map(() => {
      const geometry = new THREE.InstancedBufferGeometry();
      geometry.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
      geometry.setIndex([0, 1, 2, 0, 2, 3]);
      const attribute = (name: string): THREE.InstancedBufferAttribute => {
        const made = new THREE.InstancedBufferAttribute(new Float32Array(this.#splats.length * 4), 4).setUsage(THREE.DynamicDrawUsage);
        geometry.setAttribute(name, made);
        return made;
      };
      return { geometry, place: attribute("aPlace"), spread: attribute("aSpread"), within: attribute("aWithin") };
    });
    const [far, near] = this.#sets.map(({ geometry }) => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.frustumCulled = false;
      return mesh;
    });
    if (far === undefined || near === undefined) throw new Error("the clouds have no sets");
    this.far = far;
    this.near = near;
  }

  /** Moves the clouds on, and lays them out from the farthest to the nearest as the camera now sees them. */
  update(camera: THREE.PerspectiveCamera, weather: CloudWeather, elapsed: number, split: number, sun: THREE.Vector3): void {
    this.#drift[0] += weather.wind[0] * elapsed;
    this.#drift[1] += weather.wind[1] * elapsed;
    const eye = camera.position;
    const look = camera.getWorldDirection(new THREE.Vector3());
    const wrap = (value: number, about: number): number => about + ((((value - about) % SPAN) + SPAN * 1.5) % SPAN) - SPAN / 2;
    // The square stands mostly ahead of the eye, where it is seen.
    const [aboutX, aboutZ] = [eye.x + look.x * SPAN * 0.36, eye.z + look.z * SPAN * 0.36];
    const heaps = Math.min(1, weather.cover * 1.7);
    const sheets = THREE.MathUtils.smoothstep(weather.cover, 0.5, 0.9);
    // On a fair day no cloud is let stand before the sun: a sunny day has to look it.
    const fair = 1 - THREE.MathUtils.smoothstep(weather.cover, 0.25, 0.5);
    const places = new Map<Splat["centre"], [x: number, z: number]>();
    const at = this.#order;
    for (const each of at) {
      const splat = this.#splats[each.index];
      if (splat === undefined) continue;
      let centre = places.get(splat.centre);
      if (centre === undefined) {
        centre = [wrap(splat.centre[0] + this.#drift[0], aboutX), wrap(splat.centre[1] + this.#drift[1], aboutZ)];
        places.set(splat.centre, centre);
      }
      const standing = splat.rank < (splat.heap ? heaps : sheets);
      each.at = standing
        ? (centre[0] + splat.offset[0] - eye.x) * look.x + (splat.base + splat.offset[1] - eye.y) * look.y + (centre[1] + splat.offset[2] - eye.z) * look.z
        : -Infinity;
    }
    at.sort((a, b) => b.at - a.at);
    const counts = [0, 0];
    for (const { at: ahead, index } of at) {
      if (ahead < 1) break;
      const splat = this.#splats[index];
      const centre = splat === undefined ? undefined : places.get(splat.centre);
      const which = ahead > split ? 0 : 1;
      const set = this.#sets[which];
      if (splat === undefined || centre === undefined || set === undefined) continue;
      const slot = counts[which] ?? 0;
      counts[which] = slot + 1;
      const limit = splat.heap ? heaps : sheets;
      // The last clouds to form are still thin.
      const formed = THREE.MathUtils.clamp((limit - splat.rank) * 9, 0, 1);
      // At the rim of the square they fade, or they would pop as they come round.
      const rim = 1 - THREE.MathUtils.smoothstep(Math.max(Math.abs(centre[0] - aboutX), Math.abs(centre[1] - aboutZ)), SPAN * 0.4, SPAN * 0.5);
      const away = Math.hypot(centre[0] - eye.x, centre[1] - eye.z);
      const beside = THREE.MathUtils.smoothstep(
        Math.abs((centre[0] - eye.x) * sun.z - (centre[1] - eye.z) * sun.x) / (away * Math.hypot(sun.x, sun.z) + 0.001),
        0.06 + 13 / (away + 1),
        0.2 + 15 / (away + 1),
      );
      const open = 1 - fair * (1 - beside) * (splat.heap ? 1 : 0);
      const grown = splat.heap ? 1 + weather.storm * 1.5 : 1;
      set.place.setXYZW(slot, centre[0] + splat.offset[0], splat.base + splat.offset[1] * grown, centre[1] + splat.offset[2], 1);
      set.spread.setXYZW(slot, splat.spread[0], splat.spread[1] * (1 + (grown - 1) * 0.45), splat.spread[2], splat.seed);
      set.within.setXYZW(slot, splat.within[0], splat.within[1], splat.within[2], splat.solid * formed * rim * open);
    }
    this.#sets.forEach((set, which) => {
      const count = counts[which] ?? 0;
      set.geometry.instanceCount = count;
      for (const attribute of [set.place, set.spread, set.within]) {
        attribute.clearUpdateRanges();
        attribute.addUpdateRange(0, count * 4);
        attribute.needsUpdate = count > 0;
      }
    });
  }
}
