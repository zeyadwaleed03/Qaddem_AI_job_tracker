import type { LucideIcon } from "lucide-react";

export function EmptyState({ icon: Icon, children }: { icon: LucideIcon; children: string }) {
  return (
    <div role="status" className="flex items-center gap-3 border-y border-border py-6">
      <span className="grid size-11 shrink-0 place-items-center rounded-control bg-warm-surface text-accent">
        <Icon className="size-5" aria-hidden="true" />
      </span>
      <p className="m-0 text-sm leading-relaxed text-muted">{children}</p>
    </div>
  );
}
