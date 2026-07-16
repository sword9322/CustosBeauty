import type { ReactNode } from "react";
import { HelpCircle } from "lucide-react";

export function HelpTip({ text }: { text: string }) {
  return (
    <span className="group relative inline-flex align-middle text-[var(--color-muted)]">
      <HelpCircle size={14} className="ml-1 cursor-help" aria-label="Ajuda" />
      <span className="pointer-events-none absolute bottom-full left-1/2 z-30 mb-2 w-56 -translate-x-1/2 rounded-lg bg-[var(--color-ink)] px-3 py-2 text-xs leading-snug text-white opacity-0 shadow-lg transition group-hover:opacity-100 group-focus-within:opacity-100">
        {text}
      </span>
    </span>
  );
}

export function PageHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="font-display text-2xl font-semibold text-[var(--color-ink)] md:text-3xl">
          {title}
        </h1>
        {subtitle ? (
          <p className="mt-1 max-w-2xl text-sm text-[var(--color-muted)]">{subtitle}</p>
        ) : null}
      </div>
      {action}
    </div>
  );
}
