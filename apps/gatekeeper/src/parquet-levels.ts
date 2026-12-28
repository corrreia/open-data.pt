import { GatekeeperError } from "#/index";

function invalid(message: string): GatekeeperError {
  return new GatekeeperError(`Parquet: ${message}`, "invalid-response");
}

/**
 * Parquet's RLE / bit-packed hybrid (Encodings.md): fills `output` with
 * values `width` bits wide from `bytes` between `start` and `end`.
 */
export function hybrid(bytes: Uint8Array, start: number, end: number, width: number, output: Uint8Array | Uint32Array): void {
  let position = start;
  let written = 0;
  const varint = (): number => {
    let value = 0;
    let scale = 1;
    for (let index = 0; index < 5; index += 1) {
      if (position >= end) throw invalid("an RLE run header is truncated");
      const byte = bytes[position]!;
      position += 1;
      value += (byte & 0x7f) * scale;
      if ((byte & 0x80) === 0) return value;
      scale *= 128;
    }
    throw invalid("an RLE run header is too long");
  };
  while (written < output.length) {
    const header = varint();
    if (header % 2 === 0) {
      const count = header / 2;
      const size = Math.ceil(width / 8);
      if (position + size > end) throw invalid("an RLE run is truncated");
      let value = 0;
      for (let index = 0; index < size; index += 1) value += bytes[position + index]! * 2 ** (8 * index);
      position += size;
      if (count === 0 || written + count > output.length) throw invalid("an RLE run overruns its values");
      output.fill(value, written, written + count);
      written += count;
      continue;
    }
    const groups = (header - 1) / 2;
    const size = groups * width;
    if (groups === 0 || position + size > end) throw invalid("a bit-packed run is truncated");
    const count = Math.min(groups * 8, output.length - written);
    let at = position;
    if (width <= 24) {
      // Up to 24 bits a value, the bits waiting never exceed 31: 32-bit integer arithmetic, read unsigned.
      const mask = (1 << width) - 1;
      let buffer = 0;
      let bits = 0;
      for (let index = 0; index < count; index += 1) {
        while (bits < width) {
          buffer |= bytes[at]! << bits;
          at += 1;
          bits += 8;
        }
        output[written + index] = buffer & mask;
        buffer >>>= width;
        bits -= width;
      }
    } else {
      const mask = 2 ** width;
      let buffer = 0;
      let bits = 0;
      for (let index = 0; index < count; index += 1) {
        while (bits < width) {
          buffer += bytes[at]! * 2 ** bits;
          at += 1;
          bits += 8;
        }
        output[written + index] = buffer % mask;
        buffer = Math.floor(buffer / mask);
        bits -= width;
      }
    }
    position += size;
    written += count;
  }
}
