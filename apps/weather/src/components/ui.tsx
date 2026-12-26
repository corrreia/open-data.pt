import { ArrowUpIcon, CircleAlertIcon, RotateCwIcon } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { COMPASS } from "../format.ts";
import { cn } from "../lib/cn.ts";
import type { Read } from "../lib/data.ts";
import { css } from "../scales.ts";
import { Button } from "./ui/button.tsx";
import { Skeleton } from "./ui/skeleton.tsx";

/** What stands in for something still being read, in the height it will take, so nothing jumps when it comes. */
export function Pending(props: { what: string; className?: string }) {
  return (
    <div role="status">
      <span className="sr-only">A ler {props.what}…</span>
      <Skeleton className={props.className ?? "h-40"} />
    </div>
  );
}

export function Failed(props: { what: string; message: string; retry: () => void }) {
  return (
    <div role="alert" className="grid justify-items-start gap-3 rounded-xl border border-bad/40 p-4">
      <p className="flex items-start gap-2 text-sm">
        <CircleAlertIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-bad" />
        <span>
          <b className="font-semibold">Não foi possível ler {props.what}.</b> <span className="text-muted-foreground">{props.message}.</span>
        </span>
      </p>
      <Button variant="outline" size="sm" onClick={props.retry}>
        <RotateCwIcon /> Tentar de novo
      </Button>
    </div>
  );
}

/** Shows what a read brought, or that it is on its way, or that it failed and how to ask again. */
export function Loaded<Data>(props: { read: Read<Data>; what: string; height?: string; children: (data: Data) => ReactNode }) {
  const { read } = props;
  if (read.state === "loading") return <Pending what={props.what} {...(props.height === undefined ? {} : { className: props.height })} />;
  if (read.state === "failed") return <Failed what={props.what} message={read.message} retry={read.retry} />;
  return props.children(read.data);
}

/** Says there is nothing to show, and why. */
export function Nothing(props: { children: ReactNode }) {
  return <p className="rounded-xl bg-muted px-4 py-3 text-sm text-muted-foreground">{props.children}</p>;
}

/** A page with its title and what it holds. */
export function Page(props: { title: string; about: ReactNode; children: ReactNode }) {
  return (
    <div className="mx-auto grid w-full max-w-6xl gap-5 px-4 pt-6 pb-10 sm:px-6 lg:pt-10">
      <header className="grid gap-1.5">
        <h1 className="text-3xl font-bold tracking-tight">{props.title}</h1>
        <p className="max-w-[62ch] text-muted-foreground">{props.about}</p>
      </header>
      {props.children}
    </div>
  );
}

/** A dot of a colour that stands for something, always beside the words that say what. */
export function Dot(props: { colour: number; className?: string }) {
  return <span aria-hidden="true" className={cn("inline-block size-3 shrink-0 rounded-full border border-black/20", props.className)} style={{ background: css(props.colour) }} />;
}

/** An arrow pointing where something that comes from a compass point is going, read out as where it comes from. */
export function From(props: { point: string | null; className?: string }) {
  const from = COMPASS.get(props.point ?? "");
  if (from === undefined) return null;
  return (
    <ArrowUpIcon
      strokeWidth={2.5}
      role="img"
      aria-label={`de ${from.name}`}
      className={cn("inline-block size-4 shrink-0", props.className)}
      style={{ rotate: `${from.degrees + 180}deg` }}
    />
  );
}

/**
 * Holds something back until it is about to be scrolled to. open-data.pt's history answers each
 * network so many times a minute, and a phone's network is shared with strangers.
 */
export function Later(props: { height: string; children: ReactNode }) {
  const mark = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    if (mark.current === null) return;
    const watch = new IntersectionObserver(([entry]) => entry?.isIntersecting === true && setNear(true), { rootMargin: "200px" });
    watch.observe(mark.current);
    return () => watch.disconnect();
  }, []);
  return near ? props.children : <div ref={mark} className={props.height} />;
}
