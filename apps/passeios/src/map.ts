/** The map on which a town is chosen: the mainland, with the Azores and Madeira in boxes beside it. */
import type { Schedule } from "./day.ts";
import type { Group } from "./messages.ts";
import type { Kind, Places, Town } from "./places.ts";

export const GROUPS = { p: "sea", s: "sea", r: "sea", w: "way", b: "way", a: "town", m: "mus", u: "mus", f: "mus", t: "spa" } satisfies Record<Kind, Group>;
export const HUES = { sea: "#0f86a8", way: "#5b9a2f", town: "#d9642a", mus: "#8a4fa3", spa: "#e0457b" } satisfies Record<Group, string>;
const INK = "#14314a";

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
  to: (longitude: number, latitude: number) => [x: number, y: number];
}

function box([west, east, south, north]: readonly [number, number, number, number], x: number, y: number, width: number, height: number): Box {
  const squeeze = Math.cos((((south + north) / 2) * Math.PI) / 180),
    scale = Math.min(width / ((east - west) * squeeze), height / (north - south)),
    left = x + (width - (east - west) * squeeze * scale) / 2,
    top = y + (height - (north - south) * scale) / 2;
  return { x, y, width, height, to: (longitude, latitude) => [left + (longitude - west) * squeeze * scale, top + (north - latitude) * scale] };
}

interface Boxes {
  islands: Box[];
  /** Which box a point is in. */
  at: (longitude: number, latitude: number) => Box;
}

function boxes(width: number, height: number): Boxes {
  const side = Math.min(150, width * 0.33),
    mainland = box([-9.6, -6.1, 36.9, 42.2], width * 0.2, 8, width * 0.8 - 6, height - 16),
    azores = box([-31.4, -24.9, 36.8, 39.85], 8, height * 0.42, side, side * 0.62),
    madeira = box([-17.35, -16.2, 32.55, 33.2], 8, height * 0.42 + side * 0.62 + 10, side * 0.8, side * 0.5);
  return { islands: [azores, madeira], at: (longitude, latitude) => (longitude > -10 ? mainland : latitude > 35 ? azores : madeira) };
}

export function drawMap(canvas: HTMLCanvasElement, { outline, places }: Places, home: Town, day: Schedule): void {
  const { width, height } = canvas.getBoundingClientRect(),
    dense = Math.min(devicePixelRatio || 1, 2),
    g = canvas.getContext("2d");
  if (g === null) return;
  canvas.width = width * dense;
  canvas.height = height * dense;
  g.scale(dense, dense);
  const { islands, at } = boxes(width, height),
    dot = ([x, y]: [number, number], radius: number): void => {
      g.beginPath();
      g.arc(x, y, radius, 0, 7);
      g.fill();
    };
  g.fillStyle = "#bcdde6";
  for (const each of islands) {
    g.beginPath();
    g.roundRect(each.x - 4, each.y - 4, each.width + 8, each.height + 8, 10);
    g.fill();
  }
  g.fillStyle = g.strokeStyle = "#fff7e2";
  g.lineWidth = 1;
  for (const ring of outline) {
    const [first] = ring;
    if (first === undefined) continue;
    const { to } = at(...first);
    g.beginPath();
    for (const point of ring) g.lineTo(...to(...point));
    g.closePath();
    g.fill();
    g.stroke();
  }
  g.globalAlpha = 0.62;
  for (const p of places) {
    if (p.part) continue;
    g.fillStyle = HUES[GROUPS[p.k]];
    dot(at(p.o, p.a).to(p.o, p.a), 2);
  }
  g.globalAlpha = 1;

  const start = at(home.o, home.a).to(home.o, home.a),
    stops = day.stops.map(({ p }) => ({ point: at(p.o, p.a).to(p.o, p.a), hue: HUES[GROUPS[p.k]] }));
  g.strokeStyle = INK;
  g.lineWidth = 3;
  g.lineJoin = "round";
  g.beginPath();
  for (const point of [start, ...stops.map((stop) => stop.point), start]) g.lineTo(...point);
  g.stroke();
  g.strokeStyle = "#fff";
  g.lineWidth = 2.5;
  for (const { point, hue } of [{ point: start, hue: INK }, ...stops]) {
    g.fillStyle = hue;
    dot(point, point === start ? 8 : 6);
    g.stroke();
  }
  const [x, y] = start,
    left = x > width * 0.6,
    beside = x + (left ? -13 : 13);
  g.font = "600 15px 'Onest Variable',sans-serif";
  g.lineWidth = 5;
  g.fillStyle = INK;
  g.textAlign = left ? "right" : "left";
  g.strokeText(home.n, beside, y + 5);
  g.fillText(home.n, beside, y + 5);
}

/** The town nearest to where the map was pressed, if there is one close by. */
export function townAt(canvas: HTMLCanvasElement, towns: readonly Town[], clientX: number, clientY: number): Town | null {
  const { left, top, width, height } = canvas.getBoundingClientRect(),
    { at } = boxes(width, height);
  let found: Town | null = null,
    least = 40;
  for (const town of towns) {
    const [x, y] = at(town.o, town.a).to(town.o, town.a),
      off = Math.hypot(x - clientX + left, y - clientY + top);
    if (off < least) {
      least = off;
      found = town;
    }
  }
  return found;
}
