import * as THREE from "three";

/**
 * Moving about the map the way Google Earth is moved.
 *
 * Mouse: the left button drags the map, held by the spot that was grabbed, and lets it glide when
 * thrown. The wheel zooms on the spot under the pointer; a double click zooms in there and a double
 * right click zooms out. The right button zooms as it is drawn down or up and turns the map as it
 * is drawn sideways. The middle button, or Shift or Ctrl with the left, tilts and turns the view
 * about the spot under the pointer. Shift with the wheel tilts.
 * Touch: one finger drags; two fingers pinch to zoom and twist to turn, and drawn up or down
 * together they tilt; a double tap zooms in. A tap by itself is told to whoever listens.
 * Keys: the arrows move, + and − zoom, Shift with the arrows turns and tilts.
 */

/** Where the camera stands, said the way a map says it. */
export interface View {
  /** The point of the ground at the middle of the screen: kilometres east, and kilometres south, of the origin. */
  x: number;
  z: number;
  /** Kilometres from that point to the camera. */
  distance: number;
  /** Radians the camera has turned clockwise from looking north. */
  bearing: number;
  /** Radians the camera leans from straight down. */
  tilt: number;
}

type Hold = "drag" | "orbit" | "zoom";

/** Where on the screen a hold began, and the ground that was there. */
interface Pivot {
  x: number;
  y: number;
  ground: THREE.Vector3 | undefined;
}

const NEAREST = 9;
const FARTHEST = 1250;
const STEEPEST = (80 * Math.PI) / 180;
/** Kilometres from which the view starts to be laid flatter, and by which it is as flat as it gets: from high up a low look would see past the end of the land. */
const [FLATTER, FLATTEST] = [90, 900];
/** A press that moves less than this and lasts less than that is a tap. */
const [TAP_PIXELS, TAP_MS] = [8, 350];
/** How far the middle of the screen may wander from the middle of what is shown, in kilometres. */
const REACH = 700;
/** The last tap, and what waits to see whether a second one follows it. */
interface Tap {
  x: number;
  y: number;
  at: number;
  timer: number | undefined;
}

/** The share of the way to its goal the view covers in a millisecond, near enough, when it is sent somewhere. */
const EASE = 0.012;
const TURN_PER_PIXEL = 0.006;
const TILT_PER_PIXEL = 0.005;
const DOUBLE_MS = 350;

export class MapControls {
  /** The middle of the part of the map being shown, which the view may not stray far from. */
  middle = { x: 0, z: 0 };
  /** Where the view is, or is being sent. */
  readonly goal: View;
  readonly #now: View;
  readonly #camera: THREE.PerspectiveCamera;
  readonly #element: HTMLElement;
  readonly #pointers = new Map<number, [x: number, y: number]>();
  readonly #ray = new THREE.Raycaster();
  readonly #ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  #hold: Hold = "drag";
  /** Where on the screen a hold began, and the ground that was there: what an orbit or a zoom turns about. */
  #pivot: Pivot = { x: 0, y: 0, ground: undefined };
  /** Kilometres a millisecond the map was moving when it was let go, to glide on. */
  #glide: [x: number, z: number] = [0, 0];
  /** Zoom still to be done, as the logarithm of its factor, and where on the screen it is about. */
  #zoom = { left: 0, x: 0, y: 0 };
  #moved = 0;
  #lastRight = 0;
  #ease = EASE;
  /** The height of the ground at the middle of the screen, which the view turns about. */
  #floor = 0;
  #flight: { from: View; to: View; hop: number; seconds: number; gone: number } | undefined;
  #tap: Tap = { x: 0, y: 0, at: 0, timer: undefined };
  /** Told where on the screen the map was tapped. */
  onTap: ((clientX: number, clientY: number) => void) | undefined;
  /** How high the ground is at a point of the plane, and so how low the eye may go. */
  heightAt: (x: number, z: number) => number = () => 0;

  constructor(camera: THREE.PerspectiveCamera, element: HTMLElement, start: View) {
    this.#camera = camera;
    this.#element = element;
    this.goal = { ...start };
    this.#now = { ...start };
    this.#place();
    element.addEventListener("pointerdown", (event) => this.#down(event));
    element.addEventListener("pointermove", (event) => this.#move(event));
    for (const end of ["pointerup", "pointercancel"] as const) element.addEventListener(end, (event) => this.#up(event));
    element.addEventListener("wheel", (event) => this.#wheel(event), { passive: false });
    element.addEventListener("dblclick", (event) => {
      clearTimeout(this.#tap.timer);
      this.#zoomSoon(event.clientX, event.clientY, Math.log(0.4));
    });
    element.addEventListener("contextmenu", (event) => event.preventDefault());
    // The middle button would otherwise start the browser's own scrolling.
    element.addEventListener("mousedown", (event) => {
      if (event.button === 1) event.preventDefault();
    });
    element.addEventListener("keydown", (event) => this.#key(event));
  }

  /** Where the view now is. */
  get view(): Readonly<View> {
    return this.#now;
  }

  /** Whether a hand is on the map, or it still glides or flies. */
  get moving(): boolean {
    return this.#pointers.size > 0 || this.#flight !== undefined || this.#glide[0] !== 0 || this.#glide[1] !== 0;
  }

  /** Whether it is on its way somewhere it was sent. */
  get flying(): boolean {
    return this.#flight !== undefined;
  }

  /**
   * Flies somewhere in so many seconds, rising on the way when it is far, as an aeroplane does; any
   * touch takes over. The turn is made the short way round.
   */
  flyTo(view: View, seconds: number): void {
    this.#glide = [0, 0];
    this.#zoom.left = 0;
    const from = { ...this.#now };
    const turn = view.bearing - from.bearing;
    const to = { ...view, bearing: from.bearing + Math.atan2(Math.sin(turn), Math.cos(turn)) };
    Object.assign(this.goal, to);
    if (seconds === 0) {
      this.#flight = undefined;
      return this.#snap();
    }
    const across = Math.hypot(to.x - from.x, to.z - from.z);
    this.#flight = { from, to, hop: Math.log(Math.max(1, across / Math.max(from.distance, to.distance))) * 0.9, seconds, gone: 0 };
  }

  #fly(elapsedMs: number): void {
    const flight = this.#flight;
    if (flight === undefined) return;
    flight.gone = Math.min(1, flight.gone + elapsedMs / 1000 / flight.seconds);
    const share = flight.gone * flight.gone * flight.gone * (flight.gone * (flight.gone * 6 - 15) + 10);
    const { from, to } = flight;
    const mix = (a: number, b: number): number => a + (b - a) * share;
    // Seen from high up a kilometre is little: what is crossed keeps step with the height it is crossed at.
    const across =
      Math.abs(Math.log(to.distance / from.distance)) < 0.7 ? share : (from.distance ** (1 - share) * to.distance ** share - from.distance) / (to.distance - from.distance);
    Object.assign(this.#now, {
      x: from.x + (to.x - from.x) * across,
      z: from.z + (to.z - from.z) * across,
      distance: Math.exp(mix(Math.log(from.distance), Math.log(to.distance)) + Math.sin(share * Math.PI) * flight.hop),
      bearing: mix(from.bearing, to.bearing),
      tilt: mix(from.tilt, to.tilt),
    });
    if (flight.gone === 1) this.#flight = undefined;
  }

  /** The farthest from straight down the view may lean at a height. */
  #lowest(distance: number): number {
    return THREE.MathUtils.lerp(STEEPEST, 0.75, THREE.MathUtils.smoothstep(Math.log(distance), Math.log(FLATTER), Math.log(FLATTEST)));
  }

  /** Moves the camera on by a frame. */
  update(elapsedMs: number): void {
    const ground = this.heightAt(this.#now.x, this.#now.z);
    this.#floor += (ground - this.#floor) * (1 - Math.exp(-elapsedMs / 400));
    if (this.#flight !== undefined) {
      this.#fly(elapsedMs);
      return this.#place();
    }
    if (Math.abs(this.#zoom.left) > 0.0005) {
      // A wheel's zoom is spread over a few frames, each one exactly about the spot it was asked on.
      const now = this.#zoom.left * (1 - Math.exp(-elapsedMs / 70));
      this.#zoom.left -= now;
      this.#zoomAbout(this.#zoom.x, this.#zoom.y, Math.exp(now));
    }
    if (this.#pointers.size === 0 && (this.#glide[0] !== 0 || this.#glide[1] !== 0)) {
      this.goal.x += this.#glide[0] * elapsedMs;
      this.goal.z += this.#glide[1] * elapsedMs;
      const fade = Math.exp(-elapsedMs / 320);
      // Slower than a few pixels a second, at any zoom, is stopped.
      this.#glide = Math.hypot(...this.#glide) < this.goal.distance * 0.000_004 ? [0, 0] : [this.#glide[0] * fade, this.#glide[1] * fade];
    }
    this.goal.x = THREE.MathUtils.clamp(this.goal.x, this.middle.x - REACH, this.middle.x + REACH);
    this.goal.z = THREE.MathUtils.clamp(this.goal.z, this.middle.z - REACH, this.middle.z + REACH);
    this.goal.tilt = Math.min(this.goal.tilt, this.#lowest(this.goal.distance));
    const share = 1 - Math.exp(-elapsedMs * this.#ease);
    this.#now.x += (this.goal.x - this.#now.x) * share;
    this.#now.z += (this.goal.z - this.#now.z) * share;
    this.#now.distance *= (this.goal.distance / this.#now.distance) ** share;
    this.#now.bearing += (this.goal.bearing - this.#now.bearing) * share;
    this.#now.tilt += (this.goal.tilt - this.#now.tilt) * share;
    this.#place();
  }

  #place(): void {
    const { x, z, distance, bearing, tilt } = this.#now;
    const lean = Math.min(tilt, this.#lowest(distance));
    this.#camera.position.set(x - Math.sin(bearing) * Math.sin(lean) * distance, this.#floor + Math.cos(lean) * distance, z + Math.cos(bearing) * Math.sin(lean) * distance);
    // Over a hill the eye goes over it.
    this.#camera.position.y = Math.max(this.#camera.position.y, this.heightAt(this.#camera.position.x, this.#camera.position.z) + 1.2);
    // Straight down has no up of its own: the bearing says which way the top of the screen faces.
    this.#camera.up.set(Math.sin(bearing), lean < 0.01 ? 0 : 1, -Math.cos(bearing)).normalize();
    this.#camera.lookAt(x, this.#floor, z);
    this.#camera.updateMatrixWorld();
  }

  /** The point of the ground under a place on the screen, as the camera stands now. */
  under(clientX: number, clientY: number): THREE.Vector3 | undefined {
    const box = this.#element.getBoundingClientRect();
    this.#ray.setFromCamera(new THREE.Vector2(((clientX - box.left) / box.width) * 2 - 1, -((clientY - box.top) / box.height) * 2 + 1), this.#camera);
    this.#ground.constant = -this.#floor;
    const hit = this.#ray.ray.intersectPlane(this.#ground, new THREE.Vector3());
    // Near the horizon the ground under the pointer is leagues away, and a nudge would fling the map.
    return hit === null || hit.distanceTo(this.#camera.position) > this.#now.distance * 6 ? undefined : hit;
  }

  /** Takes the view straight to its goal, for moves that must stay under the hand. */
  #snap(): void {
    Object.assign(this.#now, this.goal);
    this.#place();
  }

  /** Slides the map so that a point of the ground comes back under a place on the screen. */
  #pin(ground: THREE.Vector3 | undefined, clientX: number, clientY: number): void {
    const drifted = this.under(clientX, clientY);
    if (ground === undefined || drifted === undefined) return;
    this.goal.x += ground.x - drifted.x;
    this.goal.z += ground.z - drifted.z;
    this.#snap();
  }

  /** A hand on the map stops whatever it was doing by itself, where it now is. */
  #held(): void {
    this.#ease = EASE;
    this.#flight = undefined;
    this.#glide = [0, 0];
    Object.assign(this.goal, this.#now);
  }

  #down(event: PointerEvent): void {
    this.#element.setPointerCapture(event.pointerId);
    this.#pointers.set(event.pointerId, [event.clientX, event.clientY]);
    this.#held();
    this.#zoom.left = 0;
    this.#moved = performance.now();
    clearTimeout(this.#tap.timer);
    // A second finger makes it no tap. Timed by when the finger came and went: a slow phone hears of both late.
    this.#tap = { x: event.clientX, y: event.clientY, at: this.#pointers.size === 1 && event.button === 0 ? event.timeStamp : 0, timer: undefined };
    const mouse = event.pointerType === "mouse";
    this.#hold = mouse && event.button === 2 ? "zoom" : mouse && (event.button === 1 || event.shiftKey || event.ctrlKey) ? "orbit" : "drag";
    this.#pivot = { x: event.clientX, y: event.clientY, ground: this.under(event.clientX, event.clientY) };
    if (mouse && event.button === 2) {
      if (this.#moved - this.#lastRight < DOUBLE_MS) this.#zoomSoon(event.clientX, event.clientY, Math.log(2.5));
      this.#lastRight = this.#moved;
    }
  }

  #up(event: PointerEvent): void {
    if (!this.#pointers.delete(event.pointerId)) return;
    const { x, y, at } = this.#tap;
    if (event.type === "pointerup" && event.timeStamp - at < TAP_MS && Math.hypot(event.clientX - x, event.clientY - y) < TAP_PIXELS) {
      this.#glide = [0, 0];
      // Whoever taps twice is zooming in.
      this.#tap.timer = window.setTimeout(() => this.onTap?.(x, y), 260);
    }
    // A hand lifted long after it last moved was resting, not throwing; and only a drag is thrown.
    if (performance.now() - this.#moved > 80 || this.#hold !== "drag") this.#glide = [0, 0];
    // The finger that stays down starts a drag of its own from where it is.
    this.#hold = "drag";
  }

  /** Turns and tilts the view about the spot the hold began on, which stays where it is on the screen. */
  #orbit(byX: number, byY: number): void {
    this.goal.bearing += byX * TURN_PER_PIXEL;
    this.goal.tilt = THREE.MathUtils.clamp(this.goal.tilt - byY * TILT_PER_PIXEL, 0, STEEPEST);
    this.#snap();
    this.#pin(this.#pivot.ground, this.#pivot.x, this.#pivot.y);
  }

  #move(event: PointerEvent): void {
    const last = this.#pointers.get(event.pointerId);
    if (last === undefined) return;
    // Once it has gone this far it is a drag, even if it comes back.
    if (Math.hypot(event.clientX - this.#tap.x, event.clientY - this.#tap.y) >= TAP_PIXELS) this.#tap.at = 0;
    const now = performance.now();
    const elapsed = now - this.#moved;
    this.#moved = now;
    const other = [...this.#pointers].find(([id]) => id !== event.pointerId)?.[1];
    this.#pointers.set(event.pointerId, [event.clientX, event.clientY]);
    const byX = event.clientX - last[0];
    const byY = event.clientY - last[1];

    if (other === undefined) {
      if (this.#hold === "orbit") return this.#orbit(byX, byY);
      if (this.#hold === "zoom") {
        // Drawn towards you the ground comes nearer; drawn sideways the map turns about the same spot.
        this.#zoomAbout(this.#pivot.x, this.#pivot.y, Math.exp(-byY * 0.008));
        return this.#orbit(byX * 0.6, 0);
      }
      const from = this.under(last[0], last[1]);
      const to = this.under(event.clientX, event.clientY);
      if (from === undefined || to === undefined) return;
      this.goal.x += from.x - to.x;
      this.goal.z += from.z - to.z;
      // The throw is the speed of the last few moves, not of one jittery one.
      if (elapsed > 0) this.#glide = [this.#glide[0] * 0.5 + ((from.x - to.x) / elapsed) * 0.5, this.#glide[1] * 0.5 + ((from.z - to.z) / elapsed) * 0.5];
      return this.#snap();
    }

    // Two fingers. Where their middle, their spread and their slant were, and are.
    const before = {
      x: (last[0] + other[0]) / 2,
      y: (last[1] + other[1]) / 2,
      spread: Math.hypot(last[0] - other[0], last[1] - other[1]),
      slant: Math.atan2(last[1] - other[1], last[0] - other[0]),
    };
    const after = {
      x: (event.clientX + other[0]) / 2,
      y: (event.clientY + other[1]) / 2,
      spread: Math.hypot(event.clientX - other[0], event.clientY - other[1]),
      slant: Math.atan2(event.clientY - other[1], event.clientX - other[0]),
    };
    this.#glide = [0, 0];
    const twist = Math.atan2(Math.sin(after.slant - before.slant), Math.cos(after.slant - before.slant));
    const sideBySide = Math.abs(Math.sin(after.slant)) < 0.5;
    const steady = Math.abs(after.spread - before.spread) < 1.5 && Math.abs(twist) < 0.012;
    // Side by side and moving up or down without spreading or twisting: that is the tilt.
    if (sideBySide && steady && Math.abs(byY) > Math.abs(byX)) {
      this.goal.tilt = THREE.MathUtils.clamp(this.goal.tilt - byY * TILT_PER_PIXEL * 0.6, 0, STEEPEST);
      return this.#snap();
    }
    // Otherwise the ground that was between the fingers stays between them, however they spread and turn.
    const held = this.under(before.x, before.y);
    this.goal.distance = THREE.MathUtils.clamp((this.goal.distance * before.spread) / Math.max(1, after.spread), NEAREST, FARTHEST);
    this.goal.bearing -= twist;
    this.#snap();
    this.#pin(held, after.x, after.y);
  }

  /** Zooms by a factor at once, keeping the ground under a place on the screen where it is. */
  #zoomAbout(clientX: number, clientY: number, factor: number): void {
    const held = this.under(clientX, clientY);
    this.goal.distance = THREE.MathUtils.clamp(this.goal.distance * factor, NEAREST, FARTHEST);
    this.#snap();
    this.#pin(held, clientX, clientY);
  }

  /** Asks for a zoom to be played out over the coming frames, about a place on the screen. */
  #zoomSoon(clientX: number, clientY: number, logFactor: number): void {
    this.#held();
    this.#zoom = { left: this.#zoom.left + logFactor, x: clientX, y: clientY };
  }

  #wheel(event: WheelEvent): void {
    event.preventDefault();
    // A mouse wheel counts lines, a trackpad pixels, and a trackpad pinch arrives as a wheel with Ctrl held.
    const pixels = THREE.MathUtils.clamp(event.deltaMode === WheelEvent.DOM_DELTA_LINE ? event.deltaY * 32 : event.deltaY, -300, 300);
    if (event.shiftKey) {
      this.#held();
      this.goal.tilt = THREE.MathUtils.clamp(this.goal.tilt + pixels * 0.002, 0, STEEPEST);
      return this.#snap();
    }
    this.#zoomSoon(event.clientX, event.clientY, pixels * (event.ctrlKey ? 0.012 : 0.0028));
  }

  #key(event: KeyboardEvent): void {
    if (event.metaKey || event.ctrlKey) return;
    const box = this.#element.getBoundingClientRect();
    const zoom = (logFactor: number): void => this.#zoomSoon(box.left + box.width / 2, box.top + box.height / 2, logFactor);
    const go = (alongAhead: number, alongRight: number): void => {
      const step = this.goal.distance * 0.15;
      const ahead: [number, number] = [Math.sin(this.goal.bearing), -Math.cos(this.goal.bearing)];
      this.goal.x += (ahead[0] * alongAhead - ahead[1] * alongRight) * step;
      this.goal.z += (ahead[1] * alongAhead + ahead[0] * alongRight) * step;
    };
    const turn = (bearing: number, tilt: number): void => {
      this.goal.bearing += bearing;
      this.goal.tilt = THREE.MathUtils.clamp(this.goal.tilt + tilt, 0, STEEPEST);
    };
    const moves = new Map<string, () => void>([
      ["ArrowUp", () => (event.shiftKey ? turn(0, 0.12) : go(1, 0))],
      ["ArrowDown", () => (event.shiftKey ? turn(0, -0.12) : go(-1, 0))],
      ["ArrowLeft", () => (event.shiftKey ? turn(-0.15, 0) : go(0, -1))],
      ["ArrowRight", () => (event.shiftKey ? turn(0.15, 0) : go(0, 1))],
      ["+", () => zoom(Math.log(0.6))],
      ["=", () => zoom(Math.log(0.6))],
      ["-", () => zoom(Math.log(1 / 0.6))],
    ]);
    const move = moves.get(event.key);
    if (move === undefined) return;
    event.preventDefault();
    this.#held();
    move();
  }
}
