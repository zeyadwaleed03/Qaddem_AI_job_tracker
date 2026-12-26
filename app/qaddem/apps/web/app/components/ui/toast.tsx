"use client";

import { CheckCircle2, CircleAlert, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

export type ToastKind = "success" | "error";
export type ToastMessage = { id: number; kind: ToastKind; message: string };

export function useToasts() {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const counter = useRef(0);
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>());

  const dismiss = useCallback((id: number) => {
    const timer = timers.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timers.current.delete(id);
    }
    setToasts(current => current.filter(toast => toast.id !== id));
  }, []);

  const notify = useCallback((message: string, kind: ToastKind = "success") => {
    const id = ++counter.current;
    setToasts(current => [...current.slice(-2), { id, kind, message }]);
    const timer = setTimeout(() => dismiss(id), kind === "error" ? 7000 : 3500);
    timers.current.set(id, timer);
  }, [dismiss]);

  useEffect(() => () => {
    for (const timer of timers.current.values()) clearTimeout(timer);
    timers.current.clear();
  }, []);

  return { toasts, notify, dismiss };
}

export function ToastViewport({ toasts, onDismiss }: {
  toasts: ToastMessage[];
  onDismiss: (id: number) => void;
}) {
  const t = useTranslations("ui");
  return <div data-slot="toast-viewport" className="pointer-events-none fixed bottom-4 end-4 z-[70] grid w-[min(24rem,calc(100vw-2rem))] gap-2">
    {toasts.map(toast => {
      const Icon = toast.kind === "error" ? CircleAlert : CheckCircle2;
      return <div key={toast.id} role={toast.kind === "error" ? "alert" : "status"}
        className={cn(
          "pointer-events-auto flex items-start gap-2 rounded-control border bg-surface p-3 text-sm shadow-lg",
          toast.kind === "error" ? "border-destructive text-destructive" : "border-primary text-ink",
        )}>
        <Icon className={cn("mt-0.5 size-4 shrink-0", toast.kind === "error" ? "text-destructive" : "text-primary")} aria-hidden="true" />
        <p className="m-0 min-w-0 flex-1 break-words leading-relaxed">{toast.message}</p>
        <Button type="button" variant="ghost" size="icon-sm" className="-me-1 -mt-1 size-7 shrink-0 text-muted hover:text-ink"
          aria-label={t("close")} onClick={() => onDismiss(toast.id)}>
          <X className="size-4" aria-hidden="true" />
        </Button>
      </div>;
    })}
  </div>;
}
