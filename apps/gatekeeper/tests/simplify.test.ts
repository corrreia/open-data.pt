import { describe, expect, it } from "vitest";
import { simplifyGeometry } from "#/simplify";

describe("simplifying an outline too large to store", () => {
  /** A ring round a square about 1 km across, with a vertex every few centimetres and each one up to a centimetre off the line. */
  function denseRing(vertices: number): number[][] {
    const ring: number[][] = [];
    const corners = [
      [-8.0, 39.0],
      [-7.99, 39.0],
      [-7.99, 39.009],
      [-8.0, 39.009],
    ];
    for (let side = 0; side < 4; side += 1) {
      const [from, to] = [corners[side]!, corners[(side + 1) % 4]!];
      for (let step = 0; step < vertices / 4; step += 1) {
        const along = step / (vertices / 4);
        const wobble = (step % 2 === 0 ? 1 : -1) * 0.00000009; // about a centimetre
        ring.push([from[0]! + (to[0]! - from[0]!) * along + wobble, from[1]! + (to[1]! - from[1]!) * along + wobble]);
      }
    }
    ring.push(ring[0]!);
    return ring;
  }

  it("drops the vertices within the tolerance, keeps the ring closed, and keeps a corner a metre out", () => {
    const ring = denseRing(40_000);
    // A notch two metres into the first side must survive a quarter-metre simplification.
    ring.splice(5_000, 0, [-7.9975, 39.0 + 0.000018]);
    const simplified = simplifyGeometry({ type: "Polygon", coordinates: [ring] }, 0.25);
    // SAFETY: simplifying a Polygon returns a Polygon, whose coordinates are rings of positions.
    const out = simplified.coordinates as number[][][];
    expect(out[0]!.length).toBeLessThan(20);
    expect(out[0]![0]).toEqual(out[0]!.at(-1));
    expect(out[0]).toContainEqual([-7.9975, 39.0 + 0.000018]);
  });

  it("leaves points, and a ring that cannot lose a vertex, as they are", () => {
    const small = {
      type: "Polygon",
      coordinates: [
        [
          [-8, 39],
          [-7.99, 39],
          [-7.99, 39.01],
          [-8, 39],
        ],
      ],
    };
    expect(simplifyGeometry(small, 1)).toEqual(small);
    const point = { type: "Point", coordinates: [-8, 39] };
    expect(simplifyGeometry(point, 1)).toEqual(point);
    // SAFETY: simplifying a LineString returns a LineString, whose coordinates are positions.
    const line = simplifyGeometry(
      {
        type: "LineString",
        coordinates: [
          [-8, 39],
          [-7.995, 39.0000001],
          [-7.99, 39],
        ],
      },
      0.25,
    ).coordinates as number[][];
    expect(line).toEqual([
      [-8, 39],
      [-7.99, 39],
    ]);
  });
});
