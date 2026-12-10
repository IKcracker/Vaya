import * as React from "react";
import { cn } from "@/lib/utils";

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "h-10 w-full min-w-0 rounded-xl border border-transparent bg-field px-3.5 text-sm text-body outline-none transition placeholder:text-faint hover:border-line focus:border-mark focus:bg-surface focus:ring-3 focus:ring-lime/45 disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-danger",
        className
      )}
      {...props}
    />
  );
}

export { Input };
