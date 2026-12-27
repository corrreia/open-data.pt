import { say } from "../language.ts";
import { ChevronDownIcon } from "lucide-react";
import { useState } from "react";
import { readSea, readShellfish, type SeaForecast } from "../api.ts";
import { From, Loaded, Nothing } from "../components/ui.tsx";
import { Segmented } from "../components/ui/segmented.tsx";
import { datesFrom } from "../dates.ts";
import { COMPASS, format } from "../format.ts";
import type { Here } from "../here.ts";
import { cn } from "../lib/cn.ts";
import { useRead } from "../lib/data.ts";
import { nearest } from "../places.ts";
import { regionOf } from "../regions.ts";
import { Line } from "./Land.tsx";

/** The sea at the shore nearest the place, and the rest of the coast after it. */

/** IPMA's three states of a zone, in words and in the tone each is written in. */
const STATUS = new Map([
  ["OPEN", { name: say("Aberta", "Open"), tone: "text-good" }],
  ["PARTIAL_OPEN", { name: say("Aberta em parte", "Partly open"), tone: "text-caution" }],
  ["CLOSE", { name: say("Fechada", "Closed"), tone: "text-bad" }],
]);

export const coastOf = (sea: SeaForecast): string => sea.location.replace(/, costa$/iu, "");
const nameOf = (point: string | null): string => (COMPASS.has(point ?? "") ? `${say("Vêm de", "From")} ${COMPASS.get(point ?? "")?.name}` : "");

function Zones() {
  const read = useRead("shellfish", readShellfish);
  return (
    <Loaded read={read} what={say("as zonas de apanha", "the gathering areas")} height="h-60">
      {(zones) => (
        <ul>
          {zones
            .toSorted((a, b) => (b.latitude ?? 0) - (a.latitude ?? 0))
            .map((zone) => {
              const status = STATUS.get(zone.status);
              const closed = zone.closedSpecies.map((species) => say(species.specie_c, species.specie_s)).join(", ");
              return (
                <li key={zone.zoneCode} className="grid gap-0.5 border-t border-white/15 py-3">
                  <span className="flex items-start justify-between gap-4">
                    <span className="font-semibold">{zone.name}</span>
                    <span className={cn("shrink-0 text-sm font-semibold", status?.tone)}>{status?.name ?? zone.status}</span>
                  </span>
                  {closed === "" ? null : (
                    <span className="max-w-[80ch] text-sm text-white/75">
                      {say("Interdita", "Forbidden")}: {closed}
                    </span>
                  )}
                </li>
              );
            })}
        </ul>
      )}
    </Loaded>
  );
}

export function Sea(props: { here: Here }) {
  const { coast, place, today } = props.here;
  const read = useRead("sea", readSea);
  const [chosen, setChosen] = useState<string>();
  const [zones, setZones] = useState(false);
  const sea = coast?.item;

  return (
    <div className="grid gap-12">
      {sea === undefined || coast === undefined ? (
        read.state === "ready" ? (
          <Nothing>
            {say(
              "O IPMA ainda não publicou a previsão do mar para hoje. Costuma sair de manhã cedo.",
              "IPMA has not published today's sea forecast yet. It usually comes out early in the morning.",
            )}
          </Nothing>
        ) : null
      ) : (
        <div className="grid gap-1">
          <p className="text-sm text-white/80">
            {say("Hoje na costa mais próxima", "Today on the nearest coast")}: {coastOf(sea)}, {format.away(coast.km)}.
          </p>
          <ul>
            <Line name={say("Ondas", "Waves")} value={format.range(sea.waveHeightMin, sea.waveHeightMax, "").trim()} unit="m" note={nameOf(sea.waveDirection)} />
            <Line
              name={say("Período", "Period")}
              value={format.range(sea.wavePeriodMin, sea.wavePeriodMax, "").trim()}
              unit="s"
              note={say("Entre uma onda e a seguinte", "Between one wave and the next")}
            />
            <Line
              name={say("Água", "Water")}
              value={format.range(sea.seaSurfaceTemperatureMin, sea.seaSurfaceTemperatureMax, "").trim()}
              unit="°C"
              note={say("À superfície", "At the surface")}
            />
          </ul>
        </div>
      )}
      <Loaded read={read} what={say("o estado do mar", "the state of the sea")} height="h-96">
        {(all) => {
          const dates = datesFrom(
            all.map((each) => each.forecastDate),
            today,
          );
          const date = chosen !== undefined && dates.includes(chosen) ? chosen : dates[0];
          if (date === undefined) return <Nothing>{say("O IPMA ainda não publicou a previsão do mar.", "IPMA has not published the sea forecast yet.")}</Nothing>;
          const day = all.filter((each) => each.forecastDate === date);
          const mine = nearest(place, day)?.item;
          const home = regionOf(place.longitude);
          // The reader's own part of the country first, and in it from north to south.
          const order = day.toSorted((a, b) => Number(regionOf(b.longitude) === home) - Number(regionOf(a.longitude) === home) || b.latitude - a.latitude);
          return (
            <section className="grid gap-4">
              <h3 className="text-xl font-bold">{say("Toda a costa", "The whole coast")}</h3>
              <Segmented label={say("Dia", "Day")} segments={dates.map((each) => ({ value: each, label: format.dayWord(each, today) }))} value={date} onChange={setChosen} />
              <ul className="grid">
                {order.map((each) => (
                  <li key={each.locationId} className="grid grid-cols-[1.5rem_minmax(0,1fr)_auto] items-center gap-3 border-t border-white/15 py-3">
                    <From point={each.waveDirection} className="size-5" />
                    <span className="grid">
                      <span className={cn("font-semibold", each === mine && "underline decoration-2 underline-offset-4")}>{coastOf(each)}</span>
                      <span className="text-sm text-white/75 tabular-nums">
                        {format.range(each.wavePeriodMin, each.wavePeriodMax, "s")}, {say("água a", "water at")}{" "}
                        {format.range(each.seaSurfaceTemperatureMin, each.seaSurfaceTemperatureMax, "°C")}
                      </span>
                    </span>
                    <span className="text-xl font-bold tabular-nums">{format.range(each.waveHeightMin, each.waveHeightMax, "m")}</span>
                  </li>
                ))}
              </ul>
            </section>
          );
        }}
      </Loaded>
      {/* Closed until asked for: IPMA's list of zones is by far the largest thing the site reads. */}
      <section>
        <button
          type="button"
          aria-expanded={zones}
          onClick={() => setZones(!zones)}
          className="flex w-full cursor-pointer items-center justify-between gap-4 border-y border-white/15 py-4 text-left"
        >
          <span className="grid gap-1">
            <span className="text-xl font-bold">{say("Apanha de bivalves", "Shellfish gathering")}</span>
            <span className="text-sm text-white/80">
              {say(
                "As zonas de produção, de norte para sul, e as espécies interditas em cada uma.",
                "The production areas, from north to south, and the species forbidden in each.",
              )}
            </span>
          </span>
          <ChevronDownIcon aria-hidden="true" className={cn("size-6 shrink-0 transition-transform motion-reduce:transition-none", zones && "rotate-180")} />
        </button>
        {zones ? <Zones /> : null}
      </section>
    </div>
  );
}
