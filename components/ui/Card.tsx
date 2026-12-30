import type { HTMLAttributes, ReactNode } from "react";
import { radiusScale } from "@/lib/ui/tokens";

export type CardVariant = "default" | "muted" | "dashed";
type CardElement = "article" | "div" | "section" | "header" | "label" | "nav" | "ol" | "ul";

const variants: Record<CardVariant, string> = {
  default: "bg-sheet",
  muted: "bg-sheet",
  dashed: "border border-dashed border-line-strong",
};

export default function Card({
  as: Element = "section",
  variant = "default",
  className,
  children,
  ...props
}: HTMLAttributes<HTMLElement> & {
  as?: CardElement;
  variant?: CardVariant;
  children?: ReactNode;
}) {
  return <Element
    {...props}
    className={[radiusScale.card, variants[variant], /(^|\s)!?p-\d/.test(className ?? "") ? "" : "p-4", className].filter(Boolean).join(" ")}
  >{children}</Element>;
}
