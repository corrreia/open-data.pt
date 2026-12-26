import type { ComponentProps, ReactNode } from "react";
import { Drawer as Vaul } from "vaul";
import { cn } from "../../lib/cn.ts";

/** shadcn/ui's Drawer: a sheet drawn up from the bottom on a phone, and from the side where there is room. */
export function Drawer(props: { open: boolean; onOpenChange: (open: boolean) => void; title: string; description: string; wide: boolean; children: ReactNode }) {
  return (
    <Vaul.Root open={props.open} onOpenChange={props.onOpenChange} direction={props.wide ? "right" : "bottom"}>
      <Vaul.Portal>
        <Vaul.Overlay className="fixed inset-0 z-40 bg-black/40" />
        <Vaul.Content
          className={cn(
            "fixed z-50 flex flex-col bg-card text-card-foreground outline-none",
            props.wide ? "inset-y-0 right-0 w-[28rem] border-l" : "inset-x-0 bottom-0 max-h-[85dvh] rounded-t-3xl border-t pb-[env(safe-area-inset-bottom)]",
          )}
        >
          {props.wide ? null : <div aria-hidden="true" className="mx-auto mt-3 h-1.5 w-12 shrink-0 rounded-full bg-muted-foreground/30" />}
          <div className="grid gap-1 px-5 pt-4 pb-3">
            <Vaul.Title className="text-lg font-semibold">{props.title}</Vaul.Title>
            <Vaul.Description className="text-sm text-muted-foreground">{props.description}</Vaul.Description>
          </div>
          <DrawerBody>{props.children}</DrawerBody>
        </Vaul.Content>
      </Vaul.Portal>
    </Vaul.Root>
  );
}

function DrawerBody({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-6", className)} {...props} />;
}
