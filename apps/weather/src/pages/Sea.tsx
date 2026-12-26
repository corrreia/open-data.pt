import { ChevronDownIcon } from "lucide-react";
import { Collapsible } from "radix-ui";
import { useState } from "react";
import { readSea, readShellfish, type SeaForecast } from "../api.ts";
import { From, Loaded, Nothing, Page } from "../components/ui.tsx";
import { Badge } from "../components/ui/badge.tsx";
import { Card, CardDescription, CardTitle } from "../components/ui/card.tsx";
import { Segmented } from "../components/ui/segmented.tsx";
import { datesFrom } from "../dates.ts";
import { COMPASS, format, lisbonToday } from "../format.ts";
import { cn } from "../lib/cn.ts";
import { useRead } from "../lib/data.ts";
import { nearest, type Place } from "../places.ts";
import { REGIONS, regionOf } from "../regions.ts";

/** The state of the sea along the coast for three days, and where shellfish may be gathered. */

/** IPMA's three states of a zone, in words and in the tone each is written in. */
const STATUS = new Map([
  ["OPEN", { name: "Aberta", tone: "text-good" }],
  ["PARTIAL_OPEN", { name: "Aberta em parte", tone: "text-caution" }],
  ["CLOSE", { name: "Fechada", tone: "text-bad" }],
]);

export const coastOf = (sea: SeaForecast): string => sea.location.replace(/, costa$/iu, "");

function Coast(props: { sea: SeaForecast; mine: boolean }) {
  const { sea } = props;
  const from = COMPASS.get(sea.waveDirection ?? "");
  return (
    <li className={cn("grid gap-3 rounded-2xl border bg-card p-4 shadow-xs", props.mine && "ring-2 ring-primary")}>
      <h3 className="flex items-start justify-between gap-2 font-semibold">
        {coastOf(sea)}
        {props.mine ? <Badge>Mais perto de si</Badge> : null}
      </h3>
      <p className="flex items-center gap-3">
        <From point={sea.waveDirection} className="size-7 text-primary" />
        <span className="grid">
          <span className="text-2xl font-semibold tracking-tight tabular-nums">{format.range(sea.waveHeightMin, sea.waveHeightMax, "m")}</span>
          <span className="text-sm text-muted-foreground">Ondas{from === undefined ? "" : ` de ${from.name}`}</span>
        </span>
      </p>
      <dl className="grid grid-cols-2 gap-2 text-sm">
        <div>
          <dt className="text-muted-foreground">Período</dt>
          <dd className="font-medium tabular-nums">{format.range(sea.wavePeriodMin, sea.wavePeriodMax, "s")}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Água</dt>
          <dd className="font-medium tabular-nums">{format.range(sea.seaSurfaceTemperatureMin, sea.seaSurfaceTemperatureMax, "°C")}</dd>
        </div>
      </dl>
    </li>
  );
}

function Zones() {
  const read = useRead("shellfish", readShellfish);
  return (
    <Loaded read={read} what="as zonas de apanha" height="h-60">
      {(zones) => (
        <ul className="divide-y">
          {zones
            .toSorted((a, b) => (b.latitude ?? 0) - (a.latitude ?? 0))
            .map((zone) => {
              const status = STATUS.get(zone.status);
              const closed = zone.closedSpecies.map((species) => species.specie_c).join(", ");
              return (
                <li key={zone.zoneCode} className="grid gap-0.5 py-3">
                  <span className="flex items-start justify-between gap-4">
                    <span className="font-medium">{zone.name}</span>
                    <span className={cn("shrink-0 text-sm font-medium", status?.tone)}>{status?.name ?? zone.status}</span>
                  </span>
                  {closed === "" ? null : <span className="max-w-[80ch] text-sm text-muted-foreground">Interdita: {closed}</span>}
                </li>
              );
            })}
        </ul>
      )}
    </Loaded>
  );
}

/** Closed until asked for: IPMA's list of zones is by far the largest thing the site reads. */
function Shellfish() {
  const [open, setOpen] = useState(false);
  return (
    <Collapsible.Root open={open} onOpenChange={setOpen} asChild>
      <Card>
        <Collapsible.Trigger className="flex cursor-pointer items-center justify-between gap-4 rounded-lg text-left">
          <span className="grid gap-1">
            <CardTitle>Apanha de bivalves</CardTitle>
            <CardDescription>As zonas de produção, de norte para sul, e as espécies cuja apanha o IPMA tem interdita em cada uma.</CardDescription>
          </span>
          <ChevronDownIcon aria-hidden="true" className={cn("size-5 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none", open && "rotate-180")} />
        </Collapsible.Trigger>
        <Collapsible.Content>
          <Zones />
        </Collapsible.Content>
      </Card>
    </Collapsible.Root>
  );
}

export function Sea(props: { place: Place }) {
  const read = useRead("sea", readSea);
  const [chosen, setChosen] = useState<string>();
  const today = lisbonToday();
  return (
    <Page title="Mar" about="A previsão do IPMA para o mar junto à costa: altura, direção e período das ondas, e temperatura da água.">
      <Loaded read={read} what="o estado do mar" height="h-96">
        {(sea) => {
          const dates = datesFrom(
            sea.map((each) => each.forecastDate),
            today,
          );
          const date = chosen !== undefined && dates.includes(chosen) ? chosen : dates[0];
          if (date === undefined) return <Nothing>O IPMA ainda não publicou a previsão do mar para hoje. Costuma sair de manhã cedo.</Nothing>;
          const day = sea.filter((each) => each.forecastDate === date).toSorted((a, b) => b.latitude - a.latitude);
          // The reader's own coast comes first, and the rest from north to south.
          const mine = nearest(props.place, day)?.item;
          const home = regionOf(props.place.longitude);
          return (
            <>
              <Segmented label="Dia" segments={dates.map((each) => ({ value: each, label: format.dayWord(each, today) }))} value={date} onChange={setChosen} />
              {REGIONS.toSorted((a, b) => Number(b === home) - Number(a === home)).map((region) => {
                const here = day.filter((each) => regionOf(each.longitude) === region).toSorted((a, b) => Number(b === mine) - Number(a === mine));
                return here.length === 0 ? null : (
                  <section key={region} className="grid gap-3">
                    <h2 className="text-lg font-semibold">{region}</h2>
                    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      {here.map((each) => (
                        <Coast key={each.locationId} sea={each} mine={each === mine} />
                      ))}
                    </ul>
                  </section>
                );
              })}
            </>
          );
        }}
      </Loaded>
      <Shellfish />
    </Page>
  );
}
