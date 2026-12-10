import * as React from "react";
import { cn } from "@/lib/utils";

function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        "min-h-24 w-full resize-y rounded-xl border border-transparent bg-field px-3.5 py-2.5 text-sm text-body outline-none transition placeholder:text-faint hover:border-line focus:border-mark focus:bg-surface focus:ring-3 focus:ring-lime/45 disabled:pointer-events-none disabled:opacity-50",
        className
      )}
      {...props}
    />
  );
}

export { Textarea };
