import type { ReactNode } from "react";
import { Land, Sources } from "../details/Land.tsx";
import { Lightning, Quakes } from "../details/Quakes.tsx";
import { Sea } from "../details/Sea.tsx";
import type { Here } from "../here.ts";
import { say } from "../language.ts";
import { useWide } from "../lib/useWide.ts";
import { Fold } from "./Fold.tsx";
import { Numbers } from "./Numbers.tsx";
import { Drawer } from "./ui/drawer.tsx";

/** All there is to know of the place, in one drawer: its numbers first, and after them what each is made of. */

/** The addresses that open it. */
export const SECTIONS = ["terra", "mar", "subsolo"] as const;

export function Details(props: {
  here: Here;
  /** What the map is coloured by, if it is. */
  layer: string | undefined;
  open: boolean;
  /** The address it was opened by. */
  first: string | undefined;
  onOpenChange: (open: boolean) => void;
  /** Goes to a number's layer, or leaves it. */
  onLeave: () => void;
  /** What is on the map as a list, when a layer is. */
  listed: ReactNode;
}) {
  const wide = useWide();
  const { here } = props;
  return (
    <Drawer
      open={props.open}
      onOpenChange={props.onOpenChange}
      wide={wide}
      title={here.place.name}
      description={say("Escolha um número para pintar o mapa com ele.", "Choose a number to colour the map by it.")}
    >
      <div className="grid gap-8">
        <div className="grid gap-4">
          <Numbers here={here} layer={props.layer} onChoose={props.onLeave} />
          <Sources here={here} />
          {props.listed}
        </div>
        <Land here={here} />
        <Sea here={here} first={props.first === "mar"} />
        <div>
          <Fold
            title={say("Sismos", "Earthquakes")}
            about={say("Os que o IPMA registou nos últimos trinta dias.", "Those IPMA recorded in the last thirty days.")}
            first={props.first === "subsolo"}
          >
            <Quakes />
          </Fold>
          <Fold title={say("Trovoada", "Lightning")} about={say("As descargas elétricas mais recentes.", "The latest strikes.")}>
            <Lightning />
          </Fold>
        </div>
      </div>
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
