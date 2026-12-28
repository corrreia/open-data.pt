/** The road network, and how long it takes to drive on it. */
import type { Point } from "./lines.ts";

/** A row of `overture-main-roads`, `-secondary-roads`, `-tertiary-roads` or `-minor-roads`. */
export interface Road {
  class: "motorway" | "trunk" | "primary" | "secondary" | "tertiary" | "unclassified";
  /** A slip road. */
  link: boolean;
  max_speed_kmh: number | null;
  one_way: "forward" | "backward" | null;
  geometry: { coordinates: Point[] };
}

/** Kilometres an hour a car keeps up on an open road of each class. */
const FREE = { motorway: 112, trunk: 88, primary: 70, secondary: 60, tertiary: 50, unclassified: 38 } satisfies Record<Road["class"], number>;
const LINK_KMH = 48;
const KM_PER_DEGREE = 111.195;
const SQUEEZE = Math.cos((39.5 * Math.PI) / 180);
/** Side of the squares junctions are counted in. */
const SQUARE_KM = 0.3;

const flat = ([longitude, latitude]: Point): [x: number, y: number] => [longitude * SQUEEZE * KM_PER_DEGREE, latitude * KM_PER_DEGREE];
const squareOf = (x: number, y: number, side: number): number => Math.floor(x / side) * 1_000_003 + Math.floor(y / side);

interface Piece {
  from: number;
  to: number;
  km: number;
  road: Road;
}

export interface Snap {
  node: number;
  km: number;
}

export class Network {
  private readonly x: Float64Array;
  private readonly y: Float64Array;
  /** Node `n` leads to `ends[k]` in `minutes[k]`, for k from `first[n]` to `first[n + 1]`. */
  private readonly first: Uint32Array;
  private readonly ends: Uint32Array;
  private readonly minutes: Float32Array;
  /** Whether a node is on a piece of the network large enough to be driven on. */
  private readonly used: Uint8Array;
  private readonly squares = new Map<number, number[]>();

  constructor(roads: readonly Road[]) {
    // Segments that meet share a point, exactly: that is where the network has its nodes.
    const uses = new Map<string, number>(),
      name = (point: Point): string => `${point[0]},${point[1]}`;
    for (const { geometry } of roads) {
      const { coordinates } = geometry,
        ends = [coordinates[0], coordinates[coordinates.length - 1]];
      for (const key of [...new Set(coordinates.map(name)), ...ends.map(name)]) uses.set(key, (uses.get(key) ?? 0) + 1);
    }
    const nodes = new Map<string, number>(),
      points: Point[] = [],
      halfway = new Set<number>(),
      pieces: Piece[] = [],
      node = (point: Point): number => {
        const key = name(point),
          known = nodes.get(key) ?? points.length;
        if (known === points.length) {
          nodes.set(key, known);
          points.push(point);
        }
        return known;
      };
    for (const road of roads) {
      const { coordinates } = road.geometry,
        squeeze = Math.cos((coordinates[0][1] * Math.PI) / 180),
        along = [0];
      for (let i = 1; i < coordinates.length; i++) {
        const [x0, y0] = coordinates[i - 1],
          [x1, y1] = coordinates[i];
        along.push(along[i - 1] + Math.hypot((x1 - x0) * squeeze, y1 - y0) * KM_PER_DEGREE);
      }
      const junctions = [...coordinates.keys()].filter((i) => i === 0 || i === coordinates.length - 1 || (uses.get(name(coordinates[i])) ?? 0) > 1),
        cuts: number[] = [];
      for (const junction of junctions) {
        // A country road that meets nothing has a node every 300 m, so that a place beside it is not held to the next junction.
        let last = cuts.at(-1) ?? junction;
        for (let i = last + 1; i < junction; i++) {
          if (along[i] - along[last] <= 0.3 || along[junction] - along[i] <= 0.15) continue;
          cuts.push(i);
          halfway.add(node(coordinates[i]));
          last = i;
        }
        cuts.push(junction);
      }
      for (let i = 1; i < cuts.length; i++) {
        pieces.push({ from: node(coordinates[cuts[i - 1]]), to: node(coordinates[cuts[i]]), km: along[cuts[i]] - along[cuts[i - 1]], road });
      }
    }
    this.x = Float64Array.from(points, (point) => flat(point)[0]);
    this.y = Float64Array.from(points, (point) => flat(point)[1]);

    // Where junctions are close together there are houses, crossings and lights.
    const junctions = new Map<number, number>(),
      square = (n: number): number => squareOf(this.x[n], this.y[n], SQUARE_KM);
    for (let n = 0; n < points.length; n++) if (!halfway.has(n)) junctions.set(square(n), (junctions.get(square(n)) ?? 0) + 1);
    const town = (n: number): number => Math.min(1, Math.max(0, ((junctions.get(square(n)) ?? 0) - 5) / 14));

    const edges: { from: number; to: number; minutes: number }[] = [];
    for (const { from, to, km, road } of pieces) {
      const motorway = road.class === "motorway",
        built = (town(from) + town(to)) / 2;
      let speed: number = road.link ? Math.min(FREE[road.class], LINK_KMH) : FREE[road.class];
      if (road.max_speed_kmh) speed = Math.min(speed * 1.08, road.max_speed_kmh * (motorway ? 0.96 : 0.86));
      if (!motorway) speed *= 1 - 0.6 * built;
      const minutes = (km / speed) * 60 + (motorway || halfway.has(to) ? 0 : 0.012 + 0.1 * built);
      if (road.one_way !== "backward") edges.push({ from, to, minutes });
      if (road.one_way !== "forward") edges.push({ from: to, to: from, minutes });
    }
    edges.sort((a, b) => a.from - b.from);
    this.first = new Uint32Array(points.length + 1);
    for (const { from } of edges) this.first[from + 1]++;
    for (let n = 0; n < points.length; n++) this.first[n + 1] += this.first[n];
    this.ends = Uint32Array.from(edges, (edge) => edge.to);
    this.minutes = Float32Array.from(edges, (edge) => edge.minutes);

    // Each island has a network of its own, Corvo's of a few dozen nodes. On the mainland a small one is a stray piece of road.
    this.used = new Uint8Array(points.length);
    for (const group of this.circuits()) {
      if (group.length > 300 || (group.length > 15 && points[group[0]][0] < -12)) for (const n of group) this.used[n] = 1;
    }
    for (let n = 0; n < points.length; n++) {
      if (this.used[n] === 0) continue;
      const key = squareOf(this.x[n], this.y[n], 1),
        there = this.squares.get(key);
      if (there === undefined) this.squares.set(key, [n]);
      else there.push(n);
    }
  }

  get size(): number {
    return this.x.length;
  }

  /** The groups of nodes from each of which every other can be driven to and back (Tarjan's algorithm, without recursion). */
  private circuits(): number[][] {
    const { first, ends } = this,
      count = this.size,
      order = new Uint32Array(count),
      low = new Uint32Array(count),
      waiting = new Uint8Array(count),
      next = Uint32Array.from(first.subarray(0, count)),
      stack: number[] = [],
      groups: number[][] = [];
    let time = 0;
    for (let root = 0; root < count; root++) {
      if (order[root] !== 0) continue;
      const path = [root];
      order[root] = low[root] = ++time;
      stack.push(root);
      waiting[root] = 1;
      while (path.length > 0) {
        const n = path[path.length - 1];
        if (next[n] < first[n + 1]) {
          const to = ends[next[n]++];
          if (order[to] === 0) {
            order[to] = low[to] = ++time;
            stack.push(to);
            waiting[to] = 1;
            path.push(to);
          } else if (waiting[to] === 1) low[n] = Math.min(low[n], order[to]);
          continue;
        }
        path.pop();
        if (path.length > 0) low[path[path.length - 1]] = Math.min(low[path[path.length - 1]], low[n]);
        if (low[n] !== order[n]) continue;
        const group = stack.splice(stack.lastIndexOf(n));
        for (const each of group) waiting[each] = 0;
        groups.push(group);
      }
    }
    return groups;
  }

  /** The node nearest to a point. */
  snap(point: Point): Snap {
    const [x, y] = flat(point);
    let best: Snap = { node: -1, km: Infinity };
    // One ring of squares further than the first that has a node, since the nearest may be just across a side.
    for (let ring = 0; ring < 60 && best.km > ring - 1; ring++) {
      for (let i = -ring; i <= ring; i++) {
        for (let j = -ring; j <= ring; j++) {
          if (Math.max(Math.abs(i), Math.abs(j)) !== ring) continue;
          for (const node of this.squares.get(squareOf(x + i, y + j, 1)) ?? []) {
            const km = Math.hypot(this.x[node] - x, this.y[node] - y);
            if (km < best.km) best = { node, km };
          }
        }
      }
    }
    if (best.node < 0) throw new Error(`no road near ${point.join(", ")}`);
    return best;
  }

  /** Minutes from a node to each of `goals`, or Infinity to those over `limit` away. */
  minutesFrom(start: number, goals: readonly number[], limit: number): number[] {
    const { first, ends, minutes, used } = this,
      best = this.reached.fill(Infinity),
      queue = new Queue();
    best[start] = 0;
    queue.push(start, 0);
    for (let node = queue.pop(); node >= 0; node = queue.pop()) {
      const at = queue.cost;
      if (at > best[node]) continue;
      for (let k = first[node]; k < first[node + 1]; k++) {
        const to = ends[k],
          there = at + minutes[k];
        if (there >= best[to] || there > limit || used[to] === 0) continue;
        best[to] = there;
        queue.push(to, there);
      }
    }
    return goals.map((goal) => best[goal]);
  }
  private get reached(): Float64Array {
    return (this.scratch ??= new Float64Array(this.size));
  }
  private scratch: Float64Array | undefined;
}

/** A binary heap of nodes by cost. */
class Queue {
  /** The cost of the node `pop` gave last. */
  cost = 0;
  private readonly nodes: number[] = [];
  private readonly costs: number[] = [];

  push(node: number, cost: number): void {
    const { nodes, costs } = this;
    let i = nodes.length;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (costs[parent] <= cost) break;
      nodes[i] = nodes[parent];
      costs[i] = costs[parent];
      i = parent;
    }
    nodes[i] = node;
    costs[i] = cost;
  }

  /** The cheapest node, or -1 when there are none. */
  pop(): number {
    const { nodes, costs } = this,
      top = nodes[0],
      node = nodes.pop(),
      cost = costs.pop();
    if (node === undefined || cost === undefined) return -1;
    if (nodes.length === 0) {
      this.cost = cost;
      return node;
    }
    this.cost = costs[0];
    let i = 0;
    for (;;) {
      let child = 2 * i + 1;
      if (child >= nodes.length) break;
      if (child + 1 < nodes.length && costs[child + 1] < costs[child]) child++;
      if (costs[child] >= cost) break;
      nodes[i] = nodes[child];
      costs[i] = costs[child];
      i = child;
    }
    nodes[i] = node;
    costs[i] = cost;
    return top;
  }
}
