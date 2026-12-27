import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import type { Color } from "three";
import type { Point } from "../terrain/geometry.ts";

/** Something a layer pins to a place on the map, and the row it has in the layer's list. */
export interface MapMark {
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
  /** What else there is to say about it, once it is chosen. */
  more?: () => ReactNode;
}

/** What a layer puts on the map at one date: its marks, most important first, and the colour of the land. */
export interface Drawn {
  marks: MapMark[];
  /** Colours the land by a value at each of its points; with none, the land shows its relief. */
  paint?: (point: Point, into: Color) => void;
  /** What the marks and colours mean. */
  legend: ReactNode;
  /** Said instead of a list when there are no marks. */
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
  load(): Promise<LoadedLayer>;
}
