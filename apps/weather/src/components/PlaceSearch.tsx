import { LoaderCircleIcon, LocateFixedIcon, MapPinIcon } from "lucide-react";
import { useMemo, useState } from "react";
import { locate } from "../lib/locate.ts";
import { type Place, PLACES, plain } from "../places.ts";
import { Command, CommandDialog, CommandGroup, CommandInput, CommandItem } from "./ui/command.tsx";

/** Finding a place: by its name, or by where the device says it is. */

const SHOWN = 40;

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

export function PlaceSearch(props: { open: boolean; onOpenChange: (open: boolean) => void; onChoose: (place: Place, located: boolean) => void }) {
  const [typed, setTyped] = useState("");
  const [locating, setLocating] = useState(false);
  const [problem, setProblem] = useState<string>();
  const found = useMemo(() => find(typed), [typed]);
  const searching = typed.trim() !== "";

  const choose = (place: Place, located: boolean): void => {
    setTyped("");
    setProblem(undefined);
    props.onOpenChange(false);
    props.onChoose(place, located);
  };
  const here = (): void => {
    setLocating(true);
    setProblem(undefined);
    locate()
      .then(
        (place) => choose(place, true),
        (error: Error) => setProblem(error.message),
      )
      .finally(() => setLocating(false));
  };

  return (
    <CommandDialog open={props.open} onOpenChange={props.onOpenChange} title="Escolher o concelho">
      <Command shouldFilter={false} className="flex min-h-0 flex-1 flex-col">
        <CommandInput value={typed} onValueChange={setTyped} placeholder="Procurar um concelho" onCancel={() => props.onOpenChange(false)} />
        <Command.List className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-[env(safe-area-inset-bottom)]">
          {searching ? null : (
            <CommandGroup>
              <CommandItem value="here" onSelect={here} disabled={locating} className="font-medium">
                {locating ? <LoaderCircleIcon className="animate-spin" /> : <LocateFixedIcon />}
                {locating ? "A localizar…" : "Usar a minha localização"}
              </CommandItem>
              <p role="status" className="px-3 text-sm text-bad empty:hidden">
                {problem}
              </p>
            </CommandGroup>
          )}
          {searching && found.length === 0 ? <p className="p-6 text-center text-sm text-white/70">Nenhum concelho com esse nome.</p> : null}
          <CommandGroup {...(searching ? {} : { heading: "Sugestões" })}>
            {(searching ? found : SUGGESTED).map((place) => (
              <CommandItem key={place.code} value={place.code} onSelect={() => choose(place, false)}>
                <MapPinIcon />
                <span className="font-medium">{place.name}</span>
                <span className="ml-auto truncate text-white/70">{place.district}</span>
              </CommandItem>
            ))}
          </CommandGroup>
        </Command.List>
      </Command>
    </CommandDialog>
  );
}
