/** Where everyone stands: in the hemicycle's seats, or gathered round someone by how often they vote alike. */

export interface Spot {
  x: number;
  y: number;
  z: number;
  /** The way they face, as a rotation about the vertical. */
  facing: number;
}

export interface Seat extends Spot {
  angle: number;
  radius: number;
}

/** Five blocks of benches with an aisle between them, eight rows deep: 46 seats a block. */
export const BLOCKS = 5;
export const ROWS = [3, 4, 5, 5, 6, 7, 8, 8] as const;
export const FIRST_ROW = 5.3;
export const ROW_DEPTH = 1.24;
export const ROW_RISE = 0.42;
const SPAN = (172 * Math.PI) / 180;
const AISLE = 0.42;

export const rowRadius = (row: number): number => FIRST_ROW + row * ROW_DEPTH;
export const rowHeight = (row: number): number => 0.25 + row * ROW_RISE;

export interface Arc {
  from: number;
  to: number;
}

/** The arc a block's benches take up in a row, leaving the aisles as wide at the back as at the front. */
export const blockArc = (block: number, radius: number): Arc => {
  const step = SPAN / BLOCKS;
  const from = -SPAN / 2 + block * step;
  const margin = AISLE / radius;
  return { from: from + margin, to: from + step - margin };
};

/** Every seat from the left of the room to its right, so that groups fill it as wedges. */
export const seats = (): Seat[] => {
  const all: Seat[] = [];
  ROWS.forEach((places, row) => {
    const radius = rowRadius(row);
    for (let block = 0; block < BLOCKS; block += 1) {
      const { from, to } = blockArc(block, radius);
      for (let place = 0; place < places; place += 1) {
        const angle = from + ((place + 0.5) / places) * (to - from);
        all.push({
          angle,
          radius,
          x: radius * Math.sin(angle),
          y: rowHeight(row),
          z: -radius * Math.cos(angle),
          facing: -angle,
        });
      }
    }
  });
  return all.toSorted((a, b) => a.angle - b.angle || a.radius - b.radius);
};

export const NEAREST = 1.9;
const FARTHEST = 7.4;
const SHOULDER = 0.72;

/** How far from the middle of the floor someone who agrees this often stands. */
export const reach = (agreement: number): number => NEAREST + (1 - agreement) * FARTHEST;

/**
 * Groups round whoever is in the middle: each has its own slice of the circle and starts at the ring its agreement
 * says, filling outwards. The one in the middle, when it is a group, huddles there.
 */
export const gathering = (sizes: readonly number[], agreement: readonly (number | undefined)[], centre: number | undefined): Spot[][] => {
  const core = centre === undefined ? 0 : huddleRadius(sizes[centre] ?? 0);
  const weights = sizes.map((size, party) => (party === centre || size === 0 ? 0 : Math.sqrt(size) + 1.6));
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  let from = -Math.PI;
  return sizes.map((size, party) => {
    if (party === centre) return huddle(size);
    const slice = ((weights[party] ?? 0) / total) * Math.PI * 2;
    const middle = from + slice / 2;
    from += slice;
    const spots: Spot[] = [];
    let radius = core + reach(agreement[party] ?? 0);
    while (spots.length < size) {
      const fits = Math.max(1, Math.floor((slice * radius * 0.86) / SHOULDER));
      const here = Math.min(fits, size - spots.length);
      for (let place = 0; place < here; place += 1) {
        const angle = middle + ((place - (here - 1) / 2) * SHOULDER) / radius;
        spots.push({ x: radius * Math.sin(angle), y: 0, z: -radius * Math.cos(angle), facing: -angle });
      }
      radius += SHOULDER;
    }
    return spots;
  });
};

const GOLDEN = Math.PI * (3 - Math.sqrt(5));
export const huddleRadius = (size: number): number => (size <= 1 ? 0 : 0.42 * Math.sqrt(size));

const huddle = (size: number): Spot[] =>
  Array.from({ length: size }, (_, index) => {
    const radius = size === 1 ? 0 : 0.42 * Math.sqrt(index + 0.5);
    const angle = index * GOLDEN;
    return { x: radius * Math.sin(angle), y: 0, z: -radius * Math.cos(angle), facing: Math.PI };
  });
