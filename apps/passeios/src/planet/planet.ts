import * as THREE from "three";
import { seeded } from "../random.ts";
import { Car } from "./car.ts";
import { Bag, clamp, GEO, R } from "./parts.ts";
import { Scenery } from "./scenery.ts";
import { Sky } from "./sky.ts";
import type { Zone } from "./terrain.ts";

/** Where the planet stands on the screen: how much of it fits across and up, how far it is moved, and from how high it is seen. */
export interface View {
  width: number;
  height: number;
  dx: number;
  dy: number;
  tilt: number;
}
export interface Weather {
  /** IPMA's number for the kind of weather. */
  type: number;
  /** Chance of rain, in percent. */
  rain: number;
}

const DROPS = 420;
const CLOUDS = new Map([
  [1, 3],
  [2, 4],
  [3, 7],
  [4, 9],
  [5, 6],
]);

/** The day as a small planet: each stop is a slice of it, with the landscape of what is there. */
export class Planet {
  /** From 0 to 1: it shrinks away and grows back when the day is made again. */
  size = 1;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(30, 1, 1, 160);
  private readonly sky = new Sky();
  private readonly car = new Car();
  private readonly time = { value: 0 };
  private readonly seaMaterial = new THREE.MeshPhongMaterial({ color: 0x2f9fb8, flatShading: true, shininess: 60, specular: 0x88bbcc, transparent: true, opacity: 0.93 });
  private readonly sea = new THREE.Mesh(new THREE.IcosahedronGeometry(R - 0.14, 34), this.seaMaterial);
  private readonly clouds = new THREE.Group();
  private readonly cloudMaterial = new THREE.MeshLambertMaterial({ flatShading: true });
  private readonly cloudDay = { color: new THREE.Color(), emissive: new THREE.Color() };
  private readonly rain: THREE.LineSegments;
  private readonly drops = Array.from({ length: DROPS }, () => ({ x: (Math.random() - 0.5) * 20, y: Math.random() * 14, z: (Math.random() - 0.5) * 14 - 1 }));
  private scenery: Scenery | null = null;
  private stops = 1;
  private grey = 0;
  private greyTo = 0;
  private width = 1;
  private height = 1;

  /** Throws where the browser has no WebGL. */
  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.seaMaterial.onBeforeCompile = (shader) => {
      shader.uniforms["uT"] = this.time;
      shader.vertexShader = `uniform float uT;\n${shader.vertexShader.replace(
        "#include <begin_vertex>",
        "vec3 transformed=position*(1.+(sin(position.x*2.3+uT*1.3)*sin(position.z*2.7-uT*1.6)+sin(position.y*2.+uT))*.0045);",
      )}`;
    };
    this.sea.receiveShadow = true;
    const lines = new THREE.BufferGeometry();
    lines.setAttribute("position", new THREE.BufferAttribute(new Float32Array(DROPS * 6), 3));
    this.rain = new THREE.LineSegments(lines, new THREE.LineBasicMaterial({ color: 0xe6f2ff, transparent: true, opacity: 0.6 }));
    this.rain.frustumCulled = false;
    this.rain.visible = false;
    this.scene.add(...this.sky.parts, this.car.group, this.clouds, this.rain);
  }

  get built(): boolean {
    return this.scenery !== null;
  }

  resize(width: number, height: number, view: View): void {
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height, false);
    this.width = width;
    this.height = height;
    this.view(view);
  }

  view(view: View): void {
    const { camera, width, height } = this;
    camera.aspect = width / height;
    const tan = Math.tan((camera.fov * Math.PI) / 360),
      distance = Math.max(view.width / (2 * tan * camera.aspect), view.height / (2 * tan));
    camera.position.set(0, R + Math.sin(view.tilt) * distance, Math.cos(view.tilt) * distance - 0.5);
    camera.lookAt(0, R + 0.2, -0.8);
    camera.setViewOffset(width, height, -view.dx * width, -view.dy * height, width, height);
    camera.updateProjectionMatrix();
    this.sky.resize(camera.aspect, -view.dy * 2 + 0.02);
  }

  build(zones: readonly Zone[], seed: number, weather: Weather | null): void {
    if (this.scenery !== null) {
      this.scene.remove(this.scenery.world);
      this.scenery.world.remove(this.sea);
      this.scenery.dispose();
    }
    this.scenery = new Scenery(zones, seed);
    this.scenery.world.add(this.sea);
    this.scene.add(this.scenery.world);
    this.stops = zones.length;
    this.car.load(zones);
    this.cloud(seed, weather);
  }

  private cloud(seed: number, weather: Weather | null): void {
    const rnd = seeded(seed + 1),
      raining = (weather?.rain ?? 0) >= 60,
      count = raining ? 11 : (CLOUDS.get(weather?.type ?? 0) ?? 5);
    for (const cloud of this.clouds.children) if (cloud instanceof THREE.Mesh) cloud.geometry.dispose();
    this.clouds.clear();
    this.greyTo = raining ? 0.75 : 0;
    this.rain.visible = raining;
    this.cloudDay.color.set(raining ? 0xb9c3cf : 0xffffff);
    this.cloudDay.emissive.set(raining ? 0x3c4650 : 0x8a8a8a);
    for (let i = 0; i < count; i++) {
      const puffs = new Bag(),
        n = 3 + Math.floor(rnd() * 3);
      for (let j = 0; j < n; j++) {
        const m = new THREE.Matrix4().makeScale(1.1 + rnd(), 0.6 + rnd() * 0.45, 0.8 + rnd() * 0.5);
        puffs.add(GEO.ball, m.setPosition((j - n / 2) * 0.72, rnd() * 0.25, rnd() * 0.5), 0xffffff);
      }
      const cloud = puffs.mesh(this.cloudMaterial, false),
        t = (i / count) * Math.PI * 2 + rnd() * 0.4,
        height = R + 4.3 + rnd() * 2.2;
      cloud.position.set(Math.sin(t) * height, Math.cos(t) * height, -4 - rnd() * 5);
      cloud.rotation.z = -t;
      cloud.scale.setScalar(0.75 + rnd() * 0.6);
      this.clouds.add(cloud);
    }
  }

  /** `position` is how many stops the car has gone, `speed` how many a second, and `at` the hour, 0 at sunrise and 1 at sunset. */
  frame(time: number, position: number, speed: number, at: number): void {
    const { scenery } = this;
    if (scenery === null) return;
    const step = (Math.PI * 2) / this.stops;
    this.time.value = time;
    this.grey += (this.greyTo - this.grey) * 0.08;
    this.sky.light(at, this.grey);
    const night = clamp(this.sky.night);
    this.seaMaterial.color.set(0x2f9fb8).lerp(new THREE.Color(0x22406f), night * 0.8);
    this.cloudMaterial.color.copy(this.cloudDay.color).lerp(new THREE.Color(0x55588f), night);
    this.cloudMaterial.emissive.copy(this.cloudDay.emissive).lerp(new THREE.Color(0x1c1f4a), night);
    scenery.world.rotation.z = position * step;
    scenery.world.scale.setScalar(this.size);
    this.sea.scale.setScalar(1 + Math.sin(time * 0.8) * 0.0022);
    this.clouds.rotation.z = position * step * 0.55 - time * 0.012;
    this.car.drive(time, position, speed, step, this.size);
    for (const move of scenery.moves) move(time);
    if (this.rain.visible) this.fall(time);
    this.renderer.render(this.scene, this.camera);
  }

  private fall(time: number): void {
    const p = this.rain.geometry.getAttribute("position");
    this.drops.forEach((drop, i) => {
      const y = ((((drop.y - time * 11) % 14) + 14) % 14) + R - 3;
      p.setXYZ(i * 2, drop.x, y, drop.z);
      p.setXYZ(i * 2 + 1, drop.x - 0.05, y + 0.42, drop.z);
    });
    p.needsUpdate = true;
  }
}
