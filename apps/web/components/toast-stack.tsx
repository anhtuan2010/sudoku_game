"use client";

import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from "lucide-react";

import { cn } from "@/lib/utils";
import { useGameStore } from "@/stores/game-store";

const icons = {
  info: Info,
  success: CheckCircle2,
  warning: AlertTriangle,
  error: AlertCircle,
};

export function ToastStack() {
  const toasts = useGameStore((state) => state.toasts);
  const dismissToast = useGameStore((state) => state.dismissToast);

  return (
    <div className="pointer-events-none fixed right-4 top-4 z-50 flex w-[min(92vw,24rem)] flex-col gap-3">
      {toasts.map((toast) => {
        const Icon = icons[toast.level];
        return (
          <div
            key={toast.id}
            className={cn(
              "pointer-events-auto fade-up rounded-3xl border px-4 py-3 shadow-2xl backdrop-blur",
              toast.level === "success" && "border-emerald-500/30 bg-emerald-500/10",
              toast.level === "info" && "border-sky-500/30 bg-sky-500/10",
              toast.level === "warning" && "border-amber-500/30 bg-amber-500/10",
              toast.level === "error" && "border-red-500/30 bg-red-500/10",
            )}
          >
            <div className="flex items-start gap-3">
              <div className="mt-0.5 rounded-full bg-white/60 p-2 text-slate-900 dark:bg-slate-950/60 dark:text-white">
                <Icon className="h-4 w-4" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold">{toast.title}</p>
                <p className="mt-1 text-sm text-slate-700 dark:text-slate-300">{toast.message}</p>
              </div>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                className="rounded-full p-1 text-slate-500 transition hover:bg-black/5 hover:text-slate-900 dark:hover:bg-white/10 dark:hover:text-white"
                aria-label="Dismiss notification"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
