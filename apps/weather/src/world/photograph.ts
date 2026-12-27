import * as THREE from "three";
import { COLUMNS, LAND_LEVEL, MARGIN_KM, NORTH, ROWS, TILE_KM, WEST, WHOLE } from "../terrain/tiles.ts";
import type { Point } from "../terrain/geometry.ts";

/**
 * The photograph the land is covered with: one picture of the whole mainland, and round what is
 * being looked at the sharper squares of it, asked for as the view comes near and let go as it leaves.
 */

/** Kilometres round the view that are worth the sharper picture, and past which they are let go of. */
const [WANTED_KM, KEPT_KM] = [12, 60];
/** How far the eye may be for the sharper picture to be of any use. */
const FROM_KM = 150;
/** How many are asked for at once. */
const AT_ONCE = 3;
/** The side of what is kept of a square's woods and houses, to stand trees and houses by. */
const SIDE = 256;

/** The uniforms that tell a piece of land which square it is on. */
export interface Square {
  uTile: { value: THREE.Texture };
  uTileMasks: { value: THREE.Texture };
  /** The west and north edges of its picture, and how much ground a unit of it covers. */
  uTileAt: { value: THREE.Vector4 };
  /** From nought to one as it fades in over the picture of the whole. */
  uTileIn: { value: number };
}

interface Tile {
  column: number;
  row: number;
  square: Square;
  state: "none" | "asked" | "here" | "missing";
  woods: Uint8Array | undefined;
  cover: Uint8Array | undefined;
}

async function pictureOf(name: string): Promise<ImageBitmap> {
  const answer = await fetch(`/ground/${name}.webp`);
  if (!answer.ok || answer.headers.get("content-type")?.startsWith("image/") !== true) throw new Error(`o chão ${name} não veio`);
  return createImageBitmap(await answer.blob(), { premultiplyAlpha: "none", colorSpaceConversion: "none" });
}

function textureOf(picture: ImageBitmap, format: THREE.PixelFormat = THREE.RGBAFormat): THREE.Texture {
  const texture = new THREE.Texture(picture);
  texture.format = format;
  texture.flipY = false;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

/** One square of the masks as numbers: trees and houses are stood by them. */
function partOf(picture: ImageBitmap, left: number, top: number, side: number): Uint8Array {
  const canvas = new OffscreenCanvas(SIDE, SIDE);
  const context = canvas.getContext("2d", { willReadFrequently: true });
  const out = new Uint8Array(SIDE * SIDE);
  if (context === null) return out;
  context.drawImage(picture, left, top, side, side, 0, 0, SIDE, SIDE);
  const { data } = context.getImageData(0, 0, SIDE, SIDE);
  for (let index = 0; index < out.length; index++) out[index] = data[index * 4] ?? 0;
  return out;
}

export class Photograph {
  /** The picture of the whole, for everywhere the sharper ones are not. */
  whole = new THREE.Texture();
  wholeMasks = new THREE.Texture();
  readonly #tiles = new Map<string, Tile>();
  readonly #still: boolean;
  /** Called when a square has come, and trees and houses can stand on it. */
  onArrive: (() => void) | undefined;

  constructor(still: boolean) {
    this.#still = still;
  }

  async open(): Promise<void> {
    const [photo, masks] = await Promise.all([pictureOf("whole"), pictureOf("whole-masks")]);
    this.whole = textureOf(photo);
    this.wholeMasks = textureOf(masks, THREE.RedFormat);
  }

  /** The uniforms of the square at a column and a row. */
  square(column: number, row: number): Square {
    const known = this.#tiles.get(`${column}-${row}`);
    if (known !== undefined) return known.square;
    const side = TILE_KM + 2 * MARGIN_KM;
    const square: Square = {
      uTile: { value: new THREE.Texture() },
      uTileMasks: { value: new THREE.Texture() },
      uTileAt: { value: new THREE.Vector4(WEST + column * TILE_KM - MARGIN_KM, NORTH - row * TILE_KM + MARGIN_KM, side, side) },
      uTileIn: { value: 0 },
    };
    if (column >= 0 && row >= 0 && column < COLUMNS && row < ROWS) this.#tiles.set(`${column}-${row}`, { column, row, square, state: "none", woods: undefined, cover: undefined });
    return square;
  }

  /** Asks for what the view needs and lets go of what it has left. Returns whether any square is still fading in. */
  follow(at: Point, distance: number, elapsed: number): boolean {
    let fading = false;
    let asked = 0;
    const near: [away: number, tile: Tile][] = [];
    for (const tile of this.#tiles.values()) {
      if (tile.state === "asked") asked++;
      const away = Math.max(Math.abs(WEST + (tile.column + 0.5) * TILE_KM - at[0]) - TILE_KM / 2, Math.abs(NORTH - (tile.row + 0.5) * TILE_KM - at[1]) - TILE_KM / 2, 0);
      if (tile.state === "here") {
        if (away > KEPT_KM) this.#drop(tile);
        else if (tile.square.uTileIn.value < 1) {
          tile.square.uTileIn.value = this.#still ? 1 : Math.min(1, tile.square.uTileIn.value + elapsed / 0.5);
          fading = true;
        }
      } else if (tile.state === "none" && distance < FROM_KM && away < WANTED_KM + distance * 0.22) near.push([away, tile]);
    }
    for (const [, tile] of near.toSorted((a, b) => a[0] - b[0]).slice(0, Math.max(0, AT_ONCE - asked))) void this.#ask(tile);
    return fading;
  }

  async #ask(tile: Tile): Promise<void> {
    tile.state = "asked";
    try {
      const name = `${tile.column}-${tile.row}`;
      const [photo, masks] = await Promise.all([pictureOf(name), pictureOf(`${name}-masks`)]);
      const side = masks.height;
      tile.cover = partOf(masks, 0, 0, side);
      tile.woods = partOf(masks, side * 2, 0, side / 2);
      tile.square.uTile.value = textureOf(photo);
      tile.square.uTileMasks.value = textureOf(masks, THREE.RedFormat);
      tile.state = "here";
      this.onArrive?.();
    } catch {
      // The picture of the whole stays where the sharper one did not come.
      tile.state = "missing";
    }
  }

  #drop(tile: Tile): void {
    for (const texture of [tile.square.uTile, tile.square.uTileMasks]) {
      texture.value.dispose();
      texture.value = new THREE.Texture();
    }
    tile.square.uTileIn.value = 0;
    tile.state = "none";
    tile.woods = undefined;
    tile.cover = undefined;
  }

  #read(which: "woods" | "cover", x: number, y: number): number | undefined {
    const values = this.#tiles.get(`${Math.floor((x - WEST) / TILE_KM)}-${Math.floor((NORTH - y) / TILE_KM)}`)?.[which];
    if (values === undefined) return undefined;
    const [left, down] = [(((x - WEST) % TILE_KM) + MARGIN_KM) / (TILE_KM + 2 * MARGIN_KM), (((NORTH - y) % TILE_KM) + MARGIN_KM) / (TILE_KM + 2 * MARGIN_KM)];
    return (values[Math.floor(down * SIDE) * SIDE + Math.floor(left * SIDE)] ?? 0) / 255;
  }

  /** How much of a spot is wooded, where it is known. */
  wooded = (x: number, y: number): number => this.#read("woods", x, y) ?? 0;

  /** How much of a spot is built on, where it is known. */
  built = (x: number, y: number): number => Math.max(0, ((this.#read("cover", x, y) ?? 0) - LAND_LEVEL) / (1 - LAND_LEVEL));
}

/** What the shaders have to be told of how the pictures are laid out. */
export const WHOLE_AT = new THREE.Vector4(WHOLE.west, WHOLE.north, WHOLE.width, WHOLE.height);
