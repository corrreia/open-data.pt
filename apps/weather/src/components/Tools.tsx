import { LANGUAGE, say } from "../language.ts";
import { LayersIcon, LocateFixedIcon, LoaderCircleIcon, MinusIcon, NavigationIcon, PlusIcon, SparklesIcon, Volume2Icon, VolumeXIcon } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { cn } from "../lib/cn.ts";
import { Link } from "../lib/router.tsx";
import { LAYERS } from "../map/layers.tsx";
import { setSound } from "../world/sound.ts";
import { useWorld } from "../world/Stage.tsx";
import { type Pretence, Pretend } from "./Pretend.tsx";
import { Button } from "./ui/button.tsx";

/** What there is to do to the map, down its right-hand side where a thumb finds it. */

/** Turned less than this the map still has north at the top, and needs no compass. */
const STRAIGHT = 0.03;

const OTHER = LANGUAGE === "en" ? "pt" : "en";

function Compass() {
  const world = useWorld();
  const needle = useRef<HTMLSpanElement>(null);
  const [turned, setTurned] = useState(false);
  useEffect(
    () =>
      world?.onMove(() => {
        setTurned(Math.abs(Math.sin(world.bearing / 2)) > STRAIGHT);
        if (needle.current !== null) needle.current.style.rotate = `${-world.bearing}rad`;
      }),
    [world],
  );
  return (
    <Button
      size="icon"
      aria-label={say("Virar o mapa para norte", "Turn the map to north")}
      title={say("Virar o mapa para norte", "Turn the map to north")}
      tabIndex={turned ? 0 : -1}
      className={cn("transition-opacity duration-300", !turned && "invisible opacity-0")}
      onClick={() => world?.faceNorth()}
    >
      <span ref={needle} aria-hidden="true">
        <NavigationIcon fill="#ff7d6b" className="size-5" />
      </span>
    </Button>
  );
}

function Panel(props: { children: ReactNode }) {
  return <div className="animate-in absolute top-0 right-full mr-2 w-max max-w-[calc(100vw-5.5rem)] duration-200 fade-in-0 slide-in-from-right-3">{props.children}</div>;
}

export function Tools(props: {
  /** The layer laid over the map, if one is. */
  layer: string | undefined;
  locating: boolean;
  /** This page in the other language. */
  elsewhere: string;
  onLocate: () => void;
  pretence: Pretence | undefined;
  onPretend: (chosen: Pretence | undefined) => void;
}) {
  const world = useWorld();
  const [open, setOpen] = useState<"layers" | "play">();
  const [loud, setLoud] = useState(false);
  const bar = useRef<HTMLDivElement>(null);

  // A press anywhere else puts the panel away, and still does what it was meant to.
  useEffect(() => {
    if (open === undefined) return;
    const away = (event: PointerEvent): void => {
      if (event.target instanceof Node && bar.current?.contains(event.target) !== true) setOpen(undefined);
    };
    const escape = (event: KeyboardEvent): void => {
      if (event.key === "Escape") setOpen(undefined);
    };
    window.addEventListener("pointerdown", away);
    window.addEventListener("keydown", escape);
    return () => {
      window.removeEventListener("pointerdown", away);
      window.removeEventListener("keydown", escape);
    };
  }, [open]);

  const pressed = "bg-white! text-slate-900! hover:bg-white!";
  return (
    <div ref={bar} data-over-map className="fixed top-[calc(0.75rem+env(safe-area-inset-top))] right-3 z-30 grid gap-2 sm:right-5">
      <Button
        size="icon"
        aria-expanded={open === "layers"}
        aria-label={say("Camadas do mapa", "Map layers")}
        title={say("Camadas do mapa", "Map layers")}
        className={cn(open === "layers" && pressed)}
        onClick={() => setOpen(open === "layers" ? undefined : "layers")}
      >
        <LayersIcon className="size-5" />
      </Button>
      <Button size="icon" aria-label={say("Usar a minha localização", "Use my location")} title={say("Usar a minha localização", "Use my location")} onClick={props.onLocate}>
        {props.locating ? <LoaderCircleIcon className="size-5 animate-spin" /> : <LocateFixedIcon className="size-5" />}
      </Button>
      {props.layer === undefined ? (
        <Button
          size="icon"
          aria-expanded={open === "play"}
          aria-label={say("Brincar com o tempo", "Play with the weather")}
          title={say("Brincar com o tempo", "Play with the weather")}
          className={cn((open === "play" || props.pretence !== undefined) && pressed)}
          onClick={() => setOpen(open === "play" ? undefined : "play")}
        >
          <SparklesIcon className="size-5" />
        </Button>
      ) : null}
      <Button asChild size="icon">
        <a href={props.elsewhere} hrefLang={OTHER} lang={OTHER} title={say("Read in English", "Ler em português")}>
          <span aria-hidden="true">{OTHER.toUpperCase()}</span>
          <span className="sr-only">{say("Read in English", "Ler em português")}</span>
        </a>
      </Button>
      <div className="pane grid rounded-full max-lg:hidden">
        <Button variant="ghost" size="icon" aria-label={say("Aproximar", "Zoom in")} title={say("Aproximar", "Zoom in")} onClick={() => world?.zoom(0.5)}>
          <PlusIcon className="size-5" />
        </Button>
        <Button variant="ghost" size="icon" aria-label={say("Afastar", "Zoom out")} title={say("Afastar", "Zoom out")} onClick={() => world?.zoom(2)}>
          <MinusIcon className="size-5" />
        </Button>
      </div>
      <Compass />

      {open === "layers" ? (
        <Panel>
          <nav aria-label={say("Camadas do mapa", "Map layers")} className="pane rounded-3xl p-2">
            <ul className="grid grid-cols-3 gap-1 sm:grid-cols-4">
              {LAYERS.map((each) => (
                <li key={each.slug}>
                  <Link
                    href={each.slug === props.layer ? "/" : `/mapa/${each.slug}`}
                    aria-current={each.slug === props.layer ? "true" : undefined}
                    onClick={() => setOpen(undefined)}
                    className={cn(
                      "grid h-18 place-items-center content-center gap-1.5 rounded-2xl px-2 text-center text-xs font-semibold -outline-offset-2 transition-colors [&_svg]:size-6",
                      each.slug === props.layer ? "bg-white text-slate-900" : "hover:bg-white/15",
                    )}
                  >
                    <each.Icon aria-hidden="true" />
                    {each.name}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </Panel>
      ) : null}
      {open === "play" ? (
        <Panel>
          <div className="pane grid gap-1 rounded-3xl p-2">
            <Pretend
              chosen={props.pretence}
              onChoose={(chosen) => {
                setOpen(undefined);
                props.onPretend(chosen);
              }}
            />
            <button
              type="button"
              aria-pressed={loud}
              onClick={() => {
                setSound(!loud);
                setLoud(!loud);
              }}
              className="flex h-11 cursor-pointer items-center justify-center gap-2 rounded-2xl text-sm font-semibold -outline-offset-2 transition-colors hover:bg-white/15 [&_svg]:size-5"
            >
              {loud ? <Volume2Icon aria-hidden="true" /> : <VolumeXIcon aria-hidden="true" />}
              {loud ? say("Som ligado", "Sound on") : say("Som desligado", "Sound off")}
            </button>
          </div>
        </Panel>
      ) : null}
    </div>
  );
}
