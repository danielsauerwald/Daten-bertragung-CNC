"use client";

import dynamic from "next/dynamic";
import { assetUrl } from "@/lib/basePath";

/** Die App arbeitet komplett im Browser (Kamera, Canvas, localStorage) – kein Server-Rendering. */
export const ClientApp = dynamic(() => import("./App").then((m) => m.App), {
  ssr: false,
  loading: () => (
    <div className="flex min-h-dvh items-center justify-center bg-slate-100 text-slate-500">
      <div className="text-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={assetUrl("/icons/icon.svg")} alt="" className="mx-auto mb-3 h-14 w-14" />
        Prüfprotokoll wird geladen …
      </div>
    </div>
  ),
});
