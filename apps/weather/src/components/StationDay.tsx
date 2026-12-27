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
    <Loaded read={day} what="o último dia" height="h-[190px]">
      {(points) =>
        points.length < 2 ? (
          <Nothing>Esta estação não tem leituras suficientes para um gráfico.</Nothing>
        ) : (
          <Chart
            series={[{ name: measure.name, colour: measure.colour, points }]}
            bars={measure.summed}
            unit={measure.unit}
            name={`${measure.name}, últimas 24 horas`}
            time={(time) => format.hour(time, props.station.longitude)}
          />
        )
      }
    </Loaded>
  );
}
