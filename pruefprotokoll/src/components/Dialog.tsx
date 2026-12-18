"use client";

import { useEffect, useRef, type ReactNode } from "react";

interface Props {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}

/** Modales Fenster auf Basis von <dialog> (Esc schließt, Fokus bleibt im Dialog). */
export function Dialog({ open, onClose, title, children, footer, wide }: Props) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose(); // Klick auf den Hintergrund
      }}
      className={`m-auto max-h-[92dvh] w-[calc(100%-1.5rem)] overflow-hidden rounded-xl border border-slate-300 bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-900/50 print:hidden ${
        wide ? "max-w-4xl" : "max-w-lg"
      }`}
    >
      {open && (
        <div className="flex max-h-[92dvh] flex-col">
          <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-2.5">
            <h2 className="text-base font-bold">{title}</h2>
            <button type="button" className="btn btn-ghost min-h-9 px-2" onClick={onClose} aria-label="Schließen">
              ✕
            </button>
          </div>
          <div className="overflow-y-auto px-4 py-4">{children}</div>
          {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-slate-200 bg-slate-50 px-4 py-3">{footer}</div>}
        </div>
      )}
    </dialog>
  );
}

interface PromptProps {
  open: boolean;
  title: string;
  label: string;
  placeholder?: string;
  confirmLabel?: string;
  onConfirm: (value: string) => void;
  onCancel: () => void;
}

/** Kleiner Eingabedialog (Ersatz für window.prompt). */
export function PromptDialog({ open, title, label, placeholder, confirmLabel = "Übernehmen", onConfirm, onCancel }: PromptProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (open) setTimeout(() => inputRef.current?.focus(), 30);
  }, [open]);
  const submit = () => {
    const v = inputRef.current?.value.trim() ?? "";
    if (v) onConfirm(v);
  };
  return (
    <Dialog
      open={open}
      onClose={onCancel}
      title={title}
      footer={
        <>
          <button type="button" className="btn" onClick={onCancel}>
            Abbrechen
          </button>
          <button type="button" className="btn btn-primary" onClick={submit}>
            {confirmLabel}
          </button>
        </>
      }
    >
      <label className="label" htmlFor="prompt-input">
        {label}
      </label>
      <input
        id="prompt-input"
        ref={inputRef}
        className="input"
        placeholder={placeholder}
        onKeyDown={(e) => {
          if (e.key === "Enter") submit();
        }}
      />
    </Dialog>
  );
}
