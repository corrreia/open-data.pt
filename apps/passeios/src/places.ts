/** What `bake/` writes and the page reads. The names are short because there are three thousand places in the file. */

/**
 * p beach, r river beach, s surf spot, w walk, b bicycle ride, a village, m museum, u world heritage,
 * f religious heritage, t thermal spa.
 */
export type Kind = "p" | "r" | "s" | "w" | "b" | "a" | "m" | "u" | "f" | "t";

/** Which network a village belongs to: x schist, h historic, m mountain, v Douro wine. */
export type VillageNetwork = "x" | "h" | "m" | "v";

/** Something with a place in the table of drives. */
export interface Stop {
  /** Longitude. */
  o: number;
  /** Latitude. */
  a: number;
  /** Which row of the table of drives it takes. Places under 700 m apart share one. */
  h: number;
}

export interface Town extends Stop {
  /** The municipality's name. It stands at its seat and not in its middle, which can be 25 km from anywhere. */
  n: string;
  /** Which island it is on, or `c` for the mainland. */
  i: string;
}

export interface Place extends Stop {
  k: Kind;
  /** Name, as its source writes it. */
  n: string;
  /** Municipality. */
  c: string;
  i: string;
  /** Its own website. */
  u?: string;
  /** Beaches: how many people fit. */
  cap?: number;
  /** Beaches: Blue Flag, accessible, with lifeguards, under a cliff. */
  blue?: boolean;
  acc?: boolean;
  guard?: boolean;
  cliff?: boolean;
  /** Beaches: first and last day of the bathing season. */
  s0?: string;
  s1?: string;
  /** Surf spots that hold championships. */
  champ?: boolean;
  net?: VillageNetwork;
  /** Spas with programmes for those who are not ill. */
  spa?: boolean;
  /** Museums placed at the town and not at their door. */
  approx?: boolean;
  /** Routes: length in kilometres, whether they end where they start, and the whole route's length when this is a part of one. */
  km?: number;
  loop?: boolean;
  part?: number;
  /** Routes: the line, as the first point and then steps, in ten-thousandths of a degree. */
  g?: number[];
}

export interface Places {
  towns: Town[];
  places: Place[];
  /** The outline of the country, for the map. */
  outline: [number, number][][];
}
