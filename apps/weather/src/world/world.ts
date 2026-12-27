import * as THREE from "three";
import type { Area } from "../areas.ts";
import { MapControls, type View } from "../map/controls.ts";
import { moonPosition } from "../moon.ts";
import { REGIONS, type Region } from "../regions.ts";
import { sunPosition } from "../sun.ts";
import type { Terrain, Water } from "../terrain/format.ts";
import { densify, type Point, type Position, project, unproject } from "../terrain/geometry.ts";
import { Clouds } from "./clouds.ts";
import { Drops, MOST_DROPS } from "./drops.ts";
import { Ground } from "./ground.ts";
import { mixLight, newLight } from "./light.ts";
import { type Photograph, WHOLE_AT } from "./photograph.ts";
import {
  BOLT_FRAGMENT,
  BOLT_VERTEX,
  CAR_VERTEX,
  DROP_FRAGMENT,
  DROP_VERTEX,
  FALL_FRAGMENT,
  FALL_VERTEX,
  GLASS_FRAGMENT,
  HOUSE_FRAGMENT,
  HOUSE_VERTEX,
  JOIN_FRAGMENT,
  LAND_FRAGMENT,
  LAND_VERTEX,
  LINE_FRAGMENT,
  LINE_VERTEX,
  MIST_FRAGMENT,
  POINT_FRAGMENT,
  POINT_VERTEX,
  SCREEN_VERTEX,
  SEA_FRAGMENT,
  SEA_VERTEX,
  SKY_FRAGMENT,
  WIPE_FRAGMENT,
  WOOD_FRAGMENT,
  WOOD_VERTEX,
} from "./shaders.ts";

/**
 * The world the whole site is. One picture fills the screen: the country's own ground under a sky
 * that has the hour's sun, moon and colours and the weather's clouds, seen through a pane of glass
 * that gets wet, mists over and freezes. The page tells it when and in what weather; the hand
 * moves about it as about any map, from orbit down to among the trees.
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

export interface Fire {
  longitude: number;
  latitude: number;
  /** Whether the satellite is sure of it, or only thinks so. */
  sure: boolean;
}

interface WorldOptions {
  terrain: Terrain;
  photograph: Photograph;
  /** The islands' towns, to light at night: the photograph says where the mainland's are. */
  towns: readonly { longitude: number; latitude: number }[];
  /** For someone who asked for less motion: the world is drawn still. */
  still: boolean;
}

/** The most pixels the world is drawn in, however many the screen has: the glass over it is always sharp. */
const BUDGET = 950_000;
const { clamp, lerp, smoothstep, degToRad } = THREE.MathUtils;
/** How a place is looked at when it is gone to: from low enough for hills to stand up and clouds to be overhead. */
const CLOSE = { distance: 31, tilt: degToRad(72) };
/** Farther than this the whole country is being looked at, and going to a place comes down to it. */
const LOW_KM = 130;
/** How far from the middle of the view trees and houses are stood. */
const [WOODS_KM, HOUSES_KM] = [46, 28];
/** How far cars are seen, how many kilometres of road there are to each, and the most there are. */
const CARS = { reach: 44, apart: 0.5, most: 5000 };

const towards = (now: number, goal: number, elapsed: number, seconds: number): number => now + (goal - now) * (1 - Math.exp(-elapsed / seconds));

export class World {
  readonly #canvas: HTMLCanvasElement;
  readonly #renderer: THREE.WebGLRenderer;
  readonly #still: boolean;
  readonly #ground: Ground;
  readonly #scene = new THREE.Scene();
  readonly #camera = new THREE.PerspectiveCamera(46, 1, 0.05, 5200);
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
    uMap: { value: 0 },
    uPainted: { value: 0 },
    uForeign: { value: 0 },
    /** The photograph of the ground, for the land that has one. */
    uWhole: { value: new THREE.Texture() },
    uWholeMasks: { value: new THREE.Texture() },
    uWholeAt: { value: WHOLE_AT },
    uPhotographed: { value: 0 },
    uTile: { value: new THREE.Texture() },
    uTileMasks: { value: new THREE.Texture() },
    uTileAt: { value: new THREE.Vector4(0, 0, 1, 1) },
    uTileIn: { value: 0 },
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
    uGlass: { value: new THREE.Vector2(1, 1) },
    uGather: { value: new THREE.Vector2() },
    uWorld: { value: new THREE.Texture() },
    uClouds: { value: new THREE.Texture() },
    uNear: { value: new THREE.Texture() },
    uScene: { value: new THREE.Texture() },
    uDrops: { value: new THREE.Texture() },
    uMist: { value: new THREE.Texture() },
    uSunAt: { value: new THREE.Vector2(-1, -1) },
    uGlare: { value: 0 },
    uFrost: { value: 0 },
    uHeat: { value: 0 },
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
  readonly #lines: THREE.Object3D[] = [];
  readonly #lights: THREE.Points;
  readonly #towns: WorldOptions["towns"];
  readonly #woods: THREE.Mesh<THREE.InstancedBufferGeometry>;
  readonly #cars: THREE.Points;
  /** Where the busiest roads run. */
  #traffic: readonly (readonly Point[])[] = [];
  readonly #houses: THREE.Mesh<THREE.InstancedBufferGeometry>;
  readonly #photograph: Photograph;
  readonly #mostTrees: number;
  readonly #mostHouses: number;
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
  /** Where the woods were last planted about. */
  readonly #planted = new THREE.Vector3(Infinity, 0, 0);
  /** Whether a layer is laid over the land. */
  #layered = false;
  /** How far above the clouds the eye is: nought among them, one where none is drawn. */
  #high = 1;
  #region: Region = "Continente";
  #cover = { top: 120, bottom: 24 };
  #framed = true;
  #painted: ((point: Point, into: THREE.Color) => void) | undefined;
  #nextBolt = 2;
  #strike = 9;
  #scale = 1;
  #slow = 0;
  #elapsed = 0;
  #frames = 0;
  #last = 0;
  #pointer: [x: number, y: number] | undefined;
  /** Until when the world is drawn at full pace. */
  #awake = 0;
  #skipped = false;
  readonly #lastView = new THREE.Matrix4();
  /** Called when lightning strikes, with how far off it is in kilometres. */
  onStrike: ((km: number) => void) | undefined;
  /** Called when the map is tapped, with where. */
  onTap: ((position: Position | undefined) => void) | undefined;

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
    this.#photograph = options.photograph;
    this.#shared.uWhole.value = this.#photograph.whole;
    this.#shared.uWholeMasks.value = this.#photograph.wholeMasks;
    this.#photograph.onArrive = () => {
      this.#planted.setX(Infinity);
      this.wake();
    };
    for (const { column, row, geometry } of this.#ground.squares) {
      const square = { ...uniforms, ...this.#photograph.square(column, row), uPhotographed: { value: 1 } };
      this.#scene.add(
        new THREE.Mesh(
          geometry,
          new THREE.ShaderMaterial({ vertexShader: LAND_VERTEX, fragmentShader: LAND_FRAGMENT, uniforms: square, vertexColors: true, side: THREE.DoubleSide }),
        ),
      );
    }
    this.#scene.add(new THREE.Mesh(this.#ground.abroad, abroad));
    this.#addLines(this.#ground.borders, new THREE.Vector4(1, 1, 1, 0.3));

    this.#seaMesh = this.#makeSea(uniforms);
    this.#falling = this.#makeFall(uniforms, modest ? 1100 : 1900);
    this.#bolt = new THREE.Mesh(new THREE.BufferGeometry(), additive(BOLT_VERTEX, BOLT_FRAGMENT, uniforms));
    this.#bolt.frustumCulled = false;
    this.#towns = options.towns;
    this.#lights = new THREE.Points(new THREE.BufferGeometry(), additive(POINT_VERTEX, POINT_FRAGMENT, uniforms));
    this.#lights.frustumCulled = false;
    this.#mostTrees = modest ? 14_000 : 30_000;
    this.#mostHouses = modest ? 3500 : 8000;
    this.#houses = new THREE.Mesh(
      new THREE.InstancedBufferGeometry(),
      new THREE.ShaderMaterial({ vertexShader: HOUSE_VERTEX, fragmentShader: HOUSE_FRAGMENT, uniforms, side: THREE.DoubleSide }),
    );
    this.#houses.frustumCulled = false;
    this.#cars = new THREE.Points(new THREE.BufferGeometry(), additive(CAR_VERTEX, POINT_FRAGMENT, uniforms));
    this.#cars.frustumCulled = false;
    this.#woods = new THREE.Mesh(new THREE.InstancedBufferGeometry(), new THREE.ShaderMaterial({ vertexShader: WOOD_VERTEX, fragmentShader: WOOD_FRAGMENT, uniforms }));
    this.#woods.frustumCulled = false;
    this.#scene.add(this.#seaMesh, this.#lights, this.#woods, this.#houses, this.#cars);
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

    this.#controls = new MapControls(this.#camera, canvas, { x: 0, z: 0, distance: 1150, bearing: 0, tilt: 0 });
    this.#controls.heightAt = (x, z) => this.#ground.at([x, -z]);
    this.#controls.onTap = (x, y) => this.onTap?.(this.#placeUnder(x, y));
    for (const touch of ["pointerdown", "wheel"] as const)
      canvas.addEventListener(
        touch,
        () => {
          this.#framed = false;
          this.wake();
        },
        { passive: true },
      );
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
  #lightTowns(): void {
    const positions: number[] = [];
    const lamps: number[] = [];
    this.#towns.forEach((town, order) => {
      const [x, y] = project([town.longitude, town.latitude]);
      const count = 40;
      for (let index = 0; index < count; index++) {
        const angle = Math.random() * Math.PI * 2;
        const out = (Math.random() + Math.random() ** 3 * 2.4) * 1.8;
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
    this.#lights.geometry.dispose();
    this.#lights.geometry = geometry;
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
    this.#lightTowns();
    this.paint(this.#painted);
    this.#planted.setX(Infinity);
  }

  addWater(water: Water): void {
    this.wake();
    this.#addLines(this.#ground.rivers(water), new THREE.Vector4(0.35, 0.68, 0.95, 0.42));
  }

  addTraffic(lines: readonly (readonly Point[])[]): void {
    this.#traffic = lines;
    this.#planted.setX(Infinity);
  }

  /** Puts cars on the busy roads near what is being looked at. */
  #drive(): void {
    const { x, z } = this.#planted;
    const [from, to, cars]: [number[], number[], number[]] = [[], [], []];
    for (const line of this.#traffic) {
      const first = line[0];
      if (first === undefined || Math.hypot(first[0] - x, -first[1] - z) > CARS.reach * 1.6) continue;
      const stretch = densify(line, 0.7, false);
      for (let index = 0; index < stretch.length - 1; index++) {
        const [a, b] = [stretch[index], stretch[index + 1]];
        if (a === undefined || b === undefined || Math.hypot(a[0] - x, -a[1] - z) > CARS.reach) continue;
        const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (long < 0.02 || cars.length / 2 > CARS.most) continue;
        const [low, high] = [this.#ground.surfaceAt(a), this.#ground.surfaceAt(b)];
        for (const way of [1, -1]) {
          for (let left = long / CARS.apart + Math.random() * 0.999; left >= 1; left--) {
            from.push(a[0], low, -a[1]);
            to.push(b[0], high, -b[1]);
            cars.push(Math.random(), (way * (0.1 + Math.random() * 0.05)) / long);
          }
        }
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(from, 3));
    geometry.setAttribute("aFrom", new THREE.Float32BufferAttribute(from, 3));
    geometry.setAttribute("aTo", new THREE.Float32BufferAttribute(to, 3));
    geometry.setAttribute("aCar", new THREE.Float32BufferAttribute(cars, 2));
    this.#cars.geometry.dispose();
    this.#cars.geometry = geometry;
  }

  /** Whose hour and whose sun the world is drawn in. */
  setPlace(place: { longitude: number; latitude: number }): void {
    this.wake();
    this.#place = place;
  }

  /** Flies to a place, down to it when the whole country is being looked at, and at the height it is at when it is near already. */
  goTo(place: { longitude: number; latitude: number }, seconds = 2.6): void {
    this.wake();
    this.#framed = false;
    const [x, y] = project([place.longitude, place.latitude]);
    const { view } = this.#controls;
    const low = view.distance < LOW_KM && !this.#layered;
    // Not the middle of its islands, which may not have been drawn yet.
    this.#controls.middle = { x, z: -y };
    this.#controls.flyTo({ x, z: -y, ...(low ? { distance: view.distance, tilt: view.tilt } : CLOSE), bearing: low ? view.bearing : 0 }, this.#still ? 0 : seconds);
  }

  /** The place on the ground under a spot of the screen, if there is ground under it. */
  #placeUnder(clientX: number, clientY: number): Position | undefined {
    const hit = this.#controls.under(clientX, clientY);
    return hit === undefined ? undefined : unproject([hit.x, -hit.z]);
  }

  /** Nearer or farther by a factor, about the middle of the screen. */
  zoom(factor: number): void {
    this.wake();
    this.#framed = false;
    const { view } = this.#controls;
    this.#controls.flyTo({ ...view, distance: clamp(view.distance * factor, 9, 1250) }, this.#still ? 0 : 0.45);
  }

  /** Whether a hand has moved the map since the world last chose what to show. */
  get held(): boolean {
    return !this.#framed;
  }

  /** Turns the map back to have north at the top. */
  faceNorth(): void {
    this.wake();
    this.#controls.flyTo({ ...this.#controls.view, bearing: 0 }, this.#still ? 0 : 0.6);
  }

  /** Radians the view has turned clockwise from north. */
  get bearing(): number {
    return this.#controls.view.bearing;
  }

  /** Kilometres from the eye to the ground it looks at. */
  get distance(): number {
    return this.#controls.view.distance;
  }

  /** Stands the woods and the houses round what is being looked at, each where the map of the land's cover has them. */
  #plant(): void {
    const { wooded, built } = this.#photograph;
    const houses = this.#ground
      .strew(this.#planted, HOUSES_KM, this.#mostHouses, 5, (x, y) => built(x, y) ** 1.4 * 0.9)
      .filter((_, index, all) => (all[index - (index % 4) + 3] ?? 0) > 0);
    const homes = houseGeometry();
    homes.setAttribute("aHouse", new THREE.InstancedBufferAttribute(houses, 4));
    const dense = new Float32Array(houses.length / 4).map((_, index) => built(houses[index * 4] ?? 0, -(houses[index * 4 + 2] ?? 0)));
    homes.setAttribute("aDense", new THREE.InstancedBufferAttribute(dense, 1));
    homes.instanceCount = dense.length;
    this.#houses.geometry.dispose();
    this.#houses.geometry = homes;

    this.#drive();

    const trees = this.#ground.strew(this.#planted, WOODS_KM, this.#mostTrees, 2.2, (x, y) => wooded(x, y) * 0.95);
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute([-1.3, -1.3, 0, 1.3, -1.3, 0, 1.3, 1.3, 0, -1.3, 1.3, 0], 3));
    geometry.setIndex([0, 1, 2, 0, 2, 3]);
    geometry.setAttribute("aTree", new THREE.InstancedBufferAttribute(trees, 4));
    geometry.instanceCount = trees.length / 4;
    this.#woods.geometry.dispose();
    this.#woods.geometry = geometry;
  }

  setTime(at: Date): void {
    this.wake();
    this.#at = at;
  }

  setWeather(weather: Partial<Weather>): void {
    this.wake();
    Object.assign(this.#wanted, weather);
  }

  /** Whether a layer is over the land: the country is then looked at from straight above, and still. */
  setLayered(layered: boolean): void {
    this.wake();
    this.#layered = layered;
    this.#framed = layered;
    if (layered) this.#frame(false);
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

  // The map, for the layers.

  /** Where a place falls on the screen, in CSS pixels; nothing when it is out of sight, or so far towards the horizon that it would be lost in it. */
  toScreen(longitude: number, latitude: number): [x: number, y: number] | undefined {
    const point = project([longitude, latitude]);
    const at = new THREE.Vector3(point[0], this.#ground.at(point), -point[1]);
    if (at.distanceTo(this.#camera.position) > this.#controls.view.distance * 2.1 + 14) return undefined;
    at.project(this.#camera);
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
    const slope = Math.tan(degToRad(this.#camera.fov) / 2);
    const distance = Math.max((size.z * 1.09) / (2 * free * slope), (size.x * 1.2) / (2 * slope * this.#camera.aspect));
    // Kilometres a pixel is worth from there, to put the middle of what is shown in the middle of what is free.
    const perPixel = (2 * distance * slope) / height;
    const view: View = { x: middle.x, z: middle.z + ((this.#cover.bottom - this.#cover.top) / 2) * perPixel, distance, bearing: 0, tilt: 0 };
    this.#controls.middle = { x: view.x, z: view.z };
    this.#controls.flyTo(view, atOnce || this.#still ? 0 : 1.6);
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
    this.#camera.aspect = width / height;
    // A tall screen sees more from top to bottom, or it would see too little from side to side.
    this.#camera.fov = width < height ? 58 : 46;
    this.#camera.updateProjectionMatrix();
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
    const busy = now < this.#awake || this.#controls.moving || this.#now.rain + this.#now.snow > 0.05;
    // Drifting clouds are as good at half the pace, for half the battery.
    if (!busy && !this.#skipped && !this.#layered) {
      this.#skipped = true;
      return;
    }
    if (!this.#skipped) this.#govern(since / 1000);
    this.#skipped = false;
    // On the map nothing moves by itself: it is drawn when the eye or the land has changed.
    if ((this.#layered || this.#still) && !busy) {
      this.#controls.update(clamp(since, 0, 100));
      this.#last = now;
      if (!this.#lastView.equals(this.#camera.matrixWorld)) this.wake();
      return;
    }
    this.#last = now;
    this.#lastView.copy(this.#camera.matrixWorld);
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
    // The swell comes from the north-west most of the year, and rises with the wind.
    shared.uSwell.value.set(0.8, 0.6);
    shared.uWaves.value = 0.03 + Math.min(1, now.wind / 70) * 0.12;
  }

  #aim(elapsed: number): void {
    const camera = this.#camera;
    this.#controls.update(elapsed * 1000);
    const height = camera.position.y;
    camera.near = clamp(height * 0.03, 0.06, 12);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();

    const shared = this.#shared;
    shared.uEye.value.copy(camera.position);
    shared.uCentre.value.set(camera.position.x, 0, camera.position.z);
    shared.uUnproject.value.copy(camera.matrixWorld).multiply(camera.projectionMatrixInverse);
    shared.uPlanes.value.set(camera.near, camera.far);
    shared.uMap.value = towards(shared.uMap.value, this.#layered ? 1 : 0, elapsed, this.#still ? 0.01 : 0.35);
    shared.uPainted.value = towards(shared.uPainted.value, this.#layered && this.#painted !== undefined ? 1 : 0, elapsed, 0.2);
    // From above the clouds the ground is what is wanted, and they part.
    this.#high = smoothstep(height, 24, 70);
    shared.uRise.value = 1 - this.#high;
    // The higher the eye, the thinner the air it looks through.
    const thick = lerp(0.0052, 0.03, this.#now.fog) + this.#now.rain * 0.006 + this.#now.snow * 0.012;
    shared.uHaze.value = (thick / (1 + Math.max(0, height - 20) * 0.03)) * (1 - shared.uMap.value);
    shared.uPixels.value = this.#targets.world.height / (2 * Math.tan(degToRad(camera.fov) / 2));
    const { x: east, z: south, distance } = this.#controls.view;
    if (this.#photograph.follow([east, -south], distance, elapsed)) this.wake();
    this.#woods.visible = shared.uRise.value > 0.01;
    this.#houses.visible = this.#woods.visible;
    this.#cars.visible = this.#woods.visible && shared.uLit.value > 0.05;
    if (this.#woods.visible) {
      const { x, z } = this.#controls.view;
      const strayed = Math.hypot(x - this.#planted.x, z - this.#planted.z);
      // Trees are stood again where the view has gone, but not while it is still on its way there.
      if (strayed > (this.#controls.moving ? 26 : 9)) {
        this.#planted.set(x, 0, z);
        this.#plant();
      }
    }
    for (const line of this.#lines) line.visible = shared.uMap.value > 0.01;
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
      // From high up it is a map, and has to be made out on the darkest night.
      this.#light.ambient.multiplyScalar((1 + full * 0.35) * (1.25 + this.#high * 1.1 + now.gloom * 3.4));
    }
    this.#light.ambient.addScalar(shared.uFlash.value * 0.55);

    const projected = shared.uSun.value.clone().multiplyScalar(1000).add(this.#camera.position).project(this.#camera);
    const ahead = shared.uSun.value.dot(this.#camera.getWorldDirection(new THREE.Vector3())) > 0;
    shared.uSunAt.value.set(projected.x * 0.5 + 0.5, projected.y * 0.5 + 0.5);
    const off = Math.max(0, Math.abs(projected.x) - 1, Math.abs(projected.y) - 1);
    shared.uGlare.value = ahead
      ? smoothstep(sun.elevation, -1.5, 4) *
        (1 - smoothstep(now.cover, 0.4, 0.8)) *
        (1 - now.fog) *
        (1 - smoothstep(off, 0, 0.7)) *
        (1 - this.#high) *
        (1 + smoothstep(now.temperature, 28, 40) * 0.5)
      : 0;
  }

  /** Lightning: a bolt at random within sight, its cloud lit from inside, never more than one every few seconds. */
  #storm(elapsed: number): void {
    const shared = this.#shared;
    this.#strike += elapsed;
    this.#nextBolt -= elapsed * smoothstep(this.#now.storm, 0.4, 0.9);
    if (this.#nextBolt <= 0 && this.#high < 0.3 && !this.#still) {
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
    const out = (1 - smoothstep(this.#high, 0.05, 0.7)) * (1 - shared.uMap.value);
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
  }

  #render(): void {
    const { world, clouds, near, scene, drops, mist } = this.#targets;
    const renderer = this.#renderer;
    const orbiting = this.#shared.uRise.value < 0.01;
    this.#clouds.update(
      this.#camera,
      { cover: this.#now.cover, storm: this.#now.storm, wind: [this.#shared.uWind.value.x * 0.16, this.#shared.uWind.value.y * 0.16] },
      this.#still ? 0 : this.#elapsed,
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
      if (Math.max(this.#now.rain, this.#now.snow) > 0.02 && this.#high < 0.4) pass("fall", this.#camera);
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

/** A house of one by one by one and a roof half as high again, each side with the way it faces. */
function houseGeometry(): THREE.InstancedBufferGeometry {
  const positions: number[] = [];
  const faces: number[] = [];
  const side = (face: readonly [number, number, number], ...corners: (readonly [number, number, number])[]): void => {
    for (let corner = 1; corner < corners.length - 1; corner++) {
      for (const each of [corners[0], corners[corner], corners[corner + 1]]) {
        if (each === undefined) continue;
        positions.push(...each);
        faces.push(...face);
      }
    }
  };
  side([1, 0, 0], [1, 0, -1], [1, 0, 1], [1, 1, 1], [1, 1.5, 0], [1, 1, -1]);
  side([-1, 0, 0], [-1, 0, 1], [-1, 0, -1], [-1, 1, -1], [-1, 1.5, 0], [-1, 1, 1]);
  side([0, 0, 1], [-1, 0, 1], [1, 0, 1], [1, 1, 1], [-1, 1, 1]);
  side([0, 0, -1], [1, 0, -1], [-1, 0, -1], [-1, 1, -1], [1, 1, -1]);
  side([0, 0.9, 0.45], [-1, 1, 1], [1, 1, 1], [1, 1.5, 0], [-1, 1.5, 0]);
  side([0, 0.9, -0.45], [1, 1, -1], [-1, 1, -1], [-1, 1.5, 0], [1, 1.5, 0]);
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("aFace", new THREE.Float32BufferAttribute(faces, 3));
  return geometry;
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
