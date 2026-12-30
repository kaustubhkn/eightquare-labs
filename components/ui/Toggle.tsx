"use client";

import { controlSizes, radiusScale, type ControlSize } from "@/lib/ui/tokens";
import { useGlide } from "@/lib/ui/useGlide";

export interface ToggleOption<Value extends string = string> {
  value: Value;
  label: string;
  disabled?: boolean;
}

export default function Toggle<Value extends string>({
  value,
  options,
  onChange,
  ariaLabel,
  size = "sm",
  className,
}: {
  value: Value;
  options: readonly ToggleOption<Value>[];
  onChange: (value: Value) => void;
  ariaLabel: string;
  size?: ControlSize;
  className?: string;
}) {
  const [groupRef, markRef] = useGlide<HTMLDivElement>(value, "[aria-pressed=true]");

  return <div ref={groupRef} role="group" aria-label={ariaLabel} className={[
    "glide relative inline-flex max-w-full gap-1 overflow-x-auto bg-well p-1",
    radiusScale.control,
    className,
  ].filter(Boolean).join(" ")}>
    <span ref={markRef} aria-hidden="true" className="glide-mark rounded-md bg-sheet shadow-[0_1px_2px_rgb(21_26_23/0.16)]" />
    {options.map((option) => {
      const active = option.value === value;
      return <button
        key={option.value}
        type="button"
        aria-pressed={active}
        disabled={option.disabled}
        onClick={() => onChange(option.value)}
        className={[
          "press relative shrink-0 whitespace-nowrap font-medium disabled:cursor-default disabled:opacity-60",
          radiusScale.control,
          controlSizes[size],
          active ? "text-ink" : "text-ink-2 hover:text-ink",
        ].join(" ")}
      >{option.label}</button>;
    })}
  </div>;
}
