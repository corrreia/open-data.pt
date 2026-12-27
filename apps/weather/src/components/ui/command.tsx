import { Command as Cmdk } from "cmdk";
import { SearchIcon } from "lucide-react";
import { Dialog } from "radix-ui";
import type { ComponentProps, ReactNode } from "react";
import { say } from "../../language.ts";
import { cn } from "../../lib/cn.ts";

/** A search that fills a phone's screen, so the keyboard does not cover its answers. */
export function CommandDialog(props: { open: boolean; onOpenChange: (open: boolean) => void; title: string; children: ReactNode }) {
  return (
    <Dialog.Root open={props.open} onOpenChange={props.onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/50 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0 motion-reduce:animate-none" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed inset-0 z-50 flex flex-col overflow-hidden bg-deep/85 text-white backdrop-blur-2xl outline-none data-[state=open]:animate-in data-[state=open]:fade-in-0 motion-reduce:animate-none sm:inset-auto sm:top-[12vh] sm:left-1/2 sm:max-h-[70vh] sm:w-[34rem] sm:-translate-x-1/2 sm:rounded-3xl sm:border sm:border-white/15 sm:shadow-2xl"
        >
          <Dialog.Title className="sr-only">{props.title}</Dialog.Title>
          {props.children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export const Command = Cmdk;

export function CommandInput(props: ComponentProps<typeof Cmdk.Input> & { onCancel: () => void }) {
  const { onCancel, ...input } = props;
  return (
    <div className="flex items-center gap-3 border-b border-white/15 px-4 pt-[env(safe-area-inset-top)]">
      <SearchIcon aria-hidden="true" className="size-4 shrink-0 text-white/70" />
      {/* 16px text: anything smaller and iOS zooms the page in when it is touched. */}
      <Cmdk.Input className="h-14 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-white/70" {...input} />
      <button type="button" onClick={onCancel} className="h-11 cursor-pointer px-1 text-sm font-medium text-white/70 hover:text-white">
        {say("Fechar", "Close")}
      </button>
    </div>
  );
}

export function CommandItem({ className, ...props }: ComponentProps<typeof Cmdk.Item>) {
  return (
    <Cmdk.Item
      className={cn(
        "flex min-h-12 cursor-pointer items-center gap-3 rounded-lg px-3 text-sm outline-none data-[selected=true]:bg-white/15 [&_svg]:size-4 [&_svg]:text-white/70",
        className,
      )}
      {...props}
    />
  );
}

export function CommandGroup({ className, ...props }: ComponentProps<typeof Cmdk.Group>) {
  return (
    <Cmdk.Group
      className={cn(
        "p-2 [&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-2 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-white/70",
        className,
      )}
      {...props}
    />
  );
}
