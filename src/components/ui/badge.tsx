import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium tracking-tight transition-colors font-mono",
  {
    variants: {
      variant: {
        default: "border-zinc-900 bg-zinc-900 text-white",
        secondary: "border-zinc-200 bg-zinc-100 text-zinc-700",
        outline: "border-[#e4e4e7] bg-white text-zinc-700",
        blocked: "border-emerald-200 bg-emerald-50 text-emerald-700 font-semibold",
        ask: "border-amber-200 bg-amber-50 text-amber-700 font-semibold",
        redacted: "border-amber-200 bg-amber-50 text-amber-700 font-semibold",
        bypassed: "border-rose-200 bg-rose-50 text-rose-700 font-semibold",
      },
    },
    defaultVariants: {
      variant: "secondary",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}
