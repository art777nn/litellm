"use client";

import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { fetchBasaltStatus, type BasaltStatus } from "@/lib/http/basaltStatus";
import { cn } from "@/lib/cva.config";

const POLL_INTERVAL_MS = 20_000;

/**
 * Fork feature: shows the model currently loaded in the Basalt inference
 * engine (via the proxy's `/basalt/status` endpoint) in the chat window
 * header. Renders nothing while Basalt is unreachable, so the UI degrades
 * cleanly instead of showing a broken control.
 */
export function BasaltStatusChip() {
  const { t } = useTranslation();
  const [status, setStatus] = useState<BasaltStatus | null>(null);

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    const load = async () => {
      try {
        const next = await fetchBasaltStatus(controller.signal);
        // Keep the last known good state when Basalt reports an error.
        if (!cancelled && !next.error) setStatus(next);
      } catch {
        // Basalt or the endpoint is unreachable: keep the last known state.
      }
    };
    void load();
    const timer = setInterval(() => void load(), POLL_INTERVAL_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
      controller.abort();
    };
  }, []);

  if (!status) return null;

  const dotClass = status.loading
    ? "bg-amber-400 animate-pulse"
    : status.loaded
      ? "bg-emerald-500"
      : "bg-muted-foreground/50";

  const label = status.loading
    ? status.model
      ? t("playground.chat.basalt.loading", { model: status.model })
      : t("playground.chat.basalt.loadingGeneric")
    : status.loaded
      ? t("playground.chat.basalt.loaded", { model: status.model ?? "?" })
      : t("playground.chat.basalt.unloaded");

  return (
    <span
      className="flex min-w-0 shrink items-center gap-1.5 text-xs text-muted-foreground"
      title={t("playground.chat.basalt.tooltip")}
    >
      <span className={cn("size-1.5 shrink-0 rounded-full", dotClass)} aria-hidden />
      <span className="truncate">{label}</span>
    </span>
  );
}
