"use client";

import { useEffect, useState } from "react";
import { assetUrl } from "@/lib/basePath";

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

/** Registriert den Service Worker (nur im Produktivbetrieb) und liefert die Installationsaufforderung. */
export function usePwa() {
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register(assetUrl("/sw.js"), { scope: assetUrl("/") }).catch(() => {
        /* ohne HTTPS nicht möglich – App funktioniert trotzdem */
      });
    }
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setInstallEvent(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => setInstallEvent(null);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const install = installEvent
    ? async () => {
        await installEvent.prompt();
        await installEvent.userChoice;
        setInstallEvent(null);
      }
    : null;

  return { install };
}
