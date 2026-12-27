import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import type { Color } from "three";
import type { Place } from "../places.ts";
import type { Point } from "../terrain/geometry.ts";

/** What a layer has to say of a spot, large enough to be the first thing read. */
export interface Shown {
  /** The value itself, as short as it goes. */
  big: string;
  unit?: string;
  /** A drawing that says part of it: an arrow the way the waves go. */
  icon?: ReactNode;
  /** The colour of the class it falls in, where there are classes. */
  colour?: number;
  /** The place it is of, or what is being counted. */
  name: string;
  /** A line about it, that can be said at a glance. */
  line?: ReactNode;
}

/** Something pinned to a place on the map. */
export interface Pinned {
  id: string;
  longitude: number;
  latitude: number;
  /** The place, or what happened. */
  name: string;
  /** Its value, in words. */
  value: string;
  /** What is drawn at the place. */
  node: ReactNode;
  /** Whether it stands on the place by its foot, and does not lie over it by its middle. */
  stands?: boolean;
  /** From how many kilometres off it is worth showing; from any, when it does not say. */
  within?: number;
}

/** Something a layer pins to the map, and the row it has in the layer's list. One with nothing of its own to draw is labelled as the towns are. */
export interface MapMark extends Shown, Omit<Pinned, "node" | "name"> {
  node?: ReactNode;
  /** The rest there is to say about it, read only once it is asked for. */
  more?: () => ReactNode;
}

/** What a layer puts on the map at one date: its marks, most important first, and the colour of the land. */
export interface Drawn {
  marks: MapMark[];
  /** What it has to say of a place; nothing when it knows nothing near it. */
  at(place: Place): Shown | undefined;
  /** Colours the land by a value at each of its points, or a colour below nought where it leaves it bare; with none, no land is coloured. */
  paint?: (point: Point, into: Color) => void;
  /** What the marks and colours mean. */
  legend: ReactNode;
  /** Said when there are no marks. */
  empty: string;
}

export interface LoadedLayer {
  /** The days it can be drawn for, oldest first; none when it is about now. */
  dates: string[];
  draw(date: string | undefined): Drawn;
}

export interface Layer {
  /** Its name in the address. */
  slug: string;
  name: string;
  Icon: LucideIcon;
  /** Whether it shows things that happened, wherever they did, and not how each place is. */
  events: boolean;
  load(): Promise<LoadedLayer>;
}
