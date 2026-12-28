/** Everything the site shows comes through here: open-data.pt, or a kernel run with `pnpm dev` when `OPEN_DATA_API` names one. */
const API = `${process.env["OPEN_DATA_API"] ?? "https://open-data.pt"}/api/products`;

const pause = (seconds: number): Promise<void> => new Promise((done) => setTimeout(done, seconds * 1000));

/** All the rows of a product. The API answers thirty of these a minute, so a bake may have to wait its turn. */
export async function read<Row>(product: string): Promise<Row[]> {
  for (let tries = 1; ; tries++) {
    const response = await fetch(`${API}/${product}/records/all`);
    if (response.status === 429 && tries < 6) {
      await response.body?.cancel();
      await pause(Number(response.headers.get("retry-after")) || 20);
      continue;
    }
    if (!response.ok) throw new Error(`${product}: ${response.status}`);
    // SAFETY: a record list of open-data.pt; the caller names the product's fields.
    const { data } = (await response.json()) as { data: Row[] };
    if (data.length === 0) throw new Error(`${product} is empty`);
    console.log(`${product}: ${data.length} rows`);
    return data;
  }
}
