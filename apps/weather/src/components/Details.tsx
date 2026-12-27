import { say } from "../language.ts";
import { useEffect, useState } from "react";
import { Land } from "../details/Land.tsx";
import { Quakes } from "../details/Quakes.tsx";
import { Sea } from "../details/Sea.tsx";
import type { Here } from "../here.ts";
import { useWide } from "../lib/useWide.ts";
import { Drawer } from "./ui/drawer.tsx";
import { Segmented } from "./ui/segmented.tsx";

/** All the rest there is to know, kept in a drawer until it is asked for. */

export const TABS = [
  { value: "terra", label: say("Terra", "Land") },
  { value: "mar", label: say("Mar", "Sea") },
  { value: "subsolo", label: say("Sismos", "Earthquakes") },
] as const;

export function Details(props: { here: Here; open: boolean; first: string | undefined; onOpenChange: (open: boolean) => void }) {
  const wide = useWide();
  const [chosen, setChosen] = useState(props.first ?? "terra");
  useEffect(() => {
    if (props.first !== undefined) setChosen(props.first);
  }, [props.first]);
  return (
    <Drawer
      open={props.open}
      onOpenChange={props.onOpenChange}
      wide={wide}
      title={props.here.place.name}
      description={say("O que se mede e se prevê, ao pormenor.", "What is measured and forecast, in detail.")}
    >
      <div className="sticky top-0 z-10 -mx-5 bg-deep/80 px-5 pb-3 backdrop-blur-xl">
        <Segmented label={say("Pormenores", "Details")} segments={TABS} value={chosen} onChange={setChosen} className="w-full *:flex-1" />
      </div>
      <div className="pt-3">{chosen === "mar" ? <Sea here={props.here} /> : chosen === "subsolo" ? <Quakes /> : <Land here={props.here} />}</div>
      <footer className="mt-12 grid gap-2 border-t border-white/15 pt-4 text-sm text-white/75 [&_a]:font-semibold [&_a]:text-white [&_a]:underline [&_a]:underline-offset-4">
        <p>
          {say(
            <>
              Dados do IPMA, lidos em <a href="https://open-data.pt/pt/">open-data.pt</a>. O céu desenhado é uma interpretação desses dados. Este site não é do IPMA: para decisões
              que dependam do tempo, consulte <a href="https://www.ipma.pt/">ipma.pt</a>.
            </>,
            <>
              Data from IPMA, Portugal's weather service, read from <a href="https://open-data.pt/">open-data.pt</a>. The sky is drawn as an interpretation of that data. This site
              is not IPMA's: for decisions that depend on the weather, see <a href="https://www.ipma.pt/en/">ipma.pt</a>.
            </>,
          )}
        </p>
        <p>
          <a href="/credits/">{say("Fontes e créditos", "Sources and credits")}</a>
        </p>
      </footer>
    </Drawer>
  );
}
