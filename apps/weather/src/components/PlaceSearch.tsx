import { LoaderCircleIcon, LocateFixedIcon, MapPinIcon } from "lucide-react";
import { useMemo, useState } from "react";
import { nearest, type Place, PLACES, plain } from "../places.ts";
import { Command, CommandDialog, CommandGroup, CommandInput, CommandItem } from "./ui/command.tsx";

/** Finding a place: by its name, or by where the device says it is. */

/** Farther than this from every municipality, the reader is not in Portugal. */
const ABROAD_KM = 60;
const SHOWN = 40;

/** Asks the device where it is and answers with the nearest municipality. The position never leaves the browser. */
async function here(): Promise<Place> {
  const position = await new Promise<GeolocationPosition>((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject, { maximumAge: 600_000, timeout: 15_000 });
  }).catch((error: GeolocationPositionError) => {
    throw new Error(
      error.code === error.PERMISSION_DENIED
        ? "O navegador não deu a localização a este site. Pode permiti-la nas definições do navegador, ou procurar o concelho pelo nome."
        : "Não foi possível obter a localização. Procure o concelho pelo nome.",
    );
  });
  const found = nearest(position.coords, PLACES);
  if (found === undefined || found.km > ABROAD_KM) throw new Error("A localização indicada fica fora de Portugal. Procure um concelho pelo nome.");
  return found.item;
}

/** Those whose name, or whose district or island, matches what was typed: names first. */
export function find(typed: string): Place[] {
  const wanted = plain(typed.trim());
  if (wanted === "") return [];
  const rank = (place: Place): number => {
    const name = plain(place.name);
    if (name.startsWith(wanted)) return 0;
    if (name.includes(` ${wanted}`)) return 1;
    return plain(place.district).includes(wanted) ? 2 : 3;
  };
  return PLACES.filter((place) => rank(place) < 3)
    .toSorted((a, b) => rank(a) - rank(b))
    .slice(0, SHOWN);
}

const SUGGESTED = ["lisboa", "porto", "braga", "coimbra", "faro", "evora", "funchal", "ponta-delgada"].flatMap((slug) => PLACES.filter((place) => place.slug === slug));

export function PlaceSearch(props: { open: boolean; onOpenChange: (open: boolean) => void; onChoose: (place: Place) => void }) {
  const [typed, setTyped] = useState("");
  const [locating, setLocating] = useState(false);
  const [problem, setProblem] = useState<string>();
  const found = useMemo(() => find(typed), [typed]);
  const searching = typed.trim() !== "";

  const choose = (place: Place): void => {
    setTyped("");
    setProblem(undefined);
    props.onOpenChange(false);
    props.onChoose(place);
  };
  const locate = (): void => {
    setLocating(true);
    setProblem(undefined);
    here()
      .then(choose, (error: Error) => setProblem(error.message))
      .finally(() => setLocating(false));
  };

  return (
    <CommandDialog open={props.open} onOpenChange={props.onOpenChange} title="Escolher o concelho">
      <Command shouldFilter={false} className="flex min-h-0 flex-1 flex-col">
        <CommandInput value={typed} onValueChange={setTyped} placeholder="Procurar um concelho" onCancel={() => props.onOpenChange(false)} />
        <Command.List className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-[env(safe-area-inset-bottom)]">
          {searching ? null : (
            <CommandGroup>
              <CommandItem value="here" onSelect={locate} disabled={locating} className="font-medium">
                {locating ? <LoaderCircleIcon className="animate-spin" /> : <LocateFixedIcon />}
                {locating ? "A localizar…" : "Usar a minha localização"}
              </CommandItem>
              <p role="status" className="px-3 text-sm text-bad empty:hidden">
                {problem}
              </p>
            </CommandGroup>
          )}
          {searching && found.length === 0 ? <p className="p-6 text-center text-sm text-muted-foreground">Nenhum concelho com esse nome.</p> : null}
          <CommandGroup {...(searching ? {} : { heading: "Sugestões" })}>
            {(searching ? found : SUGGESTED).map((place) => (
              <CommandItem key={place.code} value={place.code} onSelect={() => choose(place)}>
                <MapPinIcon />
                <span className="font-medium">{place.name}</span>
                <span className="ml-auto truncate text-muted-foreground">{place.district}</span>
              </CommandItem>
            ))}
          </CommandGroup>
        </Command.List>
      </Command>
    </CommandDialog>
  );
}
