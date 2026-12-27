import { ChevronDownIcon } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { cn } from "../lib/cn.ts";

/** Something there is more to read about, closed until it is asked for: what is in it is only read then. */
export function Fold(props: { title: string; about: ReactNode; first?: boolean; children: ReactNode }) {
  const { first = false } = props;
  const [open, setOpen] = useState(first);
  const section = useRef<HTMLElement>(null);
  // An address of its own leads straight to it.
  useEffect(() => {
    if (!first) return;
    setOpen(true);
    const timer = setTimeout(() => section.current?.scrollIntoView({ block: "start" }), 350);
    return () => clearTimeout(timer);
  }, [first]);
  return (
    <section ref={section} className="border-t border-white/15">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex w-full cursor-pointer items-center justify-between gap-4 py-4 text-left">
        <span className="grid gap-0.5">
          <span className="text-lg font-bold">{props.title}</span>
          <span className="text-sm text-white/75">{props.about}</span>
        </span>
        <ChevronDownIcon aria-hidden="true" className={cn("size-5 shrink-0 transition-transform motion-reduce:transition-none", open && "rotate-180")} />
      </button>
      {open ? <div className="min-w-0 pt-1 pb-6">{props.children}</div> : null}
    </section>
  );
}
