"use client";

import { useCallback, useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";

export default function OperationsRefresh({ interval = 20000 }: { interval?: number }) {
  const router = useRouter();
  const [isRefreshing, startTransition] = useTransition();
  const [isVisible, setIsVisible] = useState(true);
  const refresh = useCallback(() => {
    if (document.visibilityState !== "visible") return;
    startTransition(() => router.refresh());
  }, [router]);

  useEffect(() => {
    const safeInterval = Number.isFinite(interval) ? Math.min(120000, Math.max(5000, interval)) : 20000;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") refresh();
    }, safeInterval);
    const onVisibilityChange = () => {
      const visible = document.visibilityState === "visible";
      setIsVisible(visible);
      if (visible) refresh();
    };
    setIsVisible(document.visibilityState === "visible");
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [interval, refresh]);

  const seconds = Math.max(5, Math.round((Number.isFinite(interval) ? interval : 20000) / 1000));

  return (
    <div className="operations-refresh-control">
      <span className="operations-refresh" aria-live="polite">
        {isRefreshing ? "A actualizar…" : !isVisible ? "Actualização pausada enquanto a página está em segundo plano" : `Actualização automática a cada ${seconds} s`}
      </span>
      <button
        className="btn btn-secondary operations-refresh-button"
        type="button"
        onClick={refresh}
        disabled={isRefreshing}
      >
        {isRefreshing ? "A actualizar…" : "Actualizar agora"}
      </button>
    </div>
  );
}
