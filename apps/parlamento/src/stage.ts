import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { type Choice, PARTIES, type Position, SEATS, isChoice } from "./data.ts";
import { type Spot, gathering, huddleRadius, reach, seats } from "./layout.ts";
import { BACKDROP, buildRoom } from "./room.ts";

/** The room, the 230 people in it and you: everything that is drawn, and nothing that is said. */

const YOU = SEATS;
const FIGURES = SEATS + 1;
const YOU_COLOUR = "#ffd23f";
const YOUR_PLACE: Spot = { x: 0, y: 0, z: -1.2, facing: 0 };
const WALK = 1500;
/** How large a person is drawn: as wide as a seat allows, so that they can be told apart from across the room. */
const PERSON = 1.3;
const PADDLE = { F: "#17864a", C: "#d92b2b", A: "#f3ede2" } satisfies Record<Choice, string>;

export interface Mark {
  x: number;
  y: number;
}
export interface Placed {
  parties: Mark[];
  /** Over your head, while you are in the room. */
  you: Mark | undefined;
  gathered: boolean;
  /** Where the free part of the screen begins and ends. */
  left: number;
  width: number;
}

export interface Insets {
  top: number;
  bottom: number;
  left: number;
}

const smooth = (value: number): number => value * value * (3 - 2 * value);
const clamp = (value: number): number => Math.min(1, Math.max(0, value));

const bodyGeometry = (): THREE.BufferGeometry => {
  const profile = [
    [0, 0],
    [0.27, 0],
    [0.29, 0.04],
    [0.27, 0.22],
    [0.25, 0.45],
    [0.24, 0.58],
    [0.2, 0.68],
    [0.1, 0.75],
    [0, 0.76],
  ] as const;
  return new THREE.LatheGeometry(
    profile.map(([x, y]) => new THREE.Vector2(x, y)),
    20,
  );
};

/** A turned wooden head with two eyes, looking along +z. */
const headGeometry = (): THREE.BufferGeometry => {
  const parts: [THREE.BufferGeometry, string][] = [[new THREE.SphereGeometry(0.215, 20, 16).translate(0, 0.92, 0), "#e2b487"]];
  for (const side of [-1, 1]) {
    parts.push([new THREE.SphereGeometry(0.028, 8, 6).translate(side * 0.075, 0.95, 0.2), "#2a1712"]);
  }
  const positions: number[] = [];
  const normals: number[] = [];
  const colours: number[] = [];
  for (const [part, name] of parts) {
    const flat = part.toNonIndexed();
    const colour = new THREE.Color(name);
    positions.push(...flat.getAttribute("position").array);
    normals.push(...flat.getAttribute("normal").array);
    for (let index = 0; index < flat.getAttribute("position").count; index += 1) colours.push(colour.r, colour.g, colour.b);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colours, 3));
  return geometry;
};

const paddleFace = (choice: Choice): THREE.CanvasTexture => {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const context = canvas.getContext("2d");
  if (context) {
    context.fillStyle = PADDLE[choice];
    context.fillRect(0, 0, 128, 128);
    context.strokeStyle = choice === "A" ? "#3a2520" : "#ffffff";
    context.lineWidth = 17;
    context.lineCap = "round";
    context.lineJoin = "round";
    context.beginPath();
    if (choice === "F") {
      context.moveTo(36, 66);
      context.lineTo(56, 86);
      context.lineTo(93, 44);
    } else if (choice === "C") {
      context.moveTo(42, 42);
      context.lineTo(86, 86);
      context.moveTo(86, 42);
      context.lineTo(42, 86);
    } else {
      context.moveTo(38, 64);
      context.lineTo(90, 64);
    }
    context.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  // A cylinder lays its cap a quarter turn round.
  texture.center.set(0.5, 0.5);
  texture.rotation = Math.PI / 2;
  return texture;
};

interface Figure {
  from: Spot;
  to: Spot;
  now: Spot;
  /** When its walk begins and ends. */
  leaves: number;
  arrives: number;
  vote: Position;
  raisedAt: number;
  present: boolean;
  size: number;
}

export class Stage {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(30, 1, 1, 200);
  private readonly controls: OrbitControls;
  private readonly room = buildRoom();
  private readonly sun = new THREE.DirectionalLight("#fff1dc", 3.1);
  private readonly bodies: THREE.InstancedMesh;
  private readonly heads: THREE.InstancedMesh;
  private readonly sticks: THREE.InstancedMesh;
  private readonly paddles: Record<Choice, THREE.InstancedMesh>;
  private readonly halo: THREE.Mesh;
  private readonly places = seats();
  private readonly figures: Figure[];
  private parties: number[] = [];
  private gathered = false;
  private core = 0;
  private selected: number | undefined;
  private lit: number | undefined;
  private sinkFrom = 0;
  private sinkTo = 0;
  private sinkAt = -1e9;
  private cameraMove: { from: THREE.Vector3; to: THREE.Vector3; fromAim: THREE.Vector3; toAim: THREE.Vector3; at: number } | undefined;
  private insets: Insets = { top: 0, bottom: 0, left: 0 };
  private busyUntil = 0;
  private frame = 0;
  private last = 0;
  private width = 1;
  private height = 1;
  private readonly still = matchMedia("(prefers-reduced-motion: reduce)");

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly onPlaced: (placed: Placed) => void,
    onPick: (seat: number | undefined) => void,
  ) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "low-power" });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.scene.background = new THREE.Color(BACKDROP);
    this.scene.add(new THREE.HemisphereLight("#fff4e6", "#7d4436", 1.7), this.sun, this.sun.target);
    this.sun.position.set(-13, 25, 15);
    this.sun.target.position.set(0, 0, -5);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.03;
    this.sun.shadow.radius = 5;
    Object.assign(this.sun.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20, near: 5, far: 65 });

    const { hall, floor, rings } = this.room;
    const ground = new THREE.Mesh(new THREE.CircleGeometry(120, 48).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.3 }));
    ground.position.y = -0.71;
    ground.receiveShadow = true;
    this.scene.add(hall, floor, rings, ground);

    const cloth = new THREE.MeshStandardMaterial({ roughness: 0.65 });
    this.bodies = new THREE.InstancedMesh(bodyGeometry(), cloth, FIGURES);
    this.heads = new THREE.InstancedMesh(headGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 }), FIGURES);
    this.sticks = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.03, 0.03, 0.3, 6).translate(0, 0.1, 0),
      new THREE.MeshStandardMaterial({ color: "#caa074", roughness: 0.7 }),
      FIGURES,
    );
    const paddle = (choice: Choice): THREE.InstancedMesh => {
      const disc = new THREE.CylinderGeometry(0.33, 0.33, 0.05, 28).rotateX(Math.PI / 2).translate(0, 0.52, 0);
      const edge = new THREE.MeshStandardMaterial({ color: PADDLE[choice], roughness: 0.6 });
      const face = new THREE.MeshStandardMaterial({ map: paddleFace(choice), roughness: 0.6 });
      return new THREE.InstancedMesh(disc, [edge, face, edge], FIGURES);
    };
    this.paddles = { F: paddle("F"), C: paddle("C"), A: paddle("A") };
    for (const mesh of [this.bodies, this.heads, this.sticks, ...Object.values(this.paddles)]) {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      this.scene.add(mesh);
    }
    this.halo = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.08, 10, 40).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: YOU_COLOUR }));
    this.halo.visible = false;
    this.scene.add(this.halo);

    this.figures = Array.from({ length: FIGURES }, (_, index) => {
      const spot = this.places[index] ?? YOUR_PLACE;
      return {
        from: spot,
        to: spot,
        now: { ...spot },
        leaves: 0,
        arrives: 0,
        vote: "-",
        raisedAt: 0,
        present: index !== YOU,
        size: index === YOU ? 0 : 1,
      };
    });

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enablePan = false;
    this.controls.enableDamping = false;
    this.controls.zoomToCursor = true;
    this.controls.minPolarAngle = 0.12;
    this.controls.maxPolarAngle = 1.42;
    this.controls.addEventListener("change", () => this.wake());
    this.controls.addEventListener("start", () => {
      this.cameraMove = undefined;
    });

    let down: { x: number; y: number } | undefined;
    canvas.addEventListener("pointerdown", (event) => {
      down = { x: event.clientX, y: event.clientY };
    });
    canvas.addEventListener("pointerup", (event) => {
      if (down && Math.hypot(event.clientX - down.x, event.clientY - down.y) < 7) onPick(this.pick(event));
      down = undefined;
    });
    new ResizeObserver(() => this.resize()).observe(canvas);
    this.resize();
  }

  /** Which group each seat belongs to. */
  seat(parties: number[]): void {
    this.parties = parties;
    this.paint();
    this.wake();
  }

  /** Who was in the room. */
  attendance(present: readonly boolean[]): void {
    present.forEach((here, index) => {
      const figure = this.figures[index];
      if (figure) figure.present = here;
    });
    this.wake(700);
  }

  you(here: boolean): void {
    const figure = this.figures[YOU];
    if (figure) figure.present = here;
    this.wake(700);
  }

  /** Everybody raises a paddle, in a wave across the room; an empty list lowers them. */
  ballot(votes: readonly Position[], yours: Position): void {
    const now = performance.now();
    this.figures.forEach((figure, index) => {
      const next = index === YOU ? yours : (votes[index] ?? "-");
      if (next === figure.vote) return;
      figure.vote = next;
      const angle = this.places[index]?.angle ?? -1.6;
      figure.raisedAt = now + (this.still.matches || index === YOU ? 0 : 150 + (angle + 1.5) * 260 + (index % 7) * 22);
    });
    this.wake(1700);
  }

  /** Back to the benches. */
  sit(): void {
    if (!this.gathered) return;
    this.gathered = false;
    this.walk(this.places, YOUR_PLACE);
    this.sink(0);
    this.look();
  }

  /** Everyone stands as near the middle as they agree with whoever is there: you, or a group. */
  gather(agreement: readonly (number | undefined)[], centre: number | undefined): void {
    this.gathered = true;
    const members: number[][] = PARTIES.map(() => []);
    this.parties.forEach((party, index) => members[party]?.push(index));
    const sizes = members.map((list) => list.length);
    this.core = centre === undefined ? 0 : huddleRadius(sizes[centre] ?? 0);
    const spots: Spot[] = [];
    gathering(sizes, agreement, centre).forEach((group, party) => {
      group.forEach((spot, place) => {
        const index = members[party]?.[place];
        if (index !== undefined) spots[index] = spot;
      });
    });
    this.walk(spots, centre === undefined ? { x: 0, y: 0, z: 0, facing: 0 } : { x: 0, y: 0, z: 15, facing: Math.PI });
    this.drawRings();
    this.sink(1);
    this.look();
  }

  /** One person stands out, or one group. */
  highlight(selected: number | undefined, party: number | undefined): void {
    this.selected = selected;
    this.lit = party;
    this.paint();
    this.wake();
  }

  /** The strips of the screen that words cover, so that the room is centred in what is left. */
  frameWithin(insets: Insets): void {
    if (Math.abs(insets.top - this.insets.top) < 2 && Math.abs(insets.bottom - this.insets.bottom) < 2 && insets.left === this.insets.left) return;
    this.insets = insets;
    this.resize();
  }

  private paint(): void {
    const colour = new THREE.Color();
    const dusk = new THREE.Color("#6d4a42");
    for (let index = 0; index < SEATS; index += 1) {
      const party = this.parties[index] ?? 0;
      colour.set(PARTIES[party]?.colour ?? "#999999");
      if (this.lit !== undefined && party !== this.lit) colour.lerp(dusk, 0.82);
      this.bodies.setColorAt(index, colour);
    }
    this.bodies.setColorAt(YOU, colour.set(YOU_COLOUR));
    if (this.bodies.instanceColor) this.bodies.instanceColor.needsUpdate = true;
  }

  private walk(spots: readonly Spot[], yours: Spot): void {
    const now = performance.now();
    this.figures.forEach((figure, index) => {
      figure.from = { ...figure.now };
      figure.to = index === YOU ? yours : (spots[index] ?? figure.to);
      figure.leaves = now + (this.still.matches ? -WALK * 2 : 150 + ((index * 73) % 100) * 6);
      figure.arrives = figure.leaves + WALK;
    });
    this.wake(WALK + 1000);
  }

  private sink(to: number): void {
    this.sinkFrom = this.sinkTo;
    this.sinkTo = to;
    this.sinkAt = performance.now() - (this.still.matches ? 5000 : 0);
  }

  private drawRings(): void {
    this.room.rings.clear();
    for (const share of [1, 0.75, 0.5, 0.25]) {
      const radius = this.core + reach(share) - 0.45;
      const ring = new THREE.Mesh(
        new THREE.CircleGeometry(radius, 96).rotateX(-Math.PI / 2),
        new THREE.MeshStandardMaterial({ color: "#7d2232", roughness: 1, transparent: true, opacity: 0.24, depthWrite: false }),
      );
      ring.position.y = 0.01 + share * 0.02;
      ring.renderOrder = share;
      ring.receiveShadow = true;
      this.room.rings.add(ring);
    }
  }

  private resize(): void {
    const { clientWidth, clientHeight } = this.canvas;
    if (clientWidth === 0 || clientHeight === 0) return;
    this.width = clientWidth;
    this.height = clientHeight;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.setSize(clientWidth, clientHeight, false);
    this.camera.aspect = clientWidth / clientHeight;
    const { top, bottom, left } = this.insets;
    this.camera.setViewOffset(clientWidth, clientHeight, -left / 2, (bottom - top) / 2, clientWidth, clientHeight);
    this.look(true);
  }

  /** As close as shows the whole of what matters inside the free part of the screen, steeper the narrower it is. */
  private look(now = false): void {
    const free = Math.max(120, this.height - this.insets.top - this.insets.bottom);
    const across = (this.width - this.insets.left) / this.width;
    const ratio = (this.width * across) / free;
    const pitch = this.gathered
      ? THREE.MathUtils.degToRad(THREE.MathUtils.clamp(78 - ratio * 16, 44, 66))
      : THREE.MathUtils.degToRad(THREE.MathUtils.clamp(84 - ratio * 32, 36, 62));
    const corners: THREE.Vector3[] = [];
    if (this.gathered) {
      const far = Math.max(8, ...this.figures.slice(0, SEATS).map((figure) => Math.hypot(figure.to.x, figure.to.z))) + 0.6;
      for (let turn = 0; turn < 16; turn += 1) {
        const angle = (turn / 16) * Math.PI * 2;
        corners.push(new THREE.Vector3(Math.sin(angle) * far, turn % 2 ? 1.3 : 0, Math.cos(angle) * far));
      }
    } else {
      for (let turn = 0; turn <= 12; turn += 1) {
        const angle = -Math.PI / 2 + (turn / 12) * Math.PI;
        corners.push(new THREE.Vector3(Math.sin(angle) * 14.9, 6.9, -Math.cos(angle) * 14.9));
      }
      corners.push(new THREE.Vector3(-14, 0, 0.6), new THREE.Vector3(14, 0, 0.6), new THREE.Vector3(0, 0, 0.8));
    }
    const box = new THREE.Box3().setFromPoints(corners);
    const aim = box.getCenter(new THREE.Vector3());
    const direction = new THREE.Vector3(0, Math.sin(pitch), Math.cos(pitch));
    const eye = this.camera.clone();
    eye.clearViewOffset();
    const limit = free / this.height;
    const point = new THREE.Vector3();
    // Two rounds: find the distance, centre what is seen, find it again.
    let distance = 60;
    for (let round = 0; round < 3; round += 1) {
      let near = 12;
      let far = 160;
      for (let step = 0; step < 18; step += 1) {
        distance = (near + far) / 2;
        eye.position.copy(aim).addScaledVector(direction, distance);
        eye.lookAt(aim);
        eye.updateMatrixWorld();
        const fits = corners.every((corner) => {
          point.copy(corner).project(eye);
          return Math.abs(point.x) < across * 0.97 && Math.abs(point.y) < limit * 0.95;
        });
        if (fits) far = distance;
        else near = distance;
      }
      const heights = corners.map((corner) => point.copy(corner).project(eye).y);
      const middle = (Math.max(...heights) + Math.min(...heights)) / 2;
      const up = new THREE.Vector3(0, 1, 0).applyQuaternion(eye.quaternion);
      aim.addScaledVector(up, middle * distance * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)));
    }
    const to = aim.clone().addScaledVector(direction, distance);
    this.controls.minDistance = 9;
    this.controls.maxDistance = distance * 1.15;
    if (now || this.still.matches) {
      this.cameraMove = undefined;
      this.camera.position.copy(to);
      this.controls.target.copy(aim);
      this.controls.update();
    } else {
      this.cameraMove = {
        from: this.camera.position.clone(),
        to,
        fromAim: this.controls.target.clone(),
        toAim: aim,
        at: performance.now(),
      };
    }
    this.wake(1800);
  }

  /** Draws from now on for this long; a still room is not drawn at all. */
  private wake(milliseconds = 0): void {
    this.busyUntil = Math.max(this.busyUntil, performance.now() + milliseconds);
    if (this.frame === 0) this.frame = requestAnimationFrame(() => this.draw());
  }

  private draw(): void {
    this.frame = 0;
    const now = performance.now();
    if (this.cameraMove) {
      const { from, to, fromAim, toAim, at } = this.cameraMove;
      const t = smooth(clamp((now - at) / 1500));
      this.camera.position.lerpVectors(from, to, t);
      this.controls.target.lerpVectors(fromAim, toAim, t);
      this.camera.lookAt(this.controls.target);
      if (t === 1) {
        this.cameraMove = undefined;
        this.controls.update();
      }
    }
    const sunk = this.sinkFrom + (this.sinkTo - this.sinkFrom) * smooth(clamp((now - this.sinkAt - (this.sinkTo ? 0 : 500)) / 1100));
    this.room.hall.position.y = -8.6 * sunk;
    this.room.hall.visible = sunk < 0.999;
    this.room.rings.visible = sunk > 0.5;
    // The last frame settles whatever is still easing, however few frames there were.
    const settle = this.still.matches || now >= this.busyUntil ? 1 : 1 - Math.exp(-Math.min(100, now - this.last) / 90);
    this.last = now;
    this.pose(now, settle);
    this.renderer.render(this.scene, this.camera);
    this.report();
    if (now < this.busyUntil && this.frame === 0) this.frame = requestAnimationFrame(() => this.draw());
  }

  private pose(now: number, settle: number): void {
    const matrix = new THREE.Matrix4();
    const position = new THREE.Vector3();
    const turn = new THREE.Quaternion();
    const scale = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);
    const right = new THREE.Vector3();
    this.halo.visible = false;
    this.figures.forEach((figure, index) => {
      const t = clamp((now - figure.leaves) / (figure.arrives - figure.leaves || 1));
      const eased = smooth(t);
      const { from, to, now: at } = figure;
      at.x = from.x + (to.x - from.x) * eased;
      at.z = from.z + (to.z - from.z) * eased;
      at.y = from.y + (to.y - from.y) * smooth(clamp(t * 1.3));
      const spin = ((((to.facing - from.facing) % (Math.PI * 2)) + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      at.facing = from.facing + spin * eased;
      const hop = t > 0 && t < 1 ? Math.abs(Math.sin(t * Math.PI * 5)) * 0.32 : 0;

      const wanted = figure.present ? 1 : 0;
      figure.size += (wanted - figure.size) * settle;
      if (Math.abs(wanted - figure.size) < 0.004) figure.size = wanted;

      const raised = now >= figure.raisedAt ? clamp((now - figure.raisedAt) / 320) : 0;
      const voting = isChoice(figure.vote);
      // Whoever is in favour stands up, as they do in the chamber.
      const stand = voting && !this.gathered && index !== YOU && figure.vote === "F" ? raised * 0.26 : 0;
      const pop = voting ? Math.sin(raised * Math.PI) * 0.16 : 0;
      const grown = PERSON * (index === YOU ? 1.35 : 1) * (index === this.selected ? 1.25 : 1) * figure.size;

      position.set(at.x, at.y + hop + stand + pop, at.z);
      turn.setFromAxisAngle(up, at.facing);
      scale.setScalar(grown);
      matrix.compose(position, turn, scale);
      this.bodies.setMatrixAt(index, matrix);
      this.heads.setMatrixAt(index, matrix);
      if (index === this.selected) {
        this.halo.visible = true;
        this.halo.position.set(at.x, at.y + 0.62 + stand, at.z);
      }

      // The paddle is held up beside the head and turned to whoever is watching.
      const toCamera = Math.atan2(this.camera.position.x - at.x, this.camera.position.z - at.z);
      turn.setFromAxisAngle(up, toCamera);
      right.set(0.02 * grown, 0.4 * grown, 0.3 * grown).applyQuaternion(turn);
      position.add(right);
      const size = voting ? raised * grown : 0;
      scale.setScalar(size);
      matrix.compose(position, turn, scale);
      this.sticks.setMatrixAt(index, matrix);
      const none = new THREE.Matrix4().makeScale(0, 0, 0);
      for (const choice of ["F", "C", "A"] as const) {
        this.paddles[choice].setMatrixAt(index, figure.vote === choice ? matrix : none);
      }
    });
    for (const mesh of [this.bodies, this.heads, this.sticks, ...Object.values(this.paddles)]) mesh.instanceMatrix.needsUpdate = true;
  }

  private project(x: number, y: number, z: number): Mark {
    const point = new THREE.Vector3(x, y, z).project(this.camera);
    return { x: ((point.x + 1) / 2) * this.width, y: ((1 - point.y) / 2) * this.height };
  }

  /** Where on the screen each group's name goes: over the wall behind its benches, or over its heads. */
  private report(): void {
    const sums = PARTIES.map(() => ({ x: 0, angle: 0, top: Infinity, n: 0 }));
    this.parties.forEach((party, index) => {
      const sum = sums[party];
      const figure = this.figures[index];
      if (!sum || !figure) return;
      if (this.gathered) {
        const head = this.project(figure.now.x, 1.5, figure.now.z);
        sum.x += head.x;
        sum.top = Math.min(sum.top, head.y);
      }
      sum.angle += this.places[index]?.angle ?? 0;
      sum.n += 1;
    });
    const parties = sums.map((sum) => {
      const n = sum.n || 1;
      if (this.gathered) return { x: sum.x / n, y: sum.top - 14 };
      const angle = sum.angle / n;
      return this.project(Math.sin(angle) * 15.2, 7.9, -Math.cos(angle) * 15.2);
    });
    const mine = this.figures[YOU];
    const you = mine?.present ? this.project(mine.now.x, mine.now.y + 2.5, mine.now.z) : undefined;
    this.onPlaced({ parties, you, gathered: this.gathered, left: this.insets.left, width: this.width });
  }

  private pick(event: PointerEvent): number | undefined {
    const box = this.canvas.getBoundingClientRect();
    const x = event.clientX - box.left;
    const y = event.clientY - box.top;
    let best: number | undefined;
    let closest = event.pointerType === "touch" ? 22 : 15;
    for (let index = 0; index < SEATS; index += 1) {
      const { now } = this.figures[index] ?? {};
      if (!now) continue;
      const at = this.project(now.x, now.y + 0.95, now.z);
      const away = Math.hypot(at.x - x, at.y - y);
      if (away < closest) {
        closest = away;
        best = index;
      }
    }
    return best;
  }
}
