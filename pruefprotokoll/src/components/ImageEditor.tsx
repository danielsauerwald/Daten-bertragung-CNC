"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { enhance, ENHANCE_LABELS, type EnhanceMode } from "@/lib/image/enhance";
import { rotateCanvas, scaleCanvas, MAX_ANALYSIS_DIM } from "@/lib/image/load";
import { detectSheet } from "@/lib/image/detect";
import { fullQuad, warpQuad, type Pt, type Quad } from "@/lib/image/perspective";

interface Props {
  source: HTMLCanvasElement;
  onBack: () => void;
  onAnalyze: (processed: HTMLCanvasElement) => void;
  analyzeLabel: string;
}

const PREVIEW_DIM = 1400;
const CORNER_NAMES = ["oben links", "oben rechts", "unten rechts", "unten links"];

function rotateQuad(q: Quad, w: number, h: number, dir: 90 | -90): Quad {
  if (dir === 90) {
    const r = (p: Pt): Pt => ({ x: h - p.y, y: p.x });
    return [r(q[3]), r(q[0]), r(q[1]), r(q[2])];
  }
  const r = (p: Pt): Pt => ({ x: p.y, y: w - p.x });
  return [r(q[1]), r(q[2]), r(q[3]), r(q[0])];
}

/** Schritt 2: Blatt zuschneiden/entzerren (4 Ecken ziehen), drehen, Kontrast wählen. */
export function ImageEditor({ source, onBack, onAnalyze, analyzeLabel }: Props) {
  const [canvas, setCanvas] = useState(source);
  const [initial] = useState(() => detectSheet(source));
  const [quad, setQuad] = useState<Quad>(initial ?? fullQuad(source.width, source.height));
  const [detectInfo, setDetectInfo] = useState<string>(
    initial ? "Blatt automatisch erkannt – Ecken bei Bedarf nachziehen." : "Blatt nicht sicher erkannt – Ecken auf die Blattecken ziehen.",
  );
  const [mode, setMode] = useState<EnhanceMode>("scan");
  const [dragging, setDragging] = useState<number | null>(null);
  const [preview, setPreview] = useState<string>("");
  const [mobileTab, setMobileTab] = useState<"crop" | "preview">("crop");
  const [busy, setBusy] = useState(false);
  const svgRef = useRef<SVGSVGElement>(null);
  const loupeRef = useRef<HTMLCanvasElement>(null);
  const [handleR, setHandleR] = useState(16);

  const small = useMemo(() => scaleCanvas(canvas, PREVIEW_DIM), [canvas]);
  const displayUrl = useMemo(() => small.toDataURL("image/jpeg", 0.85), [small]);
  const factor = small.width / canvas.width;

  // Griffgröße in Bildkoordinaten an die Anzeigegröße anpassen
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const ro = new ResizeObserver(() => {
      const w = svg.getBoundingClientRect().width || 1;
      setHandleR((16 * canvas.width) / w);
    });
    ro.observe(svg);
    return () => ro.disconnect();
  }, [canvas]);

  // Vorschau neu berechnen (verzögert, nicht während des Ziehens)
  useEffect(() => {
    if (dragging !== null) return;
    const t = setTimeout(() => {
      const q = quad.map((p) => ({ x: p.x * factor, y: p.y * factor })) as Quad;
      const out = enhance(warpQuad(small, q, 1100), mode);
      setPreview(out.toDataURL("image/jpeg", 0.85));
    }, 120);
    return () => clearTimeout(t);
  }, [quad, mode, small, factor, dragging]);

  const toImage = useCallback(
    (clientX: number, clientY: number): Pt => {
      const rect = svgRef.current!.getBoundingClientRect();
      return {
        x: Math.min(canvas.width, Math.max(0, ((clientX - rect.left) / rect.width) * canvas.width)),
        y: Math.min(canvas.height, Math.max(0, ((clientY - rect.top) / rect.height) * canvas.height)),
      };
    },
    [canvas],
  );

  const drawLoupe = useCallback(
    (p: Pt) => {
      const c = loupeRef.current;
      if (!c) return;
      const ctx = c.getContext("2d")!;
      const zoom = 3;
      const size = c.width;
      const srcSize = size / zoom / factor;
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, size, size);
      ctx.drawImage(
        small,
        (p.x - srcSize / 2) * factor,
        (p.y - srcSize / 2) * factor,
        srcSize * factor,
        srcSize * factor,
        0,
        0,
        size,
        size,
      );
      ctx.strokeStyle = "#f59e0b";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(size / 2, 0);
      ctx.lineTo(size / 2, size);
      ctx.moveTo(0, size / 2);
      ctx.lineTo(size, size / 2);
      ctx.stroke();
    },
    [small, factor],
  );

  const onPointerDown = (i: number) => (e: React.PointerEvent) => {
    e.preventDefault();
    (e.target as Element).setPointerCapture(e.pointerId);
    setDragging(i);
    drawLoupe(quad[i]);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (dragging === null) return;
    const p = toImage(e.clientX, e.clientY);
    setQuad((q) => {
      const next = [...q] as Quad;
      next[dragging] = p;
      return next;
    });
    drawLoupe(p);
  };
  const onPointerUp = () => setDragging(null);

  // Ecken per Tastatur verschieben (Barrierefreiheit, Feinjustage am PC)
  const onHandleKey = (i: number) => (e: React.KeyboardEvent) => {
    const step = (e.shiftKey ? 20 : 4) / factor;
    const d: Record<string, Pt> = { ArrowLeft: { x: -step, y: 0 }, ArrowRight: { x: step, y: 0 }, ArrowUp: { x: 0, y: -step }, ArrowDown: { x: 0, y: step } };
    const m = d[e.key];
    if (!m) return;
    e.preventDefault();
    setQuad((q) => {
      const next = [...q] as Quad;
      next[i] = {
        x: Math.min(canvas.width, Math.max(0, q[i].x + m.x)),
        y: Math.min(canvas.height, Math.max(0, q[i].y + m.y)),
      };
      return next;
    });
  };

  const rotate = (dir: 90 | -90) => {
    const rotated = rotateCanvas(canvas, dir);
    setQuad((q) => rotateQuad(q, canvas.width, canvas.height, dir));
    setCanvas(rotated);
  };

  const autoDetect = () => {
    const q = detectSheet(canvas);
    if (q) {
      setQuad(q);
      setDetectInfo("Blatt automatisch erkannt – Ecken bei Bedarf nachziehen.");
    } else {
      setDetectInfo("Kein Blatt gefunden – Ecken bitte von Hand setzen.");
    }
  };

  const analyze = () => {
    setBusy(true);
    // Rechenintensiv: erst Spinner zeichnen lassen
    setTimeout(() => {
      try {
        onAnalyze(enhance(warpQuad(canvas, quad, MAX_ANALYSIS_DIM), mode));
      } finally {
        setBusy(false);
      }
    }, 30);
  };

  const loupeLeft = dragging !== null && quad[dragging].x > canvas.width / 2;
  const points = quad.map((p) => `${p.x},${p.y}`).join(" ");

  return (
    <div className="mx-auto max-w-7xl px-3 py-3 pb-28">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h1 className="mr-auto text-lg font-bold">Zuschneiden &amp; ausrichten</h1>
        <button type="button" className="btn" onClick={() => rotate(-90)} title="90° nach links drehen">
          ⟲ 90°
        </button>
        <button type="button" className="btn" onClick={() => rotate(90)} title="90° nach rechts drehen">
          ⟳ 90°
        </button>
        <button type="button" className="btn" onClick={autoDetect}>
          Blatt erkennen
        </button>
        <button
          type="button"
          className="btn"
          onClick={() => {
            setQuad(fullQuad(canvas.width, canvas.height));
            setDetectInfo("Ganzes Bild ausgewählt.");
          }}
        >
          Ganzes Bild
        </button>
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-2" role="radiogroup" aria-label="Bildverbesserung">
        <span className="label mb-0 mr-1">Kontrast</span>
        {(Object.keys(ENHANCE_LABELS) as EnhanceMode[]).map((m) => (
          <button
            key={m}
            type="button"
            role="radio"
            aria-checked={mode === m}
            className={`chip ${mode === m ? "chip-active" : ""}`}
            onClick={() => setMode(m)}
            title={ENHANCE_LABELS[m].hint}
          >
            {ENHANCE_LABELS[m].label}
          </button>
        ))}
        <span className="text-xs text-slate-500">{ENHANCE_LABELS[mode].hint}</span>
      </div>

      <div className="mb-2 flex gap-2 lg:hidden">
        <button type="button" className={`chip ${mobileTab === "crop" ? "chip-active" : ""}`} onClick={() => setMobileTab("crop")}>
          Ecken setzen
        </button>
        <button type="button" className={`chip ${mobileTab === "preview" ? "chip-active" : ""}`} onClick={() => setMobileTab("preview")}>
          Vorschau
        </button>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className={mobileTab === "crop" ? "" : "hidden lg:block"}>
          <p className="mb-1.5 text-sm text-slate-600">{detectInfo}</p>
          <div className="relative overflow-hidden rounded-lg border border-slate-300 bg-slate-800 select-none">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={displayUrl} alt="Foto der Zeichnung" className="block h-auto w-full" draggable={false} />
            <svg
              ref={svgRef}
              viewBox={`0 0 ${canvas.width} ${canvas.height}`}
              preserveAspectRatio="none"
              className="absolute inset-0 h-full w-full touch-none"
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
            >
              <path
                d={`M0,0 H${canvas.width} V${canvas.height} H0 Z M${points.split(" ").join(" L")} Z`}
                fill="rgba(15,23,42,0.55)"
                fillRule="evenodd"
              />
              <polygon points={points} fill="none" stroke="#f59e0b" strokeWidth={handleR / 5} />
              {quad.map((p, i) => (
                <g key={i}>
                  <circle
                    cx={p.x}
                    cy={p.y}
                    r={handleR * 1.9}
                    fill="transparent"
                    onPointerDown={onPointerDown(i)}
                    className="cursor-grab"
                  />
                  <circle
                    cx={p.x}
                    cy={p.y}
                    r={handleR}
                    fill={dragging === i ? "#f59e0b" : "rgba(245,158,11,0.35)"}
                    stroke="#fff"
                    strokeWidth={handleR / 5}
                    tabIndex={0}
                    role="slider"
                    aria-label={`Ecke ${CORNER_NAMES[i]} (Pfeiltasten verschieben)`}
                    aria-valuetext={`${Math.round(p.x)}, ${Math.round(p.y)}`}
                    onPointerDown={onPointerDown(i)}
                    onKeyDown={onHandleKey(i)}
                    className="cursor-grab outline-none focus:stroke-amber-300"
                  />
                </g>
              ))}
            </svg>
            <canvas
              ref={loupeRef}
              width={150}
              height={150}
              className={`pointer-events-none absolute top-2 h-[150px] w-[150px] rounded-full border-4 border-amber-400 shadow-lg ${
                dragging === null ? "hidden" : ""
              } ${loupeLeft ? "left-2" : "right-2"}`}
            />
          </div>
        </section>

        <section className={mobileTab === "preview" ? "" : "hidden lg:block"}>
          <p className="mb-1.5 text-sm text-slate-600">Vorschau – so geht das Bild an die Auswertung.</p>
          <div className="flex min-h-48 items-center justify-center overflow-hidden rounded-lg border border-slate-300 bg-white">
            {preview ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={preview} alt="Aufbereitete Zeichnung" className="block h-auto w-full" />
            ) : (
              <span className="text-sm text-slate-500">Vorschau wird berechnet …</span>
            )}
          </div>
        </section>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-300 bg-white/95 px-3 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
          <button type="button" className="btn" onClick={onBack} disabled={busy}>
            ← Anderes Foto
          </button>
          <button type="button" className="btn btn-signal min-h-12 px-6 text-base font-bold" onClick={analyze} disabled={busy}>
            {busy ? "Bild wird aufbereitet …" : `${analyzeLabel} →`}
          </button>
        </div>
      </div>
    </div>
  );
}
