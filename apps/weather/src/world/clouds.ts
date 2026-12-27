import * as THREE from "three";
import { CLOUD_FRAGMENT, CLOUD_VERTEX } from "./shaders.ts";

/**
 * The clouds and the smoke: heaps of Gaussian splats about whoever is looking. A cloud is shaped
 * once, from a fixed seed; the weather then says how many stand, how tall they climb and how fast
 * they go by. Each splat keeps how much sunlight and how much sky reach it through the rest of its
 * own cloud, so a cloud is dark where it is deep and bright where it faces the sun.
 */

/** Clouds are strewn over a square of this side, in kilometres, and come round again as the wind carries them off it. */
const SPAN = 210;
const HEAPS = 60;
const SHEETS = 170;
/** How many clouds are lit again at each frame: the sun is slow, and there are other frames. */
const RELIT = 3;
/** The depths splats are told apart by when they are put in order, over the farthest there is to see. */
const DEPTHS = 4096;
/** How many numbers a splat is drawn from. */
const NUMBERS = 12;
const FARTHEST = 230;
/** Clouds nearer than this are drawn over a bolt of lightning, and those farther behind it. */
const NEARER = 46;
/** Puffs in one fire's smoke, and how long one takes to thin away, in seconds. */
const PUFFS = 46;
const PUFF_LIFE = 34;
const MOST_FIRES = 12;

interface Splat {
  /** Which of its cloud's kind it belongs to, by rank: the higher the cover, the more ranks stand. */
  rank: number;
  heap: boolean;
  centre: [x: number, z: number];
  base: number;
  offset: [x: number, y: number, z: number];
  spread: [x: number, y: number, z: number];
  /** How high in its cloud it lies, from minus one to one. */
  height: number;
  solid: number;
  seed: number;
  /** The share of the sun's light, and of the sky's, that comes through the cloud to it. */
  sun: number;
  sky: number;
}

/** The same numbers in the same order every time: the sky is made up, but not made up anew at each visit. */
function dice(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1_664_525 + 1_013_904_223) % 4_294_967_296;
    return state / 4_294_967_296;
  };
}

interface Sky {
  /** Clouds, each a pile of splats of its own. */
  heaps: Splat[][];
  /** The high veil an overcast is made of. */
  sheets: Splat[];
}

function raise(share: number): Sky {
  const roll = dice(20_261);
  const between = (low: number, high: number): number => low + (high - low) * roll();
  const heaps: Splat[][] = [];
  for (let heap = 0; heap < HEAPS; heap++) {
    const wide = between(4.5, 12) * (heap % 6 === 0 ? 1.6 : 1);
    const tall = wide * between(0.42, 0.66);
    const centre: Splat["centre"] = [between(-SPAN / 2, SPAN / 2), between(-SPAN / 2, SPAN / 2)];
    const base = between(12.5, 24);
    // A cloud is a few towers, each a pile of domes, and the domes are domed again.
    const towers = Array.from({ length: 3 + Math.floor(roll() * 3) }, () => ({ x: between(-0.6, 0.6), z: between(-0.5, 0.5), high: between(0.35, 1), across: between(0.34, 0.6) }));
    const splats: Splat[] = [];
    const put = (x: number, y: number, z: number, size: number, solid: number): void => {
      splats.push({
        rank: heap / HEAPS,
        heap: true,
        centre,
        base,
        offset: [x * wide, Math.max(0, y) * tall * 1.5, z * wide * 0.8],
        spread: [size * between(0.95, 1.35), size * between(0.62, 0.88), size * between(0.95, 1.3)],
        height: THREE.MathUtils.clamp(y, 0, 1) * 2 - 1,
        solid,
        seed: roll(),
        sun: 1,
        sky: 1,
      });
    };
    const count = Math.round((26 + wide * 2.2) * share);
    for (let index = 0; index < count; index++) {
      const tower = towers[index % towers.length];
      if (tower === undefined) continue;
      const turn = between(0, Math.PI * 2);
      const up = roll() ** 1.3;
      const out = Math.sqrt(roll()) * (1 - up * 0.45);
      put(
        tower.x * (0.5 + up * 0.5) + Math.cos(turn) * out * (tower.across + 0.25 * (1 - up)),
        up * tower.high * 0.86,
        tower.z * (0.5 + up * 0.5) + Math.sin(turn) * out * (tower.across + 0.25 * (1 - up)),
        wide * between(0.12, 0.22) * (1.2 - up * 0.5),
        between(0.75, 1),
      );
    }
    // The buds on its crown: small, hard-edged, and what the eye takes for the cloud's own detail.
    for (let index = 0; index < count * 1.1; index++) {
      const tower = towers[index % towers.length];
      if (tower === undefined) continue;
      const turn = between(0, Math.PI * 2);
      const lift = roll() ** 0.7;
      const out = Math.sqrt(1 - lift * lift) * tower.across * 1.12;
      put(tower.x + Math.cos(turn) * out, tower.high * (0.28 + lift * 0.74), tower.z + Math.sin(turn) * out, wide * between(0.05, 0.1), between(0.7, 1));
    }
    heaps.push(splats);
  }
  const sheets = Array.from({ length: Math.round(SHEETS * share) }, (_, sheet): Splat => ({
    rank: sheet / (SHEETS * share),
    heap: false,
    centre: [between(-SPAN / 2, SPAN / 2), between(-SPAN / 2, SPAN / 2)],
    base: between(23, 33),
    offset: [0, 0, 0],
    spread: [between(9, 17), between(1.3, 2.8), between(8, 15)],
    height: between(-1, 0.2),
    solid: between(0.35, 0.65),
    seed: roll(),
    sun: between(0.45, 0.7),
    sky: between(0.35, 0.8),
  }));
  return { heaps, sheets };
}

/** How much light comes to each splat of a cloud from one side, through all the others in its way. */
function lightThrough(splats: readonly Splat[], from: THREE.Vector3, climb: number, share: number, give: (splat: Splat, light: number) => void): void {
  for (const splat of splats) {
    let thick = 0;
    for (const other of splats) {
      if (other === splat) continue;
      const x = other.offset[0] - splat.offset[0];
      const y = (other.offset[1] - splat.offset[1]) * climb;
      const z = other.offset[2] - splat.offset[2];
      const along = x * from.x + y * from.y + z * from.z;
      const size = (other.spread[0] + other.spread[1]) * 0.5;
      if (along < -size * 0.4) continue;
      const aside = (x * x + y * y + z * z - along * along) / (size * size);
      if (aside < 7) thick += other.solid * Math.exp(-aside * 0.5) * Math.min(1, along / size + 0.4);
    }
    // Straight through, and what wanders through after bouncing from drop to drop.
    const depth = thick * (0.42 / share);
    give(splat, 0.72 * Math.exp(-depth) + 0.28 * Math.exp(-depth * 0.22));
  }
}

interface CloudWeather {
  cover: number;
  storm: number;
  /** Kilometres a second they are seen to move, east and south. */
  wind: readonly [x: number, z: number];
}

/** A fire on the ground: where it is in the scene, and how surely it was seen, from nought to one. */
export interface Smoke {
  at: THREE.Vector3;
  strength: number;
}

const OVERHEAD = new THREE.Vector3(0, 1, 0);

export class Clouds {
  /** Farther than the number in the sky, and nearer than it. */
  readonly far: THREE.Mesh;
  readonly near: THREE.Mesh;
  readonly #share: number;
  readonly #heaps: Splat[][];
  readonly #splats: Splat[];
  readonly #drift: [x: number, z: number] = [0, 0];
  readonly #sets: {
    geometry: THREE.InstancedBufferGeometry;
    place: THREE.InstancedBufferAttribute;
    spread: THREE.InstancedBufferAttribute;
    within: THREE.InstancedBufferAttribute;
  }[];
  /** This frame's splats before they are put in order: three fours of numbers each, and how deep each is. */
  readonly #loose: Float32Array;
  readonly #depth: Uint16Array;
  readonly #starts = new Uint32Array(DEPTHS + 1);
  readonly #order: Uint32Array;
  /** The sun and the height the clouds were last lit for, the next to be lit again, and how many are left to be. */
  readonly #litFrom = new THREE.Vector3();
  #litClimb = 0;
  #next = -1;
  #left = 0;
  #smoke: readonly Smoke[] = [];
  #clock = 0;

  /** `share` is how much of the full count of splats this device is asked for. */
  constructor(uniforms: Record<string, THREE.IUniform>, share: number) {
    const { heaps, sheets } = raise(share);
    this.#share = share;
    this.#heaps = heaps;
    this.#splats = [...heaps.flat(), ...sheets];
    const most = this.#splats.length + MOST_FIRES * (PUFFS + 1);
    this.#loose = new Float32Array(most * NUMBERS);
    this.#depth = new Uint16Array(most);
    this.#order = new Uint32Array(most);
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
        const made = new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4).setUsage(THREE.DynamicDrawUsage);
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

  setSmoke(smoke: readonly Smoke[]): void {
    this.#smoke = smoke.slice(0, MOST_FIRES);
  }

  /** Lights the clouds again, all of them the first time and then a few at each frame, for as long as the sun or the storm is moving. */
  #relight(sun: THREE.Vector3, climb: number): void {
    if (sun.distanceTo(this.#litFrom) > 0.01 || Math.abs(climb - this.#litClimb) > 0.03) {
      this.#left = HEAPS;
      this.#litFrom.copy(sun);
      this.#litClimb = climb;
    }
    const all = this.#next < 0;
    for (let turn = 0; turn < (all ? HEAPS : RELIT) && this.#left > 0; turn++, this.#left--) {
      this.#next = (this.#next + 1) % HEAPS;
      const splats = this.#heaps[this.#next] ?? [];
      lightThrough(splats, sun, climb, this.#share, (splat, light) => void (splat.sun = light));
      lightThrough(splats, OVERHEAD, climb, this.#share, (splat, light) => void (splat.sky = light));
    }
  }

  /** Moves the clouds on, and lays them out from the farthest to the nearest as the camera now sees them. */
  update(camera: THREE.PerspectiveCamera, weather: CloudWeather, elapsed: number, sun: THREE.Vector3, cast: THREE.Vector3): void {
    this.#drift[0] += weather.wind[0] * elapsed;
    this.#drift[1] += weather.wind[1] * elapsed;
    this.#clock += elapsed;
    const climb = 1 + weather.storm * 1.5;
    this.#relight(cast, climb);
    const eye = camera.position;
    const look = camera.getWorldDirection(new THREE.Vector3());
    const wrap = (value: number, about: number): number => about + ((((value - about) % SPAN) + SPAN * 1.5) % SPAN) - SPAN / 2;
    // The square stands mostly ahead of the eye, where it is seen.
    const [aboutX, aboutZ] = [eye.x + look.x * SPAN * 0.36, eye.z + look.z * SPAN * 0.36];
    const heaps = Math.min(1, weather.cover * 1.7);
    const sheets = THREE.MathUtils.smoothstep(weather.cover, 0.5, 0.9);
    // On a fair day no cloud is let stand before the sun: a sunny day has to look it.
    const fair = 1 - THREE.MathUtils.smoothstep(weather.cover, 0.25, 0.5);
    let count = 0;
    const loose = this.#loose;
    /** Takes one splat in, if it is ahead of the eye. Called thousands of times a frame, so it makes nothing that has to be thrown away. */
    const take = (
      x: number,
      y: number,
      z: number,
      light: number,
      wide: number,
      tall: number,
      deep: number,
      seed: number,
      sky: number,
      height: number,
      soot: number,
      solid: number,
    ): void => {
      const ahead = (x - eye.x) * look.x + (y - eye.y) * look.y + (z - eye.z) * look.z;
      if (ahead < 1 || solid < 0.004) return;
      let at = count * NUMBERS;
      loose[at++] = x;
      loose[at++] = y;
      loose[at++] = z;
      loose[at++] = light;
      loose[at++] = wide;
      loose[at++] = tall;
      loose[at++] = deep;
      loose[at++] = seed;
      loose[at++] = sky;
      loose[at++] = height;
      loose[at++] = soot;
      loose[at] = solid;
      this.#depth[count++] = Math.min(DEPTHS - 1, Math.floor((1 - Math.min(1, ahead / FARTHEST)) * DEPTHS));
    };

    let of: Splat["centre"] | undefined;
    let [centreX, centreZ, shown] = [0, 0, 0];
    for (const splat of this.#splats) {
      const limit = splat.heap ? heaps : sheets;
      if (splat.rank >= limit) continue;
      if (splat.centre !== of) {
        of = splat.centre;
        centreX = wrap(of[0] + this.#drift[0], aboutX);
        centreZ = wrap(of[1] + this.#drift[1], aboutZ);
        // At the rim of the square they fade, or they would pop as they come round; and the last to form are still thin.
        const rim = 1 - THREE.MathUtils.smoothstep(Math.max(Math.abs(centreX - aboutX), Math.abs(centreZ - aboutZ)), SPAN * 0.4, SPAN * 0.5);
        const away = Math.hypot(centreX - eye.x, centreZ - eye.z);
        const beside = THREE.MathUtils.smoothstep(
          Math.abs((centreX - eye.x) * sun.z - (centreZ - eye.z) * sun.x) / (away * Math.hypot(sun.x, sun.z) + 0.001),
          0.06 + 13 / (away + 1),
          0.2 + 15 / (away + 1),
        );
        shown = THREE.MathUtils.clamp((limit - splat.rank) * 9, 0, 1) * rim * (1 - fair * (1 - beside) * (splat.heap ? 1 : 0));
      }
      const grown = splat.heap ? climb : 1;
      // A storm's cloud climbs until it can climb no more, and spreads there like an anvil.
      const anvil = splat.heap ? 1 + weather.storm * 1.1 * THREE.MathUtils.smoothstep(splat.height, 0.1, 0.9) : 1;
      take(
        centreX + splat.offset[0] * anvil,
        splat.base + splat.offset[1] * grown,
        centreZ + splat.offset[2] * anvil,
        splat.sun,
        splat.spread[0] * (1 + (anvil - 1) * 0.7),
        splat.spread[1] * (1 + (grown - 1) * 0.45),
        splat.spread[2] * (1 + (anvil - 1) * 0.7),
        splat.seed,
        splat.sky,
        splat.height,
        0,
        splat.solid * shown,
      );
    }
    for (const [which, { at, strength }] of this.#smoke.entries()) {
      if (Math.hypot(at.x - eye.x, at.z - eye.z) > FARTHEST * 0.8) continue;
      take(at.x, at.y + 0.25, at.z, 1, 0.5, 0.35, 0.5, 0.5, 1, 0, 2, strength);
      for (let puff = 0; puff < PUFFS; puff++) {
        const age = (this.#clock / PUFF_LIFE + puff / PUFFS + which * 0.37) % 1;
        const seed = (Math.sin(puff * 91.7 + which * 13.1) * 43_758.5) % 1;
        // It goes up while it is hot and along once it has cooled.
        const rise = 11 * (1 - (1 - age) ** 2.2);
        const gone = age ** 1.5 * PUFF_LIFE * 1.6;
        const size = 0.35 + age * 3.4;
        take(
          at.x + weather.wind[0] * gone + seed * size * 0.7,
          at.y + 0.3 + rise * (0.7 + strength * 0.3),
          at.z + weather.wind[1] * gone + Math.cos(puff * 37.3) * size * 0.6,
          0.4 + age * 0.45,
          size * 1.1,
          size * 0.85,
          size * 1.1,
          Math.abs(seed),
          0.5 + age * 0.4,
          age * 1.6 - 0.8,
          1 - age * 0.45,
          strength * Math.min(1, age * 14) * (1 - age) ** 1.3 * 0.85,
        );
      }
    }

    // Put in order by counting: the farthest first.
    this.#starts.fill(0);
    for (let index = 0; index < count; index++) {
      const slot = (this.#depth[index] ?? 0) + 1;
      this.#starts[slot] = (this.#starts[slot] ?? 0) + 1;
    }
    for (let slot = 1; slot <= DEPTHS; slot++) this.#starts[slot] = (this.#starts[slot] ?? 0) + (this.#starts[slot - 1] ?? 0);
    for (let index = 0; index < count; index++) {
      const slot = this.#depth[index] ?? 0;
      const at = this.#starts[slot] ?? 0;
      this.#starts[slot] = at + 1;
      this.#order[at] = index;
    }
    const nearer = Math.floor((1 - NEARER / FARTHEST) * DEPTHS);
    const counts = [0, 0];
    for (let place = 0; place < count; place++) {
      const index = this.#order[place] ?? 0;
      const which = (this.#depth[index] ?? 0) < nearer ? 0 : 1;
      const set = this.#sets[which];
      if (set === undefined) continue;
      const slot = counts[which] ?? 0;
      counts[which] = slot + 1;
      const from = index * NUMBERS;
      for (let number = 0; number < 4; number++) {
        set.place.array[slot * 4 + number] = loose[from + number] ?? 0;
        set.spread.array[slot * 4 + number] = loose[from + 4 + number] ?? 0;
        set.within.array[slot * 4 + number] = loose[from + 8 + number] ?? 0;
      }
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
