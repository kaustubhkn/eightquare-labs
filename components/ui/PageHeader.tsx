import type { ReactNode } from "react";

export default function PageHeader({ title, description, aside, className }: {
  title: ReactNode;
  description?: ReactNode;
  aside?: ReactNode;
  className?: string;
}) {
  return <header className={["flex flex-wrap items-end justify-between gap-x-8 gap-y-4 lg:min-h-[4.25rem]", className].filter(Boolean).join(" ")}>
    <div className="min-w-0 max-w-2xl">
      <h1 className="title">{title}</h1>
      {description && <div className="mt-2 text-sm text-ink-2 short:hidden">{description}</div>}
    </div>
    {aside && <div className="min-w-0 max-w-full">{aside}</div>}
  </header>;
}
