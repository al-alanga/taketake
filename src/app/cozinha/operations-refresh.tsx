"use client";

import { useEffect, useTransition } from "react";
import { useRouter } from "next/navigation";

export default function OperationsRefresh({ interval = 20000 }: { interval?: number }) {
  const router = useRouter();
  const [isRefreshing, startTransition] = useTransition();

  useEffect(() => {
    const timer = window.setInterval(() => {
      startTransition(() => router.refresh());
    }, interval);
    return () => window.clearInterval(timer);
  }, [router, interval]);

  const seconds = Math.max(1, Math.round(interval / 1000));

  return (
    <div className="operations-refresh-control">
      <span className="operations-refresh" aria-live="polite">
        {isRefreshing ? "A actualizar…" : `Actualização automática a cada ${seconds} s`}
      </span>
      <button
        className="btn btn-secondary operations-refresh-button"
        type="button"
        onClick={() => startTransition(() => router.refresh())}
        disabled={isRefreshing}
      >
        {isRefreshing ? "A actualizar…" : "Actualizar agora"}
      </button>
    </div>
  );
}
