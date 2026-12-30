import type { HTMLAttributes, ReactNode } from "react";
import { radiusScale, semanticColors, type SemanticColor } from "@/lib/ui/tokens";

export type PillVariant = SemanticColor | "neutral";

export default function Pill({ children, variant = "neutral", className, ...props }: HTMLAttributes<HTMLSpanElement> & { children?: ReactNode; variant?: PillVariant }) {
  return <span
    {...props}
    className={[
      "inline-flex items-center gap-1.5 px-2 py-0.5 text-2xs font-medium",
      radiusScale.pill,
      variant === "neutral" ? "bg-ink/[0.07] text-ink-2" : semanticColors[variant],
      className,
    ].filter(Boolean).join(" ")}
  >{children}</span>;
}
