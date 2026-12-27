import { say } from "../language.ts";
import { nearest, type Place, PLACES } from "../places.ts";

/** Farther than this from every municipality, the reader is not in Portugal. */
const ABROAD_KM = 60;

/** Asks the device where it is and answers with the nearest municipality. The position never leaves the browser. */
export async function locate(): Promise<Place> {
  if (!("geolocation" in navigator))
    throw new Error(say("Este navegador não sabe onde está. Procure o concelho pelo nome.", "This browser cannot tell where you are. Search for the municipality by name."));
  const position = await new Promise<GeolocationPosition>((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject, { maximumAge: 600_000, timeout: 15_000 });
  }).catch((error: GeolocationPositionError) => {
    throw new Error(
      error.code === error.PERMISSION_DENIED
        ? say(
            "O navegador não deu a localização a este site. Pode permiti-la nas definições do navegador, ou procurar o concelho pelo nome.",
            "The browser did not share your location with this site. You can allow it in the browser's settings, or search for the municipality by name.",
          )
        : say("Não foi possível obter a localização. Procure o concelho pelo nome.", "Your location could not be found. Search for the municipality by name."),
    );
  });
  const found = nearest(position.coords, PLACES);
  if (found === undefined || found.km > ABROAD_KM)
    throw new Error(say("A localização indicada fica fora de Portugal. Procure um concelho pelo nome.", "That location is outside Portugal. Search for a municipality by name."));
  return found.item;
}
