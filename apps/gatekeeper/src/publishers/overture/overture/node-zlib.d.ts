/** The one function of workerd's `node:zlib` this library calls: `wrangler types` does not describe Node's modules. */
declare module "node:zlib" {
  export function zstdDecompressSync(bytes: Uint8Array, options?: { maxOutputLength?: number }): Uint8Array;
}
