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
  ["OPEN", { name: "Aberta", tone: "text-good" }],
  ["PARTIAL_OPEN", { name: "Aberta em parte", tone: "text-caution" }],
  ["CLOSE", { name: "Fechada", tone: "text-bad" }],
]);

export const coastOf = (sea: SeaForecast): string => sea.location.replace(/, costa$/iu, "");
const nameOf = (point: string | null): string => (COMPASS.has(point ?? "") ? `Vêm de ${COMPASS.get(point ?? "")?.name}` : "");

function Zones() {
  const read = useRead("shellfish", readShellfish);
  return (
    <Loaded read={read} what="as zonas de apanha" height="h-60">
      {(zones) => (
        <ul>
          {zones
            .toSorted((a, b) => (b.latitude ?? 0) - (a.latitude ?? 0))
            .map((zone) => {
              const status = STATUS.get(zone.status);
              const closed = zone.closedSpecies.map((species) => species.specie_c).join(", ");
              return (
                <li key={zone.zoneCode} className="grid gap-0.5 border-t border-white/15 py-3">
                  <span className="flex items-start justify-between gap-4">
                    <span className="font-semibold">{zone.name}</span>
                    <span className={cn("shrink-0 text-sm font-semibold", status?.tone)}>{status?.name ?? zone.status}</span>
                  </span>
                  {closed === "" ? null : <span className="max-w-[80ch] text-sm text-white/75">Interdita: {closed}</span>}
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
          <Nothing>O IPMA ainda não publicou a previsão do mar para hoje. Costuma sair de manhã cedo.</Nothing>
        ) : null
      ) : (
        <div className="grid gap-1">
          <p className="text-sm text-white/80">
            Hoje na costa mais próxima: {coastOf(sea)}, {format.away(coast.km)}.
          </p>
          <ul>
            <Line name="Ondas" value={format.range(sea.waveHeightMin, sea.waveHeightMax, "").trim()} unit="m" note={nameOf(sea.waveDirection)} />
            <Line name="Período" value={format.range(sea.wavePeriodMin, sea.wavePeriodMax, "").trim()} unit="s" note="Entre uma onda e a seguinte" />
            <Line name="Água" value={format.range(sea.seaSurfaceTemperatureMin, sea.seaSurfaceTemperatureMax, "").trim()} unit="°C" note="À superfície" />
          </ul>
        </div>
      )}
      <Loaded read={read} what="o estado do mar" height="h-96">
        {(all) => {
          const dates = datesFrom(
            all.map((each) => each.forecastDate),
            today,
          );
          const date = chosen !== undefined && dates.includes(chosen) ? chosen : dates[0];
          if (date === undefined) return <Nothing>O IPMA ainda não publicou a previsão do mar.</Nothing>;
          const day = all.filter((each) => each.forecastDate === date);
          const mine = nearest(place, day)?.item;
          const home = regionOf(place.longitude);
          // The reader's own part of the country first, and in it from north to south.
          const order = day.toSorted((a, b) => Number(regionOf(b.longitude) === home) - Number(regionOf(a.longitude) === home) || b.latitude - a.latitude);
          return (
            <section className="grid gap-4">
              <h3 className="text-xl font-bold">Toda a costa</h3>
              <Segmented label="Dia" segments={dates.map((each) => ({ value: each, label: format.dayWord(each, today) }))} value={date} onChange={setChosen} />
              <ul className="grid">
                {order.map((each) => (
                  <li key={each.locationId} className="grid grid-cols-[1.5rem_minmax(0,1fr)_auto] items-center gap-3 border-t border-white/15 py-3">
                    <From point={each.waveDirection} className="size-5" />
                    <span className="grid">
                      <span className={cn("font-semibold", each === mine && "underline decoration-2 underline-offset-4")}>{coastOf(each)}</span>
                      <span className="text-sm text-white/75 tabular-nums">
                        {format.range(each.wavePeriodMin, each.wavePeriodMax, "s")}, água a {format.range(each.seaSurfaceTemperatureMin, each.seaSurfaceTemperatureMax, "°C")}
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
            <span className="text-xl font-bold">Apanha de bivalves</span>
            <span className="text-sm text-white/80">As zonas de produção, de norte para sul, e as espécies interditas em cada uma.</span>
          </span>
          <ChevronDownIcon aria-hidden="true" className={cn("size-6 shrink-0 transition-transform motion-reduce:transition-none", zones && "rotate-180")} />
        </button>
        {zones ? <Zones /> : null}
      </section>
    </div>
  );
}
