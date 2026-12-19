"use client";

import { useCallback, useEffect, useState } from "react";
import { assetUrl } from "@/lib/basePath";

const CURRENT = process.env.NEXT_PUBLIC_BUILD_ID ?? "";
const INTERVAL_MS = 10 * 60 * 1000;

/**
 * Prüft, ob online eine neuere Version der App liegt (Vergleich der Build-Kennung mit
 * /version.json). Geprüft wird kurz nach dem Start, beim Zurückkehren in die App und alle 10 Minuten.
 */
export function useUpdateCheck() {
  const [available, setAvailable] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (!CURRENT || process.env.NODE_ENV !== "production") return;
    let stopped = false;
    const check = async () => {
      if (document.visibilityState !== "visible" || !navigator.onLine) return;
      try {
        const res = await fetch(`${assetUrl("/version.json")}?t=${Date.now()}`, { cache: "no-store" });
        if (!res.ok) return;
        const data = await res.json();
        if (!stopped && data?.id && data.id !== CURRENT) setAvailable(true);
      } catch {
        /* offline – später erneut */
      }
    };
    const first = setTimeout(check, 8000);
    const timer = setInterval(check, INTERVAL_MS);
    document.addEventListener("visibilitychange", check);
    window.addEventListener("online", check);
    return () => {
      stopped = true;
      clearTimeout(first);
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("online", check);
    };
  }, []);

  /** Alte Zwischenspeicher verwerfen und neu laden (Protokolle liegen im localStorage und bleiben erhalten). */
  const apply = useCallback(async () => {
    try {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k.startsWith("pp-")).map((k) => caches.delete(k)));
      const reg = await navigator.serviceWorker?.getRegistration();
      await reg?.update();
    } catch {
      /* Neuladen reicht auch so */
    }
    window.location.reload();
  }, []);

  return { updateAvailable: available && !dismissed, applyUpdate: apply, dismissUpdate: () => setDismissed(true) };
}
