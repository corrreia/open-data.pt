import type { ComponentProps } from "react";
import { cn } from "../../lib/cn.ts";

export function Card({ className, ...props }: ComponentProps<"section">) {
  return <section data-slot="card" className={cn("flex min-w-0 flex-col gap-4 rounded-2xl border bg-card p-4 text-card-foreground shadow-xs sm:p-5", className)} {...props} />;
}

export function CardHeader({ className, ...props }: ComponentProps<"header">) {
  return <header data-slot="card-header" className={cn("flex flex-wrap items-start justify-between gap-x-4 gap-y-2", className)} {...props} />;
}

export function CardTitle({ className, ...props }: ComponentProps<"h2">) {
  // The words come with the props.
  // eslint-disable-next-line jsx-a11y/heading-has-content
  return (
    <h2 data-slot="card-title" className={cn("flex items-center gap-2 text-base leading-snug font-semibold [&_svg]:size-4 [&_svg]:text-muted-foreground", className)} {...props} />
  );
}

export function CardDescription({ className, ...props }: ComponentProps<"p">) {
  return <p data-slot="card-description" className={cn("text-sm text-muted-foreground", className)} {...props} />;
}
