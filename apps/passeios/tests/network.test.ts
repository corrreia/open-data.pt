import { describe, expect, it } from "vitest";
import type { Point } from "../bake/lines.ts";
import { Network, type Road } from "../bake/network.ts";

const road = (coordinates: Point[], more: Partial<Road> = {}): Road => ({
  class: "primary",
  link: false,
  max_speed_kmh: null,
  one_way: null,
  geometry: { coordinates },
  ...more,
});
/** A straight road east along a parallel, with a point every kilometre or so: enough nodes to count as a network. */
const east = (latitude: number, from: number, count: number): Point[] => Array.from({ length: count }, (_, i) => [from + i / 100, latitude]);
const LONG = 400;

describe("the road network", () => {
  it("takes longer on a slower road", () => {
    const [fast, slow] = [120, 50].map((max_speed_kmh) => {
      const network = new Network([road(east(39, -9, LONG), { class: "motorway", max_speed_kmh })]),
        [from, to] = [network.snap([-9, 39]).node, network.snap([-8, 39]).node];
      return network.minutesFrom(from, [to], 600)[0];
    });
    // 86.4 km: at 112 km/h and a bit, and at 48.
    expect(fast).toBeGreaterThan(42);
    expect(fast).toBeLessThan(48);
    expect(slow).toBeCloseTo((86.4 / 48) * 60, 0);
  });

  it("goes round where the road is one way", () => {
    const there = east(39, -9, LONG),
      back = there.map(([x], i): Point => [x, i === 0 || i === LONG - 1 ? 39 : 39.1]),
      network = new Network([road(there, { one_way: "forward" }), road(back, { one_way: "backward" })]),
      [a, b] = [network.snap([-8, 39]).node, network.snap([-7.9, 39]).node];
    const [out] = network.minutesFrom(a, [b], 2000),
      [home] = network.minutesFrom(b, [a], 2000);
    expect(out).toBeLessThan(10);
    expect(home).toBeGreaterThan(300);
  });

  it("does not reach past the limit, nor stop at a stray piece of road", () => {
    const network = new Network([road(east(39, -9, LONG)), road(east(39.05, -8, 3))]);
    expect(network.snap([-8, 39.05]).km).toBeGreaterThan(5);
    expect(network.minutesFrom(network.snap([-9, 39]).node, [network.snap([-6, 39]).node], 60)).toEqual([Infinity]);
  });
});
