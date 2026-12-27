import { LANGUAGE, say } from "../language.ts";
import { EllipsisIcon, LanguagesIcon, LocateFixedIcon, LoaderCircleIcon, MinusIcon, NavigationIcon, PlusIcon, Volume2Icon, VolumeXIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { cn } from "../lib/cn.ts";
import { setSound } from "../world/sound.ts";
import { useWorld } from "../world/Stage.tsx";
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

export function Tools(props: {
  locating: boolean;
  /** This page in the other language. */
  elsewhere: string;
  onLocate: () => void;
}) {
  const world = useWorld();
  const [open, setOpen] = useState(false);
  const [loud, setLoud] = useState(false);
  const bar = useRef<HTMLDivElement>(null);

  // A press anywhere else puts the panel away, and still does what it was meant to.
  useEffect(() => {
    if (!open) return;
    const away = (event: PointerEvent): void => {
      if (event.target instanceof Node && bar.current?.contains(event.target) !== true) setOpen(false);
    };
    const escape = (event: KeyboardEvent): void => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("pointerdown", away);
    window.addEventListener("keydown", escape);
    return () => {
      window.removeEventListener("pointerdown", away);
      window.removeEventListener("keydown", escape);
    };
  }, [open]);

  return (
    <div ref={bar} data-over-map className="fixed top-[calc(0.75rem+env(safe-area-inset-top))] right-3 z-30 grid gap-2 sm:right-5">
      <Button size="icon" aria-label={say("Usar a minha localização", "Use my location")} title={say("Usar a minha localização", "Use my location")} onClick={props.onLocate}>
        {props.locating ? <LoaderCircleIcon className="size-5 animate-spin" /> : <LocateFixedIcon className="size-5" />}
      </Button>
      <Button
        size="icon"
        aria-expanded={open}
        aria-label={say("Som e idioma", "Sound and language")}
        title={say("Som e idioma", "Sound and language")}
        className={cn(open && "bg-white! text-slate-900! hover:bg-white!")}
        onClick={() => setOpen(!open)}
      >
        <EllipsisIcon className="size-5" />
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

      {open ? (
        <div className="pane animate-in absolute top-13 right-full mr-2 grid w-max gap-0.5 rounded-3xl bg-deep/60! p-1.5 duration-200 fade-in-0 slide-in-from-right-3">
          <Button
            variant="ghost"
            className="justify-start"
            aria-pressed={loud}
            onClick={() => {
              setSound(!loud);
              setLoud(!loud);
            }}
          >
            {loud ? <Volume2Icon className="size-5" /> : <VolumeXIcon className="size-5" />}
            {loud ? say("Desligar o som", "Turn the sound off") : say("Ligar o som", "Turn the sound on")}
          </Button>
          <Button asChild variant="ghost" className="justify-start">
            <a href={props.elsewhere} hrefLang={OTHER} lang={OTHER}>
              <LanguagesIcon className="size-5" />
              {say("Read in English", "Ler em português")}
            </a>
          </Button>
        </div>
      ) : null}
    </div>
  );
}
