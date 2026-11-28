"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function OperationsRefresh({ interval = 20000 }: { interval?: number }) {
  const router = useRouter();
  useEffect(() => {
    const timer = window.setInterval(() => router.refresh(), interval);
    return () => window.clearInterval(timer);
  }, [router, interval]);
  return <span className="operations-refresh" aria-live="polite">Actualização automática activa · 20 s</span>;
}
