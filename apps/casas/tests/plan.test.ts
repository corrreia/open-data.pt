import { describe, expect, it } from "vitest";
import { kindOf, planOf } from "../src/plan.ts";

describe("planOf", () => {
  it.each([5, 23, 46, 60, 80, 100, 115, 150, 220, 330])("draws %i m² to scale, with every piece inside its room", (area) => {
    const plan = planOf(area);
    expect(plan.width * plan.depth).toBeCloseTo(area);
    for (const room of plan.rooms) {
      for (const { x, z } of room.items) {
        expect(x > room.x0 && x < room.x1 && z > room.z0 && z < room.z1).toBe(true);
      }
    }
  });

  it("stops growing where a house stops being believable", () => {
    expect(planOf(900).width).toBe(planOf(340).width);
  });
});

it("kindOf counts bedrooms by the smallest area the law allows", () => {
  expect([34, 35, 52, 71.9, 72, 200].map(kindOf)).toEqual([0, 1, 2, 2, 3, 6]);
});
