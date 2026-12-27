/**
 * Rain on the pane: every drop big enough to run is followed on its own. They land, drink the ones
 * they touch, and once too heavy to hold they slide, in fits and starts, leaving a wet trail that
 * beads up behind them. Measured in CSS pixels, y upwards.
 */

interface Drop {
  x: number;
  y: number;
  /** Its radius. */
  size: number;
  /** Pixels a second it is falling. */
  speed: number;
  /** How drawn out it is, nought to about two. */
  stretch: number;
  /** Pixels still to go before it leaves a bead behind. */
  trail: number;
  /** What it is still settling by: the splash of landing. */
  spread: number;
  gone: boolean;
}

export const MOST_DROPS = 260;
/** Heavier than this a drop lets go of the glass. */
const HOLD = 8.5;

export class Drops {
  drops: Drop[] = [];
  width = 1;
  height = 1;
  #due = 0;
  readonly #roll: () => number;

  constructor(roll: () => number = Math.random) {
    this.#roll = roll;
  }

  add(x: number, y: number, size: number): void {
    if (this.drops.length >= MOST_DROPS) return;
    this.drops.push({ x, y, size, speed: 0, stretch: 0, trail: 30 + this.#roll() * 40, spread: 1, gone: false });
  }

  /** Clears the glass about a point: a finger drawn over it. Its water runs down from under the finger. */
  wipe(x: number, y: number, radius: number): void {
    let water = 0;
    for (const drop of this.drops) {
      if (Math.hypot(drop.x - x, drop.y - y) > radius) continue;
      water += drop.size ** 3;
      drop.gone = true;
    }
    this.drops = this.drops.filter((drop) => !drop.gone);
    if (water > 0) this.add(x + (this.#roll() - 0.5) * radius, y - radius, Math.min(12, Math.cbrt(water)));
  }

  /** Moves everything on by so many seconds, with rain falling at a strength from nought to one. */
  step(elapsed: number, rain: number, lean: number): void {
    const area = (this.width * this.height) / 330_000;
    this.#due += elapsed * rain * 34 * area;
    while (this.#due >= 1) {
      this.#due -= 1;
      const size = 1.8 + this.#roll() ** 3 * 7.5;
      this.add(this.#roll() * this.width, this.#roll() * this.height * 1.05, size);
    }
    for (const drop of this.drops) {
      drop.spread = Math.max(0, drop.spread - elapsed * 5);
      // Dry air takes back what the rain no longer feeds.
      if (rain < 0.05) drop.size -= elapsed * 0.35;
      if (drop.size > HOLD || drop.speed > 0) {
        // Heavier drops run faster, and none runs evenly: the glass catches it and lets it go.
        const pull = drop.size > HOLD * 0.72 ? (drop.size - HOLD * 0.6) * 62 : 0;
        const caught = this.#roll() < elapsed * 1.5 ? 0.15 : 1;
        drop.speed += (pull - drop.speed) * Math.min(1, elapsed * 5);
        drop.speed *= caught;
        if (pull === 0 && drop.speed < 6) drop.speed = 0;
        const fall = drop.speed * elapsed;
        drop.y -= fall;
        drop.x += lean * fall * 0.22 + Math.sin(drop.y * 0.06 + drop.trail) * fall * 0.06;
        drop.trail -= fall;
        if (drop.trail <= 0) {
          const left = drop.size * (0.22 + this.#roll() * 0.2);
          this.add(drop.x + (this.#roll() - 0.5) * 3, drop.y + drop.size * 2.2, left);
          drop.size = Math.cbrt(Math.max(0, drop.size ** 3 - left ** 3 * 1.5));
          drop.trail = 16 + this.#roll() * 46;
        }
      }
      drop.stretch += (Math.min(1.9, drop.speed / 150) - drop.stretch) * Math.min(1, elapsed * 8);
      if (drop.size < 0.8 || drop.y < -60) drop.gone = true;
    }
    this.#merge();
    this.drops = this.drops.filter((drop) => !drop.gone);
  }

  /** The bigger of two that touch drinks the smaller. */
  #merge(): void {
    const order = this.drops.toSorted((a, b) => a.x - b.x);
    for (const [index, drop] of order.entries()) {
      if (drop.gone) continue;
      for (let next = index + 1; next < order.length; next++) {
        const other = order[next];
        if (other === undefined || other.x - drop.x > 26) break;
        if (other.gone || Math.hypot(other.x - drop.x, other.y - drop.y) > (drop.size + other.size) * 0.82) continue;
        const [big, small] = drop.size >= other.size ? [drop, other] : [other, drop];
        big.size = Math.min(15, Math.cbrt(big.size ** 3 + small.size ** 3));
        big.spread = 0.5;
        small.gone = true;
        if (small === drop) break;
      }
    }
  }
}
