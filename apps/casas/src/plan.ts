// Turns a number of square metres into a house: its rooms, its walls and the furniture that really fits, in metres.
// x runs left to right and z from the back wall to the front one; the house is centred on zero.

/** Smallest gross area the building rules (RGEU, article 67) allow for each kind of home. */
export const KINDS = [0, 35, 52, 72, 91, 105, 122];
export const kindOf = (area: number): number => KINDS.findLastIndex((smallest) => area >= smallest);
/** Above this the rooms stop being believable, so the drawing stops growing. */
export const DRAWN = 340;

type Kind = keyof typeof WISHES;
export type Piece = keyof typeof SIZES;
type Wall = "n" | "s" | "e" | "w" | "c";
type Box = [x0: number, x1: number, z0: number, z1: number];

export interface Item {
  key: string;
  piece: Piece;
  x: number;
  z: number;
  turn: number;
}
export interface Room {
  kind: Kind;
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  /** The middle of each opening. */
  doors: [number, number][];
  items: Item[];
}
/** Walls between rooms are `in`; outside, the back two are tall and the front two low once the house is open. */
export type Side = "in" | "tall" | "low";
export interface PlanWall {
  key: string;
  x: number;
  z: number;
  w: number;
  d: number;
  side: Side;
}
export interface Plan {
  width: number;
  depth: number;
  /** Where along the front the door is. */
  entry: number;
  rooms: Room[];
  walls: PlanWall[];
}

/** Rows of rooms from back to front: [share of the depth, [[room, share of the width], …]]. */
function rows(area: number): [number, [Kind, number][]][] {
  if (area < 13) return [[1, [["studio", 1]]]];
  if (area < 35)
    return [
      [
        0.4,
        [
          ["wc", 0.36],
          ["kitchen", 0.64],
        ],
      ],
      [0.6, [["studio", 1]]],
    ];
  if (area < 52)
    return [
      [
        0.4,
        [
          ["wc", 0.32],
          ["kitchen", 0.68],
        ],
      ],
      [0.6, [["studio", 1]]],
    ];
  if (area < 72)
    return [
      [
        0.5,
        [
          ["bed1", 0.66],
          ["wc", 0.34],
        ],
      ],
      [
        0.5,
        [
          ["living", 0.62],
          ["kitchen", 0.38],
        ],
      ],
    ];
  if (area < 91)
    return [
      [
        0.48,
        [
          ["bed1", 0.4],
          ["bed2", 0.34],
          ["wc", 0.26],
        ],
      ],
      [
        0.52,
        [
          ["living", 0.62],
          ["kitchen", 0.38],
        ],
      ],
    ];
  if (area < 105)
    return [
      [
        0.47,
        [
          ["bed1", 0.36],
          ["bed2", 0.32],
          ["bed3", 0.32],
        ],
      ],
      [
        0.53,
        [
          ["living", 0.48],
          ["kitchen", 0.32],
          ["wc", 0.2],
        ],
      ],
    ];
  if (area < 122)
    return [
      [
        0.47,
        [
          ["bed1", 0.31],
          ["bed2", 0.26],
          ["bed3", 0.25],
          ["wc", 0.18],
        ],
      ],
      [
        0.53,
        [
          ["bed4", 0.24],
          ["living", 0.46],
          ["kitchen", 0.3],
        ],
      ],
    ];
  if (area < 190)
    return [
      [
        0.33,
        [
          ["bed1", 0.34],
          ["wc2", 0.16],
          ["bed2", 0.25],
          ["bed3", 0.25],
        ],
      ],
      [
        0.29,
        [
          ["bed4", 0.32],
          ["bed5", 0.32],
          ["wc", 0.36],
        ],
      ],
      [
        0.38,
        [
          ["living", 0.6],
          ["kitchen", 0.4],
        ],
      ],
    ];
  if (area < 260)
    return [
      [
        0.32,
        [
          ["bed1", 0.32],
          ["wc2", 0.16],
          ["bed2", 0.26],
          ["bed3", 0.26],
        ],
      ],
      [
        0.3,
        [
          ["bed4", 0.26],
          ["bed5", 0.26],
          ["wc", 0.18],
          ["library", 0.3],
        ],
      ],
      [
        0.38,
        [
          ["gym", 0.24],
          ["living", 0.46],
          ["kitchen", 0.3],
        ],
      ],
    ];
  return [
    [
      0.32,
      [
        ["bed1", 0.3],
        ["wc2", 0.15],
        ["bed2", 0.27],
        ["bed3", 0.28],
      ],
    ],
    [
      0.3,
      [
        ["bed4", 0.25],
        ["bed5", 0.25],
        ["wc", 0.16],
        ["library", 0.34],
      ],
    ],
    [
      0.38,
      [
        ["gym", 0.2],
        ["living", 0.36],
        ["kitchen", 0.22],
        ["games", 0.22],
      ],
    ],
  ];
}

/** What each room would like, most needed first: [piece, wall it leans on (n, s, e, w) or c for the middle, where along it]. */
const WISHES = {
  studio: [
    ["bed", "w", 0],
    ["bedSingle", "w", 0],
    ["tableSmall", "e", 1],
    ["wardrobe", "n", 1],
    ["sofa", "e", 0],
    ["desk", "s", 0.6],
    ["tv", "s", 0.5],
    ["plant", "n", 0.55],
  ],
  living: [
    ["sofa", "n", 0.12],
    ["rug", "c", 0.22],
    ["tv", "s", 0.12],
    ["table", "c", 0.8],
    ["tableSmall", "c", 0.85],
    ["shelf", "n", 0.75],
    ["armchair", "w", 0.9],
    ["plant", "n", 1],
    ["shelf", "n", 0.55],
    ["plant", "s", 1],
  ],
  kitchen: [
    ["counter", "n", 0],
    ["counterShort", "n", 0],
    ["fridge", "n", 1],
    ["tableSmall", "c", 0.6],
    ["island", "c", 0.5],
    ["plant", "s", 1],
  ],
  wc: [
    ["toilet", "n", 1],
    ["toilet", "e", 1],
    ["toilet", "w", 1],
    ["shower", "n", 0],
    ["shower", "s", 0],
    ["sink", "e", 1],
    ["sink", "w", 1],
    ["washer", "s", 0],
  ],
  wc2: [
    ["toilet", "e", 1],
    ["toilet", "w", 1],
    ["bath", "n", 0.5],
    ["sink", "w", 1],
    ["sink", "e", 1],
  ],
  bed1: [
    ["bed", "n", 0.5],
    ["bedside", "n", 0.12],
    ["wardrobe", "e", 1],
    ["desk", "w", 1],
    ["plant", "s", 0],
  ],
  bed2: [
    ["bedSingle", "w", 0],
    ["desk", "e", 0],
    ["wardrobe", "e", 1],
    ["ball", "c", 0.5],
  ],
  bed3: [
    ["bed", "n", 0.4],
    ["bedSingle", "n", 0],
    ["wardrobe", "e", 1],
    ["bedside", "n", 1],
  ],
  bed4: [
    ["bedSingle", "n", 0],
    ["desk", "n", 1],
    ["wardrobe", "s", 1],
  ],
  bed5: [
    ["bed", "n", 0.5],
    ["wardrobe", "e", 1],
    ["bedside", "n", 0],
  ],
  library: [
    ["shelf", "n", 0],
    ["shelf", "n", 0.5],
    ["shelf", "n", 1],
    ["armchair", "c", 0.25],
    ["desk", "e", 1],
    ["plant", "w", 1],
  ],
  gym: [
    ["treadmill", "n", 0.2],
    ["treadmill", "n", 0.8],
    ["ball", "c", 0.3],
    ["plant", "s", 1],
  ],
  games: [
    ["pool", "c", 0.5],
    ["shelf", "n", 0.5],
    ["armchair", "e", 1],
  ],
} satisfies Record<string, [Piece, Wall, number][]>;

/** Width, depth of each piece, as sold. */
const SIZES = {
  bed: [1.5, 2.05],
  bedSingle: [0.95, 2.0],
  bedside: [0.45, 0.4],
  wardrobe: [1.5, 0.6],
  desk: [1.2, 1.0],
  sofa: [1.9, 0.9],
  armchair: [0.85, 0.85],
  tv: [1.4, 0.4],
  rug: [2.0, 1.3],
  table: [1.5, 1.8],
  tableSmall: [0.75, 1.5],
  shelf: [1.0, 0.35],
  plant: [0.45, 0.45],
  counter: [2.4, 0.62],
  counterShort: [1.6, 0.62],
  fridge: [0.62, 0.65],
  island: [1.6, 0.8],
  shower: [0.85, 0.85],
  bath: [1.7, 0.75],
  toilet: [0.42, 0.68],
  sink: [0.6, 0.45],
  washer: [0.6, 0.6],
  ball: [0.35, 0.35],
  treadmill: [0.75, 1.6],
  pool: [1.5, 2.7],
} satisfies Record<string, [number, number]>;
const FACING = { n: 0, w: Math.PI / 2, s: Math.PI, e: -Math.PI / 2, c: 0 } satisfies Record<Wall, number>;
const ONCE = new Set<Piece>(["toilet", "shower", "sink"]);
const WALL = 0.14;
const DOOR = 0.85;
/** What a smaller piece stands in for. */
const INSTEAD = new Map<Piece, Piece>([
  ["bedSingle", "bed"],
  ["counterShort", "counter"],
  ["tableSmall", "table"],
]);

function furnish(room: Room): void {
  const placed: Box[] = [];
  const kept = new Set<Piece>();
  const wishes: [Piece, Wall, number][] = WISHES[room.kind];
  const [x0, x1, z0, z1] = [room.x0 + WALL / 2, room.x1 - WALL / 2, room.z0 + WALL / 2, room.z1 - WALL / 2];
  wishes.forEach(([piece, wall, along], index) => {
    const larger = INSTEAD.get(piece);
    if (larger && kept.has(larger)) return;
    if (kept.has(piece) && ONCE.has(piece)) return;
    const [across, deep] = SIZES[piece];
    const [w, d] = wall === "e" || wall === "w" ? [deep, across] : [across, deep];
    if (w > x1 - x0 || d > z1 - z0) return;
    const [freeX, freeZ] = [x1 - x0 - w, z1 - z0 - d];
    const spots = [along, along + 0.15, along - 0.15, along + 0.3, along - 0.3, 0, 1].filter((spot) => spot >= 0 && spot <= 1);
    for (const spot of spots) {
      const x = x0 + w / 2 + (wall === "w" ? 0 : wall === "e" ? freeX : freeX * spot);
      const z = z0 + d / 2 + (wall === "n" ? 0 : wall === "s" ? freeZ : wall === "c" ? freeZ * 0.55 : freeZ * spot);
      const box: Box = [x - w / 2, x + w / 2, z - d / 2, z + d / 2];
      const gap = 0.04;
      const clear = placed.every(([a, b, c, e]) => box[1] + gap <= a || box[0] - gap >= b || box[3] + gap <= c || box[2] - gap >= e);
      const onDoor = room.doors.some(([dx, dz]) => dx > box[0] - 0.3 && dx < box[1] + 0.3 && dz > box[2] - 0.35 && dz < box[3] + 0.35);
      if (!clear || onDoor) continue;
      placed.push(box);
      kept.add(piece);
      room.items.push({ key: `${room.kind}-${index}`, piece, x, z, turn: FACING[wall] });
      return;
    }
  });
}

export function planOf(squareMetres: number): Plan {
  const area = Math.min(DRAWN, Math.max(2, squareMetres));
  const width = Math.sqrt(area * 1.32);
  const depth = area / width;
  const rooms: Room[] = [];
  const walls: PlanWall[] = [];
  const wall = (key: string, x: number, z: number, w: number, d: number, side: Side): void => {
    if (w > 0.01 && d > 0.01) walls.push({ key, x, z, w, d, side });
  };
  const layout = rows(area);
  let z = -depth / 2;
  layout.forEach(([share, across], row) => {
    const z1 = z + depth * share;
    let x = -width / 2;
    across.forEach(([kind, part], column) => {
      const x1 = x + width * part;
      const room: Room = { kind, x0: x, x1, z0: z, z1, doors: [], items: [] };
      if (column > 0) {
        const from = z1 - 0.15 - DOOR;
        wall(`v${row}${column}`, x, (z + from) / 2, WALL, from - z, "in");
        rooms.at(-1)?.doors.push([x, z1 - 0.15 - DOOR / 2]);
        room.doors.push([x, z1 - 0.15 - DOOR / 2]);
      }
      if (row > 0) {
        const at = x + Math.min((x1 - x) * 0.8, x1 - x - DOOR / 2 - 0.1);
        wall(`h${row}${column}a`, (x + at - DOOR / 2) / 2, z, at - DOOR / 2 - x, WALL, "in");
        wall(`h${row}${column}b`, (at + DOOR / 2 + x1) / 2, z, x1 - at - DOOR / 2, WALL, "in");
        room.doors.push([at, z]);
        rooms.find((other) => other.z1 === z && at > other.x0 && at < other.x1)?.doors.push([at, z]);
      }
      rooms.push(room);
      x = x1;
    });
    z = z1;
  });
  const [w, d, t] = [width, depth, WALL];
  wall("north", 0, -d / 2, w + t, t, "tall");
  wall("west", -w / 2, 0, t, d + t, "tall");
  wall("east", w / 2, 0, t, d + t, "low");
  const entry = Math.min(w * 0.3, w / 2 - 0.7);
  wall("southA", (-w / 2 + entry - 0.5) / 2, d / 2, entry - 0.5 + w / 2, t, "low");
  wall("southB", (entry + 0.5 + w / 2) / 2, d / 2, w / 2 - entry - 0.5, t, "low");
  for (const room of rooms) {
    if (room.z1 > d / 2 - 0.01 && entry > room.x0 && entry < room.x1) room.doors.push([entry, d / 2]);
    furnish(room);
  }
  return { width, depth, entry, rooms, walls };
}
