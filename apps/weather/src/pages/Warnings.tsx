import { CircleCheckIcon, TriangleAlertIcon } from "lucide-react";
import { useState } from "react";
import { readWarnings, type Warning } from "../api.ts";
import { AreaMap } from "../components/AreaMap.tsx";
import { Dot, Loaded, Page } from "../components/ui.tsx";
import { Badge } from "../components/ui/badge.tsx";
import { Button } from "../components/ui/button.tsx";
import { Card, CardTitle } from "../components/ui/card.tsx";
import { format } from "../format.ts";
import { useRead } from "../lib/data.ts";
import type { Place } from "../places.ts";
import { css, WARNING_LEVELS } from "../scales.ts";
import { AREAS, byArea, countOf, inForce, longitudeOf, standing } from "../warnings.ts";

/** The weather warnings in force and coming, by district and island group. */

function AreaCard(props: { code: string; warnings: readonly Warning[]; now: number; mine: boolean }) {
  return (
    <Card className="gap-3">
      <CardTitle>
        {AREAS.get(props.code) ?? props.code}
        {props.mine ? <Badge>O seu distrito ou ilha</Badge> : null}
      </CardTitle>
      <ul className="grid gap-3">
        {props.warnings.map((warning) => {
          const level = WARNING_LEVELS.get(warning.level);
          return (
            <li key={`${warning.type}:${warning.startTime}`} className="grid grid-cols-[auto_minmax(0,1fr)] gap-3">
              <span className="grid size-10 place-items-center rounded-xl" style={level === undefined ? undefined : { background: css(level.colour), color: level.ink }}>
                <TriangleAlertIcon aria-hidden="true" className="size-5" />
              </span>
              <div className="grid gap-1">
                <p className="font-semibold">
                  {warning.type} <span className="font-normal text-muted-foreground">· {level?.name.toLowerCase()}</span>
                </p>
                {warning.text === null ? null : <p className="text-sm">{warning.text}</p>}
                <p className="text-sm text-muted-foreground">
                  {inForce(warning, props.now) ? "Em vigor" : `De ${format.when(warning.startTime, longitudeOf(warning.areaCode))}`} até{" "}
                  {format.when(warning.endTime, longitudeOf(warning.areaCode))}
                </p>
              </div>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

export function Warnings(props: { place: Place }) {
  const read = useRead("warnings", readWarnings);
  const [chosen, setChosen] = useState<string>();
  const now = Date.now();
  return (
    <Page title="Avisos" about="Os avisos meteorológicos do IPMA em vigor e previstos, por distrito e grupo de ilhas.">
      <Loaded read={read} what="os avisos" height="h-96">
        {(all) => {
          const warnings = standing(all, now);
          const areas = byArea(warnings);
          const colours = new Map([...areas].map(([code, list]) => [code, WARNING_LEVELS.get(list[0]?.level ?? "")?.colour ?? 0]));
          const mine = props.place.area;
          const shown = [...areas].filter(([code]) => chosen === undefined || chosen === code).toSorted(([a], [b]) => Number(b === mine) - Number(a === mine));
          return (
            <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
              <Card>
                <AreaMap colours={colours} chosen={chosen} onChoose={(code) => setChosen(chosen === code || !areas.has(code) ? undefined : code)} />
                <ul className="flex flex-wrap justify-center gap-x-4 gap-y-1 text-sm">
                  {[...WARNING_LEVELS.values()].map((level) => (
                    <li key={level.name} className="flex items-center gap-1.5">
                      <Dot colour={level.colour} /> {level.name}
                    </li>
                  ))}
                </ul>
              </Card>
              <div className="grid min-w-0 gap-4">
                <div role="status" className="flex min-h-10 flex-wrap items-center justify-between gap-3">
                  <p className="flex items-center gap-2 font-medium">
                    {warnings.length === 0 ? <CircleCheckIcon aria-hidden="true" className="size-5 text-good" /> : null}
                    {warnings.length === 0 ? "Não há avisos em vigor nem previstos." : `${countOf(warnings.length)} em ${areas.size} ${areas.size === 1 ? "área" : "áreas"}`}
                  </p>
                  {chosen === undefined ? null : (
                    <Button variant="outline" size="sm" onClick={() => setChosen(undefined)}>
                      Mostrar todas as áreas
                    </Button>
                  )}
                </div>
                {warnings.length > 0 && !areas.has(mine) && chosen === undefined ? (
                  <p className="flex items-center gap-2 text-sm text-muted-foreground">
                    <CircleCheckIcon aria-hidden="true" className="size-4 shrink-0 text-good" /> Sem avisos para {props.place.name}
                    {AREAS.get(mine) === props.place.name ? "" : ` (${AREAS.get(mine)})`}.
                  </p>
                ) : null}
                {shown.map(([code, list]) => (
                  <AreaCard key={code} code={code} warnings={list} now={now} mine={code === mine} />
                ))}
              </div>
            </div>
          );
        }}
      </Loaded>
    </Page>
  );
}
