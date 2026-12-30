import Link from "next/link";
import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from "react";
import { controlSizes, radiusScale, type ControlSize } from "@/lib/ui/tokens";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "destructive";

type SharedProps = {
  children?: ReactNode;
  variant?: ButtonVariant;
  size?: ControlSize;
  className?: string;
  disabledCursor?: "wait" | "default";
};

type LinkProps = SharedProps &
  Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "className" | "href"> & {
    href: string;
    disabled?: boolean;
  };

type NativeButtonProps = SharedProps &
  Omit<ButtonHTMLAttributes<HTMLButtonElement>, "className" | "disabled" | "size"> & {
    href?: undefined;
    disabled?: boolean;
  };

export type ButtonProps = LinkProps | NativeButtonProps;

const variantClasses: Record<ButtonVariant, string> = {
  primary: "border border-transparent bg-baize text-on-baize hover:bg-baize-hover",
  secondary: "border border-line-strong bg-transparent text-ink hover:bg-ink/5",
  ghost: "border border-transparent bg-transparent text-ink-2 hover:bg-ink/5 hover:text-ink",
  destructive: "border border-transparent bg-flag-wash text-flag hover:border-flag/40",
};

function buttonClassName(variant: ButtonVariant, size: ControlSize, className?: string) {
  return [
    "press inline-flex items-center justify-center gap-2 font-medium",
    radiusScale.control,
    controlSizes[size],
    variantClasses[variant],
    className,
  ].filter(Boolean).join(" ");
}

export default function Button(props: ButtonProps) {
  if ("href" in props && props.href !== undefined) {
    const {
      href, disabled, variant = "secondary", size = "sm", className,
      disabledCursor: _disabledCursor, ...linkProps
    } = props;
    const classes = buttonClassName(variant, size, className);
    return <Link
      {...linkProps}
      href={href}
      className={`${classes}${disabled ? " pointer-events-none opacity-60" : ""}`}
      aria-disabled={disabled || undefined}
      tabIndex={disabled ? -1 : linkProps.tabIndex}
      onClick={disabled ? (event) => event.preventDefault() : linkProps.onClick}
    />;
  }

  const {
    disabled, type = "button", variant = "secondary", size = "sm", className,
    disabledCursor = "wait", ...buttonProps
  } = props as NativeButtonProps;
  const classes = buttonClassName(variant, size, className);
  return <button
    {...buttonProps}
    type={type}
    disabled={disabled}
    className={`${classes}${disabled ? ` ${disabledCursor === "wait" ? "cursor-wait" : "cursor-default"} opacity-60` : ""}`}
  />;
}
