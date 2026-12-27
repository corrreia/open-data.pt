import { say } from "../language.ts";
import { readStationDay, type StationReading } from "../api.ts";
import { format } from "../format.ts";
import { useRead } from "../lib/data.ts";
import type { Measure } from "../measures.ts";
import { Chart } from "./Chart.tsx";
import { Loaded, Nothing } from "./ui.tsx";

/** One station's last day of one measure. */
export function StationDay(props: { station: StationReading; measure: Measure }) {
  const { measure } = props;
  const seriesKey = `${props.station.stationId}:${measure.key}`;
  const day = useRead(seriesKey, () => readStationDay(seriesKey));
  return (
    <Loaded read={day} what={say("o último dia", "the last day")} height="h-[190px]">
      {(points) =>
        points.length < 2 ? (
          <Nothing>{say("Esta estação não tem leituras suficientes para um gráfico.", "This station has too few readings for a chart.")}</Nothing>
        ) : (
          <Chart
            series={[{ name: measure.name, colour: measure.colour, points }]}
            bars={measure.summed}
            unit={measure.unit}
            name={`${measure.name}, ${say("últimas 24 horas", "last 24 hours")}`}
            time={(time) => format.hour(time, props.station.longitude)}
          />
        )
      }
    </Loaded>
  );
}
