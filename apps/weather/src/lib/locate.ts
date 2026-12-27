import { nearest, type Place, PLACES } from "../places.ts";

/** Farther than this from every municipality, the reader is not in Portugal. */
const ABROAD_KM = 60;

/** Asks the device where it is and answers with the nearest municipality. The position never leaves the browser. */
export async function locate(): Promise<Place> {
  if (!("geolocation" in navigator)) throw new Error("Este navegador não sabe onde está. Procure o concelho pelo nome.");
  const position = await new Promise<GeolocationPosition>((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject, { maximumAge: 600_000, timeout: 15_000 });
  }).catch((error: GeolocationPositionError) => {
    throw new Error(
      error.code === error.PERMISSION_DENIED
        ? "O navegador não deu a localização a este site. Pode permiti-la nas definições do navegador, ou procurar o concelho pelo nome."
        : "Não foi possível obter a localização. Procure o concelho pelo nome.",
    );
  });
  const found = nearest(position.coords, PLACES);
  if (found === undefined || found.km > ABROAD_KM) throw new Error("A localização indicada fica fora de Portugal. Procure um concelho pelo nome.");
  return found.item;
}
