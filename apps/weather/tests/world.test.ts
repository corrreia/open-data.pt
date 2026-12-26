import { describe, expect, it } from "vitest";
import { Drops, MOST_DROPS } from "../src/world/drops.ts";
import { skyAt, skyOf } from "../src/world/weather.ts";

const NOON = { elevation: 60, azimuth: 180 };
const NIGHT = { elevation: -30, azimuth: 0 };

describe("skyAt", () => {
  it("draws the forecast when nothing was measured", () => {
    expect(skyAt("1", undefined, NOON, false)).toEqual(skyOf("clear"));
  });

  it("does not rain where the station measured none, whatever was forecast", () => {
    const sky = skyAt("9", { rain: 0, radiation: undefined, temperature: 12 }, NIGHT, false);
    expect(sky.rain).toBe(0);
    expect(sky.storm).toBe(0);
  });

  it("rains harder for more millimetres, under cloud, and snows when it freezes", () => {
    const [light, heavy] = [1, 10].map((rain) => skyAt("1", { rain, radiation: undefined, temperature: 12 }, NIGHT, false));
    expect(light?.rain).toBeGreaterThan(0);
    expect(heavy?.rain).toBeGreaterThan(light?.rain ?? 1);
    expect(light?.cover).toBeGreaterThan(0.7);
    const frozen = skyAt("1", { rain: 1, radiation: undefined, temperature: -1 }, NIGHT, false);
    expect(frozen.rain).toBe(0);
    expect(frozen.snow).toBeGreaterThan(0);
  });

  it("reads the cloud from the light that arrived, but only by day", () => {
    const measured = { rain: undefined, radiation: 300, temperature: 15 };
    expect(skyAt("1", measured, NOON, false).cover).toBeGreaterThan(0.8);
    expect(skyAt("4", { ...measured, radiation: 2900 }, NOON, false).cover).toBeLessThan(0.2);
    expect(skyAt("1", { ...measured, radiation: 0 }, NIGHT, false).cover).toBe(skyOf("clear").cover);
  });
});

describe("Drops", () => {
  const pane = (): Drops => {
    let seed = 7;
    const drops = new Drops(() => (seed = (seed * 16_807) % 2_147_483_647) / 2_147_483_647);
    drops.width = 390;
    drops.height = 800;
    return drops;
  };

  it("fills with rain up to its limit and dries when it stops", () => {
    const drops = pane();
    for (let step = 0; step < 600; step++) drops.step(1 / 30, 1, 0);
    expect(drops.drops.length).toBeGreaterThan(40);
    expect(drops.drops.length).toBeLessThanOrEqual(MOST_DROPS);
    for (let step = 0; step < 1800; step++) drops.step(1 / 30, 0, 0);
    expect(drops.drops).toHaveLength(0);
  });

  it("joins two drops that touch into one with the water of both", () => {
    const drops = pane();
    drops.add(100, 400, 4);
    drops.add(103, 400, 4);
    drops.step(0.001, 0.1, 0);
    expect(drops.drops).toHaveLength(1);
    expect(drops.drops[0]?.size).toBeCloseTo(Math.cbrt(128), 1);
  });

  it("clears the glass under a finger", () => {
    const drops = pane();
    drops.add(100, 400, 4);
    drops.add(300, 100, 4);
    drops.wipe(100, 400, 30);
    expect(drops.drops.some((drop) => Math.hypot(drop.x - 100, drop.y - 400) < 20)).toBe(false);
    expect(drops.drops.some((drop) => drop.x === 300)).toBe(true);
  });
});
