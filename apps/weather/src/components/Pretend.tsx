import { say } from "../language.ts";
import { CloudFogIcon, CloudLightningIcon, CloudRainIcon, CloudyIcon, type LucideIcon, SnowflakeIcon, SunIcon, ThermometerSunIcon } from "lucide-react";
import { cn } from "../lib/cn.ts";
import type { Weather } from "../world/world.ts";
import { skyOf } from "../world/weather.ts";

/** Weather to play with. Whatever is chosen here is made up, and the page says so for as long as it lasts. */

export interface Pretence {
  slug: string;
  name: string;
  Icon: LucideIcon;
  weather: Partial<Weather>;
  /** Whether it is only worth seeing by day. */
  sunny: boolean;
}

const PRETENCES: readonly Pretence[] = [
  { slug: "sol", name: say("Sol", "Sun"), Icon: SunIcon, weather: { ...skyOf("clear"), temperature: 24, wind: 8 }, sunny: true },
  { slug: "nuvens", name: say("Nuvens", "Clouds"), Icon: CloudyIcon, weather: { ...skyOf("partly"), cover: 0.55, temperature: 18, wind: 18 }, sunny: true },
  { slug: "chuva", name: say("Chuva", "Rain"), Icon: CloudRainIcon, weather: { ...skyOf("rain"), temperature: 13, wind: 28 }, sunny: false },
  { slug: "trovoada", name: say("Trovoada", "Storm"), Icon: CloudLightningIcon, weather: { ...skyOf("storm"), temperature: 15, wind: 42 }, sunny: false },
  { slug: "neve", name: say("Neve", "Snow"), Icon: SnowflakeIcon, weather: { ...skyOf("snow"), temperature: -3, wind: 10 }, sunny: false },
  { slug: "nevoeiro", name: say("Nevoeiro", "Fog"), Icon: CloudFogIcon, weather: { ...skyOf("fog"), temperature: 8, wind: 3 }, sunny: true },
  { slug: "calor", name: say("Calor", "Heat"), Icon: ThermometerSunIcon, weather: { ...skyOf("clear"), cover: 0.03, temperature: 41, wind: 6 }, sunny: true },
];

export function Pretend(props: { chosen: Pretence | undefined; onChoose: (chosen: Pretence | undefined) => void }) {
  return (
    <ul aria-label={say("Brincar com o tempo", "Play with the weather")} className="grid grid-cols-4 gap-1">
      {PRETENCES.map((each) => (
        <li key={each.slug}>
          <button
            type="button"
            aria-pressed={each === props.chosen}
            onClick={() => props.onChoose(each === props.chosen ? undefined : each)}
            className={cn(
              "grid h-16 w-full min-w-14 cursor-pointer place-items-center content-center gap-1 rounded-2xl px-2 text-xs font-semibold -outline-offset-2 transition-colors",
              each === props.chosen ? "bg-white text-slate-900" : "hover:bg-white/15",
            )}
          >
            <each.Icon aria-hidden="true" className="size-6" />
            {each.name}
          </button>
        </li>
      ))}
    </ul>
  );
}
