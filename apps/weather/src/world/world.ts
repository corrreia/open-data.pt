import * as THREE from "three";
import type { Area } from "../areas.ts";
import { MapControls, type View } from "../map/controls.ts";
import { moonPosition } from "../moon.ts";
import { REGIONS, type Region, regionOf } from "../regions.ts";
import { sunPosition } from "../sun.ts";
import type { Terrain, Water } from "../terrain/format.ts";
import { type Point, project } from "../terrain/geometry.ts";
import { Clouds } from "./clouds.ts";
import { Drops, MOST_DROPS } from "./drops.ts";
import { Ground } from "./ground.ts";
import { mixLight, newLight } from "./light.ts";
import {
  BOLT_FRAGMENT,
  BOLT_VERTEX,
  DROP_FRAGMENT,
  DROP_VERTEX,
  FALL_FRAGMENT,
  FALL_VERTEX,
  GLASS_FRAGMENT,
  JOIN_FRAGMENT,
  LAND_FRAGMENT,
  LAND_VERTEX,
  LINE_FRAGMENT,
  LINE_VERTEX,
  MIST_FRAGMENT,
  POINT_FRAGMENT,
  POINT_VERTEX,
  QUAKE_FRAGMENT,
  QUAKE_VERTEX,
  SCREEN_VERTEX,
  SEA_FRAGMENT,
  SEA_VERTEX,
  SKY_FRAGMENT,
  WIPE_FRAGMENT,
  WOOD_FRAGMENT,
  WOOD_VERTEX,
} from "./shaders.ts";

/**
 * The world the whole site stands in. One picture fills the screen: the country's own relief under
 * a sky that has the hour's sun, moon and colours and the weather's clouds, seen through a pane of
 * glass that gets wet, mists over and freezes. The page tells it where, when and in what weather;
 * scrolling the page brings the eye down from the sky to the land, the shore and under the ground,
 * and the map is the same world seen from orbit.
 */

THREE.ColorManagement.enabled = false;

/** What the weather is, in the terms it is drawn in. Shares from nought to one unless said otherwise. */
export interface Weather {
  cover: number;
  gloom: number;
  rain: number;
  snow: number;
  fog: number;
  storm: number;
  /** Kilometres an hour, and degrees clockwise from north that it comes from. */
  wind: number;
  windFrom: number;
  /** Degrees Celsius. */
  temperature: number;
}

interface Shore {
  longitude: number;
  latitude: number;
  /** Metres from trough to crest. */
  waves: number;
  /** Degrees clockwise from north that the waves come from. */
  from: number;
}

export interface Fire {
  longitude: number;
  latitude: number;
  /** Whether the satellite is sure of it, or only thinks so. */
  sure: boolean;
}

interface Quake {
  longitude: number;
  latitude: number;
  depth: number;
  magnitude: number;
  /** Nought for a month ago, one for now. */
  recent: number;
}

interface WorldOptions {
  terrain: Terrain;
  /** Every town, to light at night. */
  towns: readonly { longitude: number; latitude: number }[];
  /** For someone who asked for less motion: the world is drawn still. */
  still: boolean;
}

/** The most pixels the world is drawn in, however many the screen has: the glass over it is always sharp. */
const BUDGET = 950_000;
/** Kilometres below the ground are drawn twice as deep, or the crust would be a line. */
const DEPTH = 1.6;
const { clamp, lerp, smoothstep, degToRad } = THREE.MathUtils;

interface Pose {
  at: THREE.Vector3;
  to: THREE.Vector3;
  fov: number;
}

const ease = (share: number): number => share * share * share * (share * (share * 6 - 15) + 10);
const towards = (now: number, goal: number, elapsed: number, seconds: number): number => now + (goal - now) * (1 - Math.exp(-elapsed / seconds));

export class World {
  readonly #canvas: HTMLCanvasElement;
  readonly #renderer: THREE.WebGLRenderer;
  readonly #still: boolean;
  readonly #ground: Ground;
  readonly #scene = new THREE.Scene();
  readonly #camera = new THREE.PerspectiveCamera(55, 1, 0.05, 4000);
  readonly #mapCamera = new THREE.PerspectiveCamera(30, 1, 1, 9000);
  readonly #controls: MapControls;
  readonly #clouds: Clouds;
  readonly #drops = new Drops();
  readonly #light = newLight();
  readonly #boxes = new Map<Region, THREE.Box3>();
  readonly #moved = new Set<() => void>();
  readonly #screen = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  readonly #passes = new Map<string, THREE.Scene>();

  readonly #shared = {
    uNoise: { value: noisePicture() },
    uTime: { value: 0 },
    uEye: { value: new THREE.Vector3() },
    uCentre: { value: new THREE.Vector3() },
    uUnproject: { value: new THREE.Matrix4() },
    uStarTurn: { value: 0 },
    uZenith: { value: this.#light.zenith },
    uMiddle: { value: this.#light.middle },
    uHorizon: { value: this.#light.horizon },
    uGlow: { value: this.#light.glow },
    uSunColour: { value: this.#light.sun },
    uAmbient: { value: this.#light.ambient },
    uSun: { value: new THREE.Vector3(0, 1, 0) },
    uMoon: { value: new THREE.Vector3(0, 1, 0) },
    /** Where the sun truly is, for the moon to be lit from. */
    uKey: { value: new THREE.Vector3(0, 1, 0) },
    /** Whatever casts the light now: the sun, and by night the moon. */
    uCastSide: { value: new THREE.Vector3(0, 1, 0) },
    uCover: { value: 0 },
    uGloom: { value: 0 },
    uNight: { value: 0 },
    uFlash: { value: 0 },
    uFlashAt: { value: new THREE.Vector3() },
    uWind: { value: new THREE.Vector2() },
    uHaze: { value: 0.006 },
    uUnder: { value: 0 },
    uMap: { value: 0 },
    uPainted: { value: 0 },
    uForeign: { value: 0 },
    uDry: { value: 0 },
    uWet: { value: 0 },
    uSnow: { value: 0 },
    uSnowing: { value: 0 },
    uSnowLine: { value: 9000 },
    uRain: { value: 0 },
    uWaves: { value: 0.05 },
    uSwell: { value: new THREE.Vector2(1, 0) },
    uDepth: { value: new THREE.Texture() },
    uPlanes: { value: new THREE.Vector2(0.05, 4000) },
    uRise: { value: 1 },
    uPixels: { value: 1 },
    uLit: { value: 0 },
    uBolt: { value: 0 },
    uGrow: { value: 1 },
    uGlass: { value: new THREE.Vector2(1, 1) },
    uGather: { value: new THREE.Vector2() },
    uWorld: { value: new THREE.Texture() },
    uClouds: { value: new THREE.Texture() },
    uNear: { value: new THREE.Texture() },
    uFigure: { value: new THREE.Texture() },
    uFigureBox: { value: new THREE.Vector4(0, 0, 1, 1) },
    uFigureShown: { value: 0 },
    uFigureTint: { value: new THREE.Color(1, 1, 1) },
    uScene: { value: new THREE.Texture() },
    uDrops: { value: new THREE.Texture() },
    uMist: { value: new THREE.Texture() },
    uSunAt: { value: new THREE.Vector2(-1, -1) },
    uGlare: { value: 0 },
    uFrost: { value: 0 },
    uHeat: { value: 0 },
    uReading: { value: 0 },
    uDim: { value: 0.5 },
    uGrain: { value: 0.022 },
  };

  readonly #targets: {
    world: THREE.WebGLRenderTarget;
    clouds: THREE.WebGLRenderTarget;
    near: THREE.WebGLRenderTarget;
    scene: THREE.WebGLRenderTarget;
    drops: THREE.WebGLRenderTarget;
    mist: THREE.WebGLRenderTarget;
  };
  readonly #land: THREE.ShaderMaterial;
  readonly #seaMesh: THREE.Mesh;
  readonly #falling: THREE.Mesh;
  readonly #bolt: THREE.Mesh;
  readonly #quakes: THREE.Mesh;
  readonly #lines: THREE.Object3D[] = [];
  readonly #lights: THREE.Points;
  readonly #woods: THREE.Mesh<THREE.InstancedBufferGeometry>;
  readonly #mostTrees: number;
  readonly #dropBuffer: THREE.InstancedBufferAttribute;
  readonly #dropGeometry: THREE.InstancedBufferGeometry;
  readonly #wipeBuffer: THREE.InstancedBufferAttribute;
  readonly #wipeGeometry: THREE.InstancedBufferGeometry;
  readonly #wipes: [x: number, y: number, size: number][] = [];

  readonly #wanted: Weather = { cover: 0.3, gloom: 0, rain: 0, snow: 0, fog: 0, storm: 0, wind: 8, windFrom: 300, temperature: 15 };
  readonly #now: Weather = { ...this.#wanted };
  #at = new Date();
  /** The instant drawn, which runs after the instant asked for. */
  #drawnAt = Date.now();
  #place = { longitude: -9.14, latitude: 38.72 };
  readonly #focus = new THREE.Vector3();
  readonly #focusGoal = new THREE.Vector3();
  #shore: Shore = { longitude: -9.4, latitude: 38.7, waves: 1, from: 300 };
  readonly #beach = new THREE.Vector3();
  #seaward = 270;
  /** What the eye looks up at from under the ground: the middle of the place's part of the country. */
  readonly #under = new THREE.Vector3();
  #heading = 200;
  #level = 0;
  /** How far up to the map's height the eye is: nought in the world, one in orbit. */
  #orbit = 1;
  #orbitGoal = 1;
  #orbitSeconds = 3.2;
  #mapped = false;
  #region: Region = "Continente";
  #cover = { top: 0, bottom: 0 };
  #framed = true;
  #painted: ((point: Point, into: THREE.Color) => void) | undefined;
  #figure: HTMLElement | undefined;
  #nextBolt = 2;
  #strike = 9;
  #scale = 1;
  #slow = 0;
  #elapsed = 0;
  #frames = 0;
  #last = 0;
  #pointer: [x: number, y: number] | undefined;
  #sway: [x: number, y: number] = [0, 0];
  /** Until when the world is drawn at full pace. */
  #awake = 0;
  #skipped = false;
  readonly #lastView = new THREE.Matrix4();
  /** Called when lightning strikes, with how far off it is in kilometres. */
  onStrike: ((km: number) => void) | undefined;

  constructor(canvas: HTMLCanvasElement, options: WorldOptions) {
    this.#canvas = canvas;
    this.#still = options.still;
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, depth: false, powerPreference: "high-performance" });
    renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    renderer.autoClear = false;
    this.#renderer = renderer;
    const modest = navigator.hardwareConcurrency <= 4;

    this.#ground = new Ground(options.terrain);
    this.#boxes.set("Continente", this.#ground.box);
    const uniforms: Record<string, THREE.IUniform> = this.#shared;
    this.#land = new THREE.ShaderMaterial({ vertexShader: LAND_VERTEX, fragmentShader: LAND_FRAGMENT, uniforms, vertexColors: true, side: THREE.DoubleSide });
    const abroad = new THREE.ShaderMaterial({
      vertexShader: LAND_VERTEX,
      fragmentShader: LAND_FRAGMENT,
      uniforms: { ...uniforms, uForeign: { value: 1 } },
      vertexColors: true,
      side: THREE.DoubleSide,
    });
    this.#scene.add(new THREE.Mesh(this.#ground.mainland.geometry, this.#land), new THREE.Mesh(this.#ground.abroad, abroad));
    this.#addLines(this.#ground.borders, new THREE.Vector4(1, 1, 1, 0.3));

    this.#seaMesh = this.#makeSea(uniforms);
    this.#falling = this.#makeFall(uniforms, modest ? 1100 : 1900);
    this.#bolt = new THREE.Mesh(new THREE.BufferGeometry(), additive(BOLT_VERTEX, BOLT_FRAGMENT, uniforms));
    this.#bolt.frustumCulled = false;
    this.#lights = this.#makeLights(options.towns, uniforms);
    this.#quakes = new THREE.Mesh(quads(["aQuake", 4], ["aWhen", 2], 0), additive(QUAKE_VERTEX, QUAKE_FRAGMENT, uniforms));
    this.#quakes.frustumCulled = false;
    this.#mostTrees = modest ? 9000 : 16_000;
    this.#woods = new THREE.Mesh(new THREE.InstancedBufferGeometry(), new THREE.ShaderMaterial({ vertexShader: WOOD_VERTEX, fragmentShader: WOOD_FRAGMENT, uniforms }));
    this.#woods.frustumCulled = false;
    this.#scene.add(this.#seaMesh, this.#lights, this.#quakes, this.#woods);
    this.#scene.matrixWorldAutoUpdate = false;
    this.#scene.updateMatrixWorld();

    this.#clouds = new Clouds(uniforms, modest ? 0.7 : 1);

    const half = { type: THREE.HalfFloatType, depthBuffer: false } as const;
    const depth = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType);
    this.#targets = {
      world: new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthTexture: depth, samples: modest ? 0 : 4 }),
      clouds: new THREE.WebGLRenderTarget(1, 1, half),
      near: new THREE.WebGLRenderTarget(1, 1, half),
      scene: new THREE.WebGLRenderTarget(1, 1, { ...half, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }),
      drops: new THREE.WebGLRenderTarget(1, 1, half),
      mist: new THREE.WebGLRenderTarget(1, 1, half),
    };
    this.#shared.uWorld.value = this.#targets.world.texture;
    this.#shared.uDepth.value = depth;
    this.#shared.uClouds.value = this.#targets.clouds.texture;
    this.#shared.uNear.value = this.#targets.near.texture;
    this.#shared.uScene.value = this.#targets.scene.texture;
    this.#shared.uDrops.value = this.#targets.drops.texture;
    this.#shared.uMist.value = this.#targets.mist.texture;

    for (const [name, fragmentShader] of [
      ["sky", SKY_FRAGMENT],
      ["join", JOIN_FRAGMENT],
      ["glass", GLASS_FRAGMENT],
    ] as const)
      this.#pass(name, new THREE.Mesh(sheet(), new THREE.ShaderMaterial({ vertexShader: SCREEN_VERTEX, fragmentShader, uniforms, depthTest: false, depthWrite: false })));
    this.#pass(
      "gather",
      new THREE.Mesh(
        sheet(),
        new THREE.ShaderMaterial({ vertexShader: SCREEN_VERTEX, fragmentShader: MIST_FRAGMENT, uniforms, transparent: true, depthTest: false, depthWrite: false }),
      ),
    );
    this.#pass("far", this.#clouds.far);
    this.#pass("near", this.#clouds.near);
    this.#pass("fall", this.#falling);
    this.#pass("bolt", this.#bolt);

    this.#dropGeometry = quads(["aDrop", 4], undefined, MOST_DROPS);
    this.#wipeGeometry = quads(["aDrop", 4], undefined, MOST_DROPS + 64);
    const drops = new THREE.Mesh(
      this.#dropGeometry,
      new THREE.ShaderMaterial({
        vertexShader: DROP_VERTEX,
        fragmentShader: DROP_FRAGMENT,
        uniforms,
        transparent: true,
        depthTest: false,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneFactor,
      }),
    );
    const wipes = new THREE.Mesh(
      this.#wipeGeometry,
      new THREE.ShaderMaterial({ vertexShader: DROP_VERTEX, fragmentShader: WIPE_FRAGMENT, uniforms, transparent: true, depthTest: false }),
    );
    drops.frustumCulled = false;
    wipes.frustumCulled = false;
    this.#pass("drops", drops);
    this.#pass("wipes", wipes);
    this.#dropBuffer = instanced(this.#dropGeometry, "aDrop");
    this.#wipeBuffer = instanced(this.#wipeGeometry, "aDrop");

    this.#controls = new MapControls(this.#mapCamera, canvas, { x: 0, z: 0, distance: 1300, bearing: 0, tilt: 0 });
    for (const touch of ["pointerdown", "wheel"] as const)
      canvas.addEventListener(
        touch,
        () => {
          this.#framed = false;
          this.wake();
        },
        { passive: true },
      );
    this.setPlace(this.#place, true);
    new ResizeObserver(() => this.#resize()).observe(canvas);
    this.#resize();
    this.#frame(true);
    this.#last = performance.now();
    renderer.setAnimationLoop((now) => this.#tick(now));
  }

  #pass(name: string, mesh: THREE.Mesh): void {
    const scene = new THREE.Scene();
    mesh.frustumCulled = false;
    scene.add(mesh);
    this.#passes.set(name, scene);
  }

  #addLines(geometry: THREE.BufferGeometry, ink: THREE.Vector4): void {
    const uniforms = { ...this.#shared, uInk: { value: ink } };
    const lines = new THREE.LineSegments(
      geometry,
      new THREE.ShaderMaterial({ vertexShader: LINE_VERTEX, fragmentShader: LINE_FRAGMENT, uniforms, transparent: true, depthWrite: false }),
    );
    this.#lines.push(lines);
    this.#scene.add(lines);
    lines.updateMatrixWorld();
  }

  /** A disc of water that goes where the eye goes, fine underfoot and coarse at the horizon. */
  #makeSea(uniforms: Record<string, THREE.IUniform>): THREE.Mesh {
    const [rings, spokes] = [96, 128];
    const positions: number[] = [];
    const index: number[] = [];
    for (let ring = 0; ring <= rings; ring++) {
      const out = ring === 0 ? 0 : 0.35 * (1.1005 ** ring - 1) + ring * 0.11;
      for (let spoke = 0; spoke < spokes; spoke++) {
        const angle = ((spoke + (ring % 2) * 0.5) / spokes) * Math.PI * 2;
        positions.push(Math.cos(angle) * out, 0, Math.sin(angle) * out);
        if (ring === rings) continue;
        const [a, b] = [ring * spokes + spoke, ring * spokes + ((spoke + 1) % spokes)];
        index.push(a, b, a + spokes, b, b + spokes, a + spokes);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setIndex(index);
    const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({ vertexShader: SEA_VERTEX, fragmentShader: SEA_FRAGMENT, uniforms, side: THREE.DoubleSide }));
    mesh.frustumCulled = false;
    return mesh;
  }

  #makeFall(uniforms: Record<string, THREE.IUniform>, count: number): THREE.Mesh {
    const geometry = quads(["aDrop", 4], undefined, count);
    const drops = instanced(geometry, "aDrop");
    for (let index = 0; index < count; index++) drops.setXYZW(index, Math.random(), Math.random(), Math.random(), Math.random());
    geometry.instanceCount = count;
    return new THREE.Mesh(geometry, over(FALL_VERTEX, FALL_FRAGMENT, uniforms));
  }

  /** Each town as a scatter of lamps, thicker towards its middle. Where they fall is made up; the towns are not. */
  #makeLights(towns: WorldOptions["towns"], uniforms: Record<string, THREE.IUniform>): THREE.Points {
    const positions: number[] = [];
    const lamps: number[] = [];
    towns.forEach((town, order) => {
      const [x, y] = project([town.longitude, town.latitude]);
      const big =
        0.6 + Math.max(0, 2.4 - Math.hypot(town.longitude + 9.14, town.latitude - 38.75) * 5) + Math.max(0, 1.7 - Math.hypot(town.longitude + 8.61, town.latitude - 41.16) * 5);
      const count = Math.round(16 + big * 26);
      for (let index = 0; index < count; index++) {
        const angle = Math.random() * Math.PI * 2;
        const out = (Math.random() + Math.random() ** 3 * 2.4) * (0.9 + big * 1.5);
        const at: Point = [x + Math.cos(angle) * out, y + Math.sin(angle) * out];
        if (!this.#ground.dry(at)) continue;
        positions.push(at[0], this.#ground.at(at) + 0.12, -at[1]);
        const warm = Math.random();
        const bright = 0.35 + Math.random() ** 3 * 1.5;
        lamps.push(1.5 * bright, (0.92 + warm * 0.3) * bright, (0.45 + warm * 0.55) * bright, 0.16 + Math.random() * 0.2 + (index === 0 && order % 3 === 0 ? 0.3 : 0));
      }
    });
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute("aLight", new THREE.Float32BufferAttribute(lamps, 4));
    const points = new THREE.Points(geometry, additive(POINT_VERTEX, POINT_FRAGMENT, uniforms));
    points.frustumCulled = false;
    return points;
  }

  addIslands(areas: readonly Area[]): void {
    this.wake();
    for (const region of REGIONS.slice(1)) {
      const { geometry } = this.#ground.addIslands(areas, region);
      const mesh = new THREE.Mesh(geometry, this.#land);
      this.#scene.add(mesh);
      mesh.updateMatrixWorld();
      // The box is the drawn land's: every point of the piece is on it.
      const box = new THREE.Box3().setFromObject(mesh);
      this.#boxes.set(region, box);
    }
    this.paint(this.#painted);
    // Someone on an island was put down on the sea before the island was there.
    this.setPlace(this.#place, true);
    this.setShore(this.#shore);
  }

  addWater(water: Water): void {
    this.wake();
    this.#addLines(this.#ground.rivers(water), new THREE.Vector4(0.35, 0.68, 0.95, 0.42));
  }

  /** Stands the world at a place. The first time at once, and after that by flying there. */
  setPlace(place: { longitude: number; latitude: number }, atOnce = false): void {
    this.wake();
    this.#place = place;
    const point = project([place.longitude, place.latitude]);
    this.#focusGoal.set(point[0], this.#ground.at(point), -point[1]);
    if (atOnce) this.#focus.copy(this.#focusGoal);
    this.#boxes.get(regionOf(place.longitude))?.getCenter(this.#under).lerp(this.#focusGoal, 0.25);
    this.#plant();
  }

  /** Stands the woods round the place that was gone to. */
  #plant(): void {
    const trees = this.#ground.strew(this.#focusGoal, this.#mostTrees);
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute([-1.3, -1.3, 0, 1.3, -1.3, 0, 1.3, 1.3, 0, -1.3, 1.3, 0], 3));
    geometry.setIndex([0, 1, 2, 0, 2, 3]);
    geometry.setAttribute("aTree", new THREE.InstancedBufferAttribute(trees, 4));
    geometry.instanceCount = trees.length / 4;
    this.#woods.geometry.dispose();
    this.#woods.geometry = geometry;
  }

  setShore(shore: Shore): void {
    this.wake();
    this.#shore = shore;
    const start = project([shore.longitude, shore.latitude]);
    // The way out to sea: the side with the most open water.
    let best = -1;
    for (let bearing = 0; bearing < 360; bearing += 15) {
      let open = 0;
      for (let out = 2; out <= 44; out += 6) {
        const [x, y] = [start[0] + Math.sin(degToRad(bearing)) * out, start[1] + Math.cos(degToRad(bearing)) * out];
        if (!this.#ground.dry([x, y]) && x < 60) open += 1 + (45 - out) * 0.004;
      }
      if (open > best) {
        best = open;
        this.#seaward = bearing;
      }
    }
    // IPMA's point for a coast can lie on the land: walk out until the water starts.
    let out = -6;
    const along = (km: number): Point => [start[0] + Math.sin(degToRad(this.#seaward)) * km, start[1] + Math.cos(degToRad(this.#seaward)) * km];
    while (out < 40 && this.#ground.dry(along(out))) out += 0.5;
    const spot = along(out + 1.6);
    this.#beach.set(spot[0], 0, -spot[1]);
  }

  setTime(at: Date): void {
    this.wake();
    this.#at = at;
  }

  setWeather(weather: Partial<Weather>): void {
    this.wake();
    Object.assign(this.#wanted, weather);
  }

  /** How far down the page is: nought the sky, one the land, two the sea, three under the ground. */
  setLevel(level: number): void {
    this.wake();
    this.#level = level;
  }

  /** Leaves for the map, or comes down from it. */
  setMapped(mapped: boolean): void {
    this.wake();
    this.#mapped = mapped;
    this.#orbitGoal = mapped ? 1 : 0;
    this.#orbitSeconds = 1.5;
    this.#canvas.style.touchAction = mapped ? "none" : "";
    if (mapped && this.#framed) this.#frame(true);
  }

  /** Comes down from orbit, slowly, the first time. */
  arrive(): void {
    this.wake();
    if (this.#mapped) return;
    this.#orbitGoal = 0;
    this.#orbitSeconds = this.#still ? 0.01 : 3.4;
  }

  /** The number that stands in the sky: a picture of it, and the element of the page whose place it takes. */
  setFigure(picture: HTMLCanvasElement | undefined, element: HTMLElement | undefined): void {
    this.wake();
    this.#figure = element;
    if (picture === undefined) return;
    this.#shared.uFigure.value.dispose();
    const texture = new THREE.CanvasTexture(picture);
    texture.generateMipmaps = false;
    texture.minFilter = THREE.LinearFilter;
    this.#shared.uFigure.value = texture;
  }

  /** Where fires are seen burning, each to be drawn as the smoke that rises from it. */
  setFires(fires: readonly Fire[]): void {
    this.wake();
    this.#clouds.setSmoke(
      fires.map(({ longitude, latitude, sure }) => {
        const point = project([longitude, latitude]);
        return { at: new THREE.Vector3(point[0], this.#ground.at(point), -point[1]), strength: sure ? 1 : 0.6 };
      }),
    );
  }

  setQuakes(quakes: readonly Quake[]): void {
    this.wake();
    const geometry = quads(["aQuake", 4], ["aWhen", 2], quakes.length);
    const [places, when] = [instanced(geometry, "aQuake"), instanced(geometry, "aWhen")];
    quakes.forEach((quake, index) => {
      const [x, y] = project([quake.longitude, quake.latitude]);
      places.setXYZW(index, x, -1 - quake.depth * DEPTH, -y, quake.magnitude);
      when.setXY(index, quake.recent, (index * 0.618) % 1);
    });
    geometry.instanceCount = quakes.length;
    this.#quakes.geometry.dispose();
    this.#quakes.geometry = geometry;
  }

  /** A finger on the glass, in CSS pixels from the top left. */
  touch(x: number, y: number, radius: number): void {
    this.wake();
    const [glassX, glassY] = [x, this.#shared.uGlass.value.y - y];
    if (this.#pointer !== undefined) {
      const [lastX, lastY] = this.#pointer;
      const steps = Math.min(12, Math.ceil(Math.hypot(glassX - lastX, glassY - lastY) / (radius * 0.4)));
      for (let step = 1; step <= steps; step++) this.#wipeAt(lerp(lastX, glassX, step / steps), lerp(lastY, glassY, step / steps), radius);
    } else this.#wipeAt(glassX, glassY, radius);
    this.#pointer = [glassX, glassY];
  }

  release(): void {
    this.#pointer = undefined;
  }

  #wipeAt(x: number, y: number, radius: number): void {
    if (this.#wipes.length < 60) this.#wipes.push([x, y, radius]);
    this.#drops.wipe(x, y, radius);
  }

  /** Leans the eye a little, from minus one to one each way: the pointer's place, or the phone's tilt. */
  sway(x: number, y: number): void {
    this.wake();
    this.#sway = [clamp(x, -1, 1), clamp(y, -1, 1)];
  }

  // The map, for the layers.

  /** Where a place falls on the screen, in CSS pixels; nothing when it is out of sight. */
  toScreen(longitude: number, latitude: number): [x: number, y: number] | undefined {
    const point = project([longitude, latitude]);
    const at = new THREE.Vector3(point[0], this.#ground.at(point), -point[1]).project(this.#camera);
    if (at.z > 1 || Math.abs(at.x) > 1.05 || Math.abs(at.y) > 1.05) return undefined;
    return [((at.x + 1) / 2) * this.#canvas.clientWidth, ((1 - at.y) / 2) * this.#canvas.clientHeight];
  }

  /** Called after every frame. Returns how to stop being called. */
  onMove(listener: () => void): () => void {
    this.#moved.add(listener);
    return () => void this.#moved.delete(listener);
  }

  paint(colourAt: ((point: Point, into: THREE.Color) => void) | undefined): void {
    this.wake();
    this.#painted = colourAt;
    if (colourAt === undefined) return;
    const colour = new THREE.Color();
    for (const { geometry, points } of this.#ground.pieces) {
      const colours = geometry.getAttribute("color");
      for (let index = 0; index < points.length / 3; index++) {
        colourAt([points[index * 3] ?? 0, points[index * 3 + 1] ?? 0], colour);
        colours.setXYZ(index, colour.r, colour.g, colour.b);
      }
      colours.needsUpdate = true;
    }
  }

  setCover(top: number, bottom: number): void {
    this.wake();
    this.#cover = { top, bottom };
    if (this.#framed) this.#frame(false);
  }

  show(region: Region): void {
    this.wake();
    this.#region = region;
    this.#framed = true;
    this.#frame(false);
  }

  /** Looks straight down on the whole of the part shown, north up: how a weather map is read. */
  #frame(atOnce: boolean): void {
    const box = this.#boxes.get(this.#region) ?? this.#ground.box;
    const middle = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const height = Math.max(1, this.#canvas.clientHeight);
    const free = Math.max(0.3, 1 - (this.#cover.top + this.#cover.bottom) / height);
    const slope = Math.tan(degToRad(this.#mapCamera.fov) / 2);
    const distance = Math.max((size.z * 1.09) / (2 * free * slope), (size.x * 1.2) / (2 * slope * this.#mapCamera.aspect));
    // Kilometres a pixel is worth from there, to put the middle of what is shown in the middle of what is free.
    const perPixel = (2 * distance * slope) / height;
    const view: View = { x: middle.x, z: middle.z + ((this.#cover.bottom - this.#cover.top) / 2) * perPixel, distance, bearing: 0, tilt: 0 };
    this.#controls.middle = { x: view.x, z: view.z };
    this.#controls.goal.bearing -= Math.round(this.#controls.goal.bearing / (2 * Math.PI)) * 2 * Math.PI;
    this.#controls.flyTo(view, atOnce || this.#still ? 1 : 0.006);
  }

  #resize(): void {
    this.wake();
    const { clientWidth: width, clientHeight: height } = this.#canvas;
    if (width === 0 || height === 0) return;
    const ratio = Math.min(window.devicePixelRatio, 2);
    this.#renderer.setPixelRatio(ratio);
    this.#renderer.setSize(width, height, false);
    this.#shared.uGlass.value.set(width, height);
    this.#drops.width = width;
    this.#drops.height = height;
    for (const camera of [this.#camera, this.#mapCamera]) {
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    }
    this.#targets.drops.setSize(Math.ceil(width * 0.75), Math.ceil(height * 0.75));
    this.#targets.mist.setSize(Math.ceil(width / 3), Math.ceil(height / 3));
    this.#renderer.setRenderTarget(this.#targets.mist);
    this.#renderer.clear();
    this.#sizeWorld();
    if (this.#framed) this.#frame(true);
  }

  /** The world is drawn in as many pixels as the device keeps up with. */
  #sizeWorld(): void {
    const { x: width, y: height } = this.#shared.uGlass.value;
    const full = width * height * Math.min(window.devicePixelRatio, 2) ** 2;
    const share = Math.sqrt(Math.min(1, BUDGET / full)) * this.#scale * Math.min(window.devicePixelRatio, 2);
    const [w, h] = [Math.max(2, Math.round(width * share)), Math.max(2, Math.round(height * share))];
    this.#targets.world.setSize(w, h);
    this.#targets.scene.setSize(w, h);
    this.#targets.clouds.setSize(Math.ceil(w / 2), Math.ceil(h / 2));
    this.#targets.near.setSize(Math.ceil(w / 2), Math.ceil(h / 2));
  }

  /** Watches how long frames take and gives up sharpness before smoothness. */
  #govern(elapsed: number): void {
    if (elapsed > 0.2) return;
    this.#slow += elapsed;
    if (++this.#frames < 45) return;
    const mean = this.#slow / this.#frames;
    this.#frames = 0;
    this.#slow = 0;
    if (mean > 0.0225 && this.#scale > 0.45) this.#scale = Math.max(0.45, this.#scale * 0.85);
    else return;
    this.#sizeWorld();
  }

  /** Something is about to change, or a hand is on the page: draw every frame for a while. */
  wake(): void {
    this.#awake = performance.now() + 2500;
  }

  #tick(now: number): void {
    const since = now - this.#last;
    if (document.visibilityState === "hidden") {
      this.#last = now;
      return;
    }
    const busy = now < this.#awake || this.#orbit !== this.#orbitGoal || this.#now.rain + this.#now.snow > 0.05;
    // Drifting clouds are as good at half the pace, for half the battery.
    if (!busy && !this.#skipped && !this.#mapped) {
      this.#skipped = true;
      return;
    }
    if (!this.#skipped) this.#govern(since / 1000);
    this.#skipped = false;
    // On the map nothing moves by itself: it is drawn when the eye or the land has changed.
    if ((this.#mapped || this.#still) && !busy) {
      this.#controls.update(clamp(since, 0, 100));
      this.#last = now;
      if (this.#mapped && !this.#lastView.equals(this.#mapCamera.matrixWorld)) this.wake();
      return;
    }
    this.#last = now;
    this.#lastView.copy(this.#mapCamera.matrixWorld);
    this.draw(clamp(since / 1000, 0, 0.1));
  }

  /** Moves the world on by so many seconds and draws it. */
  draw(elapsed: number): void {
    this.#elapsed = elapsed;
    const shared = this.#shared;
    if (!this.#still) shared.uTime.value += elapsed;
    this.#settle(elapsed);
    this.#aim(elapsed);
    this.#shine();
    this.#storm(elapsed);
    this.#wet(elapsed);
    this.#render();
    for (const listener of this.#moved) listener();
  }

  /** Lets the weather, the hour and the place run after what was asked for. */
  #settle(elapsed: number): void {
    const [now, wanted] = [this.#now, this.#wanted];
    const quick = this.#still ? 0.01 : 0.9;
    for (const key of ["cover", "gloom", "rain", "snow", "fog", "storm", "wind", "temperature"] as const) now[key] = towards(now[key], wanted[key], elapsed, quick);
    now.windFrom += angle(wanted.windFrom - now.windFrom) * (1 - Math.exp(-elapsed / quick));
    this.#drawnAt = towards(this.#drawnAt, this.#at.getTime(), elapsed, this.#still ? 0.01 : 0.28);
    this.#focus.lerp(this.#focusGoal, 1 - Math.exp(-elapsed / (this.#still ? 0.01 : 0.9)));
    this.#orbit =
      Math.abs(this.#orbitGoal - this.#orbit) < elapsed / this.#orbitSeconds
        ? this.#orbitGoal
        : this.#orbit + (Math.sign(this.#orbitGoal - this.#orbit) * elapsed) / this.#orbitSeconds;

    const shared = this.#shared;
    shared.uCover.value = now.cover;
    shared.uGloom.value = now.gloom;
    shared.uRain.value = now.rain;
    shared.uSnowing.value = now.snow;
    shared.uWet.value = towards(shared.uWet.value, Math.min(1, now.rain * 1.6), elapsed, 2);
    shared.uSnow.value = now.snow;
    shared.uSnowLine.value = lerp(1350, 3200, smoothstep(now.temperature, 4, 16));
    const blow = degToRad(now.windFrom + 180);
    shared.uWind.value.set(Math.sin(blow), -Math.cos(blow)).multiplyScalar(0.25 + now.wind / 32);
    const month = new Date(this.#drawnAt).getUTCMonth() + new Date(this.#drawnAt).getUTCDate() / 31;
    shared.uDry.value = smoothstep(month, 5, 7.2) * (1 - smoothstep(month, 9, 11));
    const swell = degToRad(this.#shore.from + 180);
    shared.uSwell.value.set(Math.sin(swell), -Math.cos(swell));
    const atSea = smoothstep(this.#level, 1.3, 1.9);
    shared.uWaves.value = lerp(0.05, 0.05 + Math.min(9, this.#shore.waves) * 0.085, atSea);
  }

  /** The four places the eye rests at on its way down, and the way between them. */
  #pose(level: number): Pose {
    const tall = this.#camera.aspect < 0.8;
    const focus = this.#focus;
    const forward = new THREE.Vector3(Math.sin(degToRad(this.#heading)), 0, -Math.cos(degToRad(this.#heading)));
    const out = new THREE.Vector3(Math.sin(degToRad(this.#seaward)), 0, -Math.cos(degToRad(this.#seaward)));
    switch (level) {
      case 0: {
        const at = focus
          .clone()
          .addScaledVector(forward, -30)
          .setY(focus.y + 8.5);
        return {
          at,
          to: at
            .clone()
            .add(forward)
            .add(new THREE.Vector3(0, tall ? 0.14 : 0.1, 0)),
          fov: tall ? 62 : 50,
        };
      }
      case 1: {
        const at = focus
          .clone()
          .addScaledVector(forward, -21)
          .setY(focus.y + 15);
        return { at, to: focus.clone().addScaledVector(forward, 6), fov: tall ? 62 : 50 };
      }
      case 2: {
        const at = this.#beach.clone().setY(0.95 + this.#shore.waves * 0.06);
        return {
          at,
          to: at
            .clone()
            .add(out)
            .add(new THREE.Vector3(0, tall ? 0.16 : 0.07, 0)),
          fov: tall ? 66 : 52,
        };
      }
      default: {
        // Under the ground, far enough back to have the country's roots overhead.
        const back = new THREE.Vector3(-0.1, 0, 1).normalize();
        const about = this.#under;
        const at = about
          .clone()
          .addScaledVector(back, tall ? 640 : 430)
          .setY(tall ? -250 : -200);
        return { at, to: about.clone().setY(tall ? -120 : -70), fov: tall ? 52 : 44 };
      }
    }
  }

  #aim(elapsed: number): void {
    const level = clamp(this.#level, 0, 3);
    const from = Math.min(2, Math.floor(level));
    const [a, b] = [this.#pose(from), this.#pose(from + 1)];
    // Each stop holds for a while, so that what is read there is read in one place.
    const share = ease(clamp((level - from - 0.12) / 0.76, 0, 1));
    const camera = this.#camera;
    const at = a.at.lerp(b.at, share);
    // Going to the shore the eye rises over the hills between.
    if (from === 1) at.y += Math.sin(share * Math.PI) * Math.min(26, a.at.distanceTo(b.at) * 0.4 + 5);
    camera.position.copy(at);
    camera.up.set(0, 1, 0);
    camera.lookAt(a.to);
    const first = camera.quaternion.clone();
    camera.lookAt(b.to);
    // Both looks are taken from where the eye now is, except where that would turn it on its head.
    if (from !== 1) camera.quaternion.slerpQuaternions(first, camera.quaternion.clone(), share);
    else {
      const [start, end] = [this.#pose(1), this.#pose(2)];
      camera.position.copy(start.at);
      camera.lookAt(start.to);
      first.copy(camera.quaternion);
      camera.position.copy(end.at);
      camera.lookAt(end.to);
      camera.quaternion.slerpQuaternions(first, camera.quaternion.clone(), share);
      camera.position.copy(at);
    }
    let fov = lerp(a.fov, b.fov, share);
    const under = smoothstep(level, 2.35, 2.62);

    const loose = 1 - this.#orbit;
    camera.rotateY(-this.#sway[0] * 0.035 * loose);
    camera.rotateX(-this.#sway[1] * 0.022 * loose);
    if (!this.#still) camera.position.y += Math.sin(this.#shared.uTime.value * 0.5) * 0.05 * loose;

    this.#controls.update(elapsed * 1000);
    const orbit = ease(this.#orbit);
    if (orbit > 0) {
      const map = this.#mapCamera;
      // Down through the heights at an even rate, as a fall from orbit is seen: slow over the country, then all at once a place.
      const low = Math.max(1, camera.position.y);
      const height = Math.exp(lerp(Math.log(low), Math.log(Math.max(2, map.position.y)), orbit));
      const across = (height - low) / Math.max(1, map.position.y - low);
      camera.position.set(lerp(camera.position.x, map.position.x, across), height, lerp(camera.position.z, map.position.z, across));
      camera.quaternion.slerp(map.quaternion, ease(clamp(this.#orbit * 1.5, 0, 1)));
      fov = lerp(fov, map.fov, orbit);
      if (orbit === 1) camera.position.copy(map.position);
    }
    camera.fov = fov;
    camera.near = clamp(Math.abs(camera.position.y) * 0.03, 0.06, 12);
    camera.far = 5200;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();

    const shared = this.#shared;
    shared.uEye.value.copy(camera.position);
    shared.uCentre.value.set(camera.position.x, 0, camera.position.z);
    shared.uUnproject.value.copy(camera.matrixWorld).multiply(camera.projectionMatrixInverse);
    shared.uPlanes.value.set(camera.near, camera.far);
    shared.uUnder.value = under * (1 - orbit);
    shared.uMap.value = towards(shared.uMap.value, this.#mapped && this.#orbit > 0.5 ? 1 : 0, elapsed, this.#still ? 0.01 : 0.35);
    shared.uPainted.value = towards(shared.uPainted.value, this.#mapped && this.#painted !== undefined ? 1 : 0, elapsed, 0.2);
    shared.uRise.value = (1 - smoothstep(this.#orbit, 0.55, 0.9)) * (1 - under);
    // The higher the eye, the thinner the air it looks through; under the ground there is none.
    const thick = lerp(0.0052, 0.03, this.#now.fog) + this.#now.rain * 0.006 + this.#now.snow * 0.012;
    shared.uHaze.value = (thick / (1 + Math.max(0, camera.position.y - 20) * 0.02)) * (1 - shared.uMap.value);
    shared.uPixels.value = this.#targets.world.height / (2 * Math.tan(degToRad(fov) / 2));
    shared.uReading.value = smoothstep(level, 0.35, 0.95) * (1 - 0.42 * smoothstep(level, 1.5, 1.95)) * (1 - 0.7 * smoothstep(level, 2.5, 2.95)) * (1 - orbit);
    shared.uDim.value = lerp(0.66, 0.78, smoothstep(level, 1.5, 2));
    this.#seaMesh.visible = under < 0.5;
    this.#woods.visible = shared.uRise.value > 0.01;
    this.#quakes.visible = under > 0.01;
    for (const line of this.#lines) line.visible = shared.uMap.value > 0.01 || under > 0.01;
  }

  /** Puts the sun and the moon where they stand and colours the air to match. */
  #shine(): void {
    const { longitude, latitude } = this.#place;
    const at = new Date(this.#drawnAt);
    const sun = sunPosition(at, longitude, latitude);
    const moon = moonPosition(at, longitude, latitude);
    const shared = this.#shared;
    const [now] = [this.#now];
    mixLight(this.#light, sun.elevation, now.cover, now.gloom, now.fog);
    // A high sun is drawn lower than it stands, or it would seldom be in the picture.
    const lowered = (elevation: number): number => (elevation > 0 ? elevation * 0.52 : elevation);
    aimAt(shared.uSun.value, lowered(sun.elevation), sun.azimuth);
    aimAt(shared.uMoon.value, lowered(moon.elevation), moon.azimuth);
    aimAt(shared.uKey.value, sun.elevation, sun.azimuth);
    shared.uNight.value = 1 - smoothstep(sun.elevation, -12, -3);
    shared.uLit.value = (1 - smoothstep(sun.elevation, -7, 1.5)) * 1.15 * (1 - shared.uMap.value) + now.gloom * 0.25 * (1 - shared.uMap.value);
    shared.uStarTurn.value = ((this.#drawnAt / 3_600_000) % 23.934) * 0.2625;
    const night = sun.elevation < -4;
    const cast = shared.uCastSide.value;
    aimAt(cast, night ? Math.max(12, lowered(moon.elevation)) : Math.max(5, sun.elevation), night && moon.elevation > -2 ? moon.azimuth : sun.azimuth);
    if (night) {
      const full = clamp(shared.uMoon.value.dot(shared.uKey.value) * -0.5 + 0.5, 0, 1) * smoothstep(moon.elevation, -2, 10);
      this.#light.sun.setRGB(0.3, 0.37, 0.52).multiplyScalar(0.12 + full * 0.75);
      this.#light.ambient.multiplyScalar(1 + full * 0.35);
    }
    this.#light.ambient.addScalar(shared.uFlash.value * 0.55);

    // The eye turns with the sun, so that whatever is lighting the place is in the picture.
    const lead = night && moon.elevation > 2 ? moon.azimuth : night ? 200 : sun.azimuth;
    const wide = this.#camera.aspect > 1;
    const wanted = lead + (lead > 180 ? -1 : 1) * (wide ? 15 : 7);
    const turn = angle(wanted - this.#heading);
    this.#heading = (this.#heading + turn * (this.#still ? 1 : 0.045) + 360) % 360;

    const projected = shared.uSun.value.clone().multiplyScalar(1000).add(this.#camera.position).project(this.#camera);
    const ahead = shared.uSun.value.dot(this.#camera.getWorldDirection(new THREE.Vector3())) > 0;
    shared.uSunAt.value.set(projected.x * 0.5 + 0.5, projected.y * 0.5 + 0.5);
    const off = Math.max(0, Math.abs(projected.x) - 1, Math.abs(projected.y) - 1);
    shared.uGlare.value = ahead
      ? smoothstep(sun.elevation, -1.5, 4) *
        (1 - smoothstep(now.cover, 0.4, 0.8)) *
        (1 - now.fog) *
        (1 - smoothstep(off, 0, 0.7)) *
        (1 - this.#orbit) *
        (1 - shared.uUnder.value) *
        (1 + smoothstep(now.temperature, 28, 40) * 0.5)
      : 0;
    const day = smoothstep(sun.elevation, -6, 6);
    shared.uFigureTint.value.setRGB(lerp(0.86, 1.04, day), lerp(0.9, 1.03, day), lerp(1.02, 1, day));
  }

  /** Lightning: a bolt at random within sight, its cloud lit from inside, never more than one every few seconds. */
  #storm(elapsed: number): void {
    const shared = this.#shared;
    this.#strike += elapsed;
    this.#nextBolt -= elapsed * smoothstep(this.#now.storm, 0.4, 0.9);
    if (this.#nextBolt <= 0 && this.#orbit < 0.3 && !this.#still) {
      this.#nextBolt = 4.2 + Math.random() * 5;
      this.#strike = 0;
      const look = this.#camera.getWorldDirection(new THREE.Vector3()).setY(0).normalize();
      const side = new THREE.Vector3(-look.z, 0, look.x);
      const km = 32 + Math.random() * 50;
      const spot = this.#camera.position
        .clone()
        .addScaledVector(look, km)
        .addScaledVector(side, (Math.random() - 0.5) * km * 0.75 * Math.min(1.2, this.#camera.aspect));
      const top = 22 + Math.random() * 6;
      shared.uFlashAt.value.set(spot.x, top, spot.z);
      this.#bolt.geometry.dispose();
      this.#bolt.geometry = strike(spot.setY(top), this.#ground.at([spot.x, -spot.z]), side, km);
      this.onStrike?.(km);
    }
    // A stroke, a breath, and a second weaker one down the same path.
    const since = this.#strike;
    const pulse = Math.exp(-since * 11) + (since > 0.16 ? Math.exp(-(since - 0.16) * 6) * 0.65 : 0);
    shared.uFlash.value = pulse * 0.7 * smoothstep(this.#now.storm, 0.2, 0.6);
    shared.uBolt.value = clamp(pulse * 1.5, 0, 1);
    this.#bolt.visible = pulse > 0.02;
  }

  /** What the weather does to the glass. */
  #wet(elapsed: number): void {
    const [now, shared] = [this.#now, this.#shared];
    const out = (1 - smoothstep(this.#orbit, 0.05, 0.5)) * (1 - shared.uUnder.value);
    const rain = now.rain * out;
    if (!this.#still) this.#drops.step(Math.min(elapsed, 0.05), rain, clamp(shared.uWind.value.x * 0.6, -1, 1));
    else if (this.#drops.drops.length === 0 && rain > 0.3) for (let step = 0; step < 120; step++) this.#drops.step(0.05, rain, 0);
    const drops = this.#drops.drops;
    let count = 0;
    for (const drop of drops) this.#dropBuffer.setXYZW(count++, drop.x, drop.y, drop.size * (1 + drop.spread * 0.25) * out, drop.stretch);
    this.#dropGeometry.instanceCount = count;
    this.#dropBuffer.needsUpdate = true;
    let wiped = 0;
    for (const drop of drops) if (drop.speed > 0) this.#wipeBuffer.setXYZW(wiped++, drop.x, drop.y + drop.size, drop.size * 0.72, 0);
    for (const [x, y, size] of this.#wipes) this.#wipeBuffer.setXYZW(wiped++, x, y, size * 0.6, 0);
    this.#wipes.length = 0;
    this.#wipeGeometry.instanceCount = wiped;
    this.#wipeBuffer.needsUpdate = true;
    const mist = Math.max(rain * 0.72, now.fog * 0.6, now.snow * 0.4) * out;
    const level = Math.round(mist * 100) / 100;
    shared.uGather.value.set(level, this.#still ? 1 : clamp(elapsed * (level > 0.02 ? 0.22 : 0.6), 0.004, 1));
    shared.uFrost.value = towards(shared.uFrost.value, smoothstep(4.5 - now.temperature, 0, 8) * out * (1 - rain), elapsed, this.#still ? 0.01 : 2.5);
    const day = smoothstep(this.#shared.uSun.value.y, 0.05, 0.3);
    shared.uHeat.value = smoothstep(now.temperature, 30, 38) * day * out;

    const box = this.#figure?.getBoundingClientRect();
    const { x: width, y: height } = shared.uGlass.value;
    if (box === undefined || box.bottom < -40 || box.top > height) shared.uFigureShown.value = 0;
    else {
      shared.uFigureBox.value.set(box.left / width, 1 - box.bottom / height, box.width / width, box.height / height);
      shared.uFigureShown.value = 1 - smoothstep(this.#orbit, 0.04, 0.3);
    }
  }

  #render(): void {
    const { world, clouds, near, scene, drops, mist } = this.#targets;
    const renderer = this.#renderer;
    const orbiting = this.#shared.uRise.value < 0.01;
    this.#clouds.update(
      this.#camera,
      { cover: this.#now.cover, storm: this.#now.storm, wind: [this.#shared.uWind.value.x * 0.16, this.#shared.uWind.value.y * 0.16] },
      this.#still ? 0 : this.#elapsed,
      this.#shared.uFigureShown.value > 0 ? 46 : -1,
      this.#shared.uSun.value,
      this.#shared.uCastSide.value,
    );
    const pass = (name: string, camera: THREE.Camera): void => {
      const made = this.#passes.get(name);
      if (made !== undefined) renderer.render(made, camera);
    };
    renderer.setRenderTarget(world);
    renderer.clear(false, true, false);
    pass("sky", this.#screen);
    renderer.render(this.#scene, this.#camera);

    renderer.setClearColor(0x000000, 0);
    renderer.setRenderTarget(clouds);
    renderer.clear(true, false, false);
    if (!orbiting) pass("far", this.#camera);
    renderer.setRenderTarget(near);
    renderer.clear(true, false, false);
    if (!orbiting) {
      if (this.#bolt.visible) pass("bolt", this.#camera);
      pass("near", this.#camera);
      if (Math.max(this.#now.rain, this.#now.snow) > 0.02 && this.#orbit < 0.4) pass("fall", this.#camera);
    }
    renderer.setRenderTarget(scene);
    pass("join", this.#screen);

    renderer.setRenderTarget(drops);
    renderer.clear(true, false, false);
    if (this.#dropGeometry.instanceCount > 0) pass("drops", this.#screen);
    renderer.setRenderTarget(mist);
    pass("gather", this.#screen);
    if (this.#wipeGeometry.instanceCount > 0) pass("wipes", this.#screen);

    renderer.setRenderTarget(null);
    pass("glass", this.#screen);
  }
}

/** Two hundred and fifty-six random values a side, which the shaders blend between. */
function noisePicture(): THREE.DataTexture {
  const side = 256;
  const values = new Uint16Array(side * side);
  for (let index = 0; index < values.length; index++) values[index] = THREE.DataUtils.toHalfFloat(Math.random());
  const picture = new THREE.DataTexture(values, side, side, THREE.RedFormat, THREE.HalfFloatType);
  picture.wrapS = THREE.RepeatWrapping;
  picture.wrapT = THREE.RepeatWrapping;
  picture.magFilter = THREE.LinearFilter;
  picture.minFilter = THREE.LinearFilter;
  picture.needsUpdate = true;
  return picture;
}

/** The shorter way round to an angle, in degrees. */
const angle = (degrees: number): number => ((((degrees + 180) % 360) + 360) % 360) - 180;

function aimAt(into: THREE.Vector3, elevation: number, azimuth: number): void {
  const [up, round] = [degToRad(elevation), degToRad(azimuth)];
  into.set(Math.sin(round) * Math.cos(up), Math.sin(up), -Math.cos(round) * Math.cos(up));
}

/** One triangle that covers the screen. */
function sheet(): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  return geometry;
}

type Attribute = [name: string, size: number];

/** A square drawn as many times as there are things, each with numbers of its own. */
function quads(first: Attribute, second: Attribute | undefined, count: number): THREE.InstancedBufferGeometry {
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  for (const attribute of [first, second]) {
    if (attribute === undefined) continue;
    const [name, size] = attribute;
    geometry.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, count) * size), size).setUsage(THREE.DynamicDrawUsage));
  }
  geometry.instanceCount = 0;
  return geometry;
}

function instanced(geometry: THREE.InstancedBufferGeometry, name: string): THREE.InstancedBufferAttribute {
  const attribute = geometry.getAttribute(name);
  if (!(attribute instanceof THREE.InstancedBufferAttribute)) throw new Error(`the geometry has no ${name}`);
  return attribute;
}

const additive = (vertexShader: string, fragmentShader: string, uniforms: Record<string, THREE.IUniform>): THREE.ShaderMaterial =>
  new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
  });

const over = (vertexShader: string, fragmentShader: string, uniforms: Record<string, THREE.IUniform>): THREE.ShaderMaterial =>
  new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
  });

/** A bolt from a cloud to the ground: a line broken in half again and again, with branches that die out. */
function strike(top: THREE.Vector3, ground: number, side: THREE.Vector3, km: number): THREE.BufferGeometry {
  const positions: number[] = [];
  const powers: number[] = [];
  const ribbon = (path: readonly THREE.Vector3[], width: number, power: number): void => {
    for (let index = 0; index < path.length - 1; index++) {
      const [a, b] = [path[index], path[index + 1]];
      if (a === undefined || b === undefined) continue;
      const [from, to] = [power * (1 - (index / path.length) * (width < 0.1 ? 1 : 0.2)), power * (1 - ((index + 1) / path.length) * (width < 0.1 ? 1 : 0.2))];
      const [l, r] = [side.clone().multiplyScalar(-width), side.clone().multiplyScalar(width)];
      for (const [corner, off, strength] of [
        [a, l, from],
        [a, r, from],
        [b, l, to],
        [a, r, from],
        [b, r, to],
        [b, l, to],
      ] as const) {
        positions.push(corner.x + off.x, corner.y, corner.z + off.z);
        powers.push(strength);
      }
    }
  };
  const broken = (from: THREE.Vector3, to: THREE.Vector3, swing: number, depth: number): THREE.Vector3[] => {
    if (depth === 0) return [from, to];
    const middle = from
      .clone()
      .lerp(to, 0.4 + Math.random() * 0.2)
      .addScaledVector(side, (Math.random() - 0.5) * swing);
    return [...broken(from, middle, swing * 0.55, depth - 1), ...broken(middle, to, swing * 0.55, depth - 1).slice(1)];
  };
  const foot = top
    .clone()
    .addScaledVector(side, (Math.random() - 0.5) * 9)
    .setY(ground);
  const trunk = broken(top, foot, 6, 6);
  const width = 0.0016 * km;
  ribbon(trunk, width, 1);
  for (let branch = 0; branch < 7; branch++) {
    const start = trunk[Math.floor(Math.random() * trunk.length * 0.75)];
    if (start === undefined) continue;
    const end = start.clone().addScaledVector(side, (Math.random() - 0.5) * 16);
    end.y = Math.max(ground + 1, start.y - 2 - Math.random() * 8);
    ribbon(broken(start, end, 3, 4), width * 0.45, 0.5);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("aPower", new THREE.Float32BufferAttribute(powers, 1));
  return geometry;
}
