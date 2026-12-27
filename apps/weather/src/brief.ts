import type { CityForecast } from "./api.ts";
import { format } from "./format.ts";
import { known } from "./regions.ts";

/** How likely rain has to be, in per cent, to be worth a sentence. */
const LIKELY = 50;
/** How many degrees apart two days have to be to feel different. */
const FELT = 3;

/** What a day's forecast comes to, in a sentence or two: whether it rains, and how the next day differs. */
export function brief(today: CityForecast, tomorrow: CityForecast | undefined): string {
  const rain = (day: CityForecast): boolean => (day.precipitationProbability ?? 0) >= LIKELY;
  const sentences: string[] = [];
  if (rain(today)) sentences.push(`Deve chover hoje: ${Math.round(today.precipitationProbability ?? 0)} % de probabilidade.`);
  if (tomorrow === undefined) return sentences.join(" ");
  if (rain(tomorrow) && !rain(today)) sentences.push(`Amanhã deve chover, com ${Math.round(tomorrow.precipitationProbability ?? 0)} % de probabilidade.`);
  if (!rain(tomorrow) && rain(today)) sentences.push("Amanhã a chuva é menos provável.");
  if (known(today.maximumTemperature) && known(tomorrow.maximumTemperature)) {
    const change = Math.round(tomorrow.maximumTemperature) - Math.round(today.maximumTemperature);
    if (Math.abs(change) >= FELT) sentences.push(`A máxima ${change > 0 ? "sobe" : "desce"} amanhã para ${format.degrees(tomorrow.maximumTemperature)}.`);
  }
  if (sentences.length === 0) sentences.push("Amanhã o tempo fica parecido com o de hoje.");
  return sentences.join(" ");
}
