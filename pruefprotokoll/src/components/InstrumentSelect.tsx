"use client";

import { INSTRUMENT_GROUPS, instrumentName, PRIORITY_INSTRUMENT_IDS } from "@/lib/instruments";
import type { Instrument, InstrumentRecommendation } from "@/lib/types";

const ADD = "__add__";

interface Props {
  id: string;
  value: string | null;
  manual: boolean;
  recommendation: InstrumentRecommendation;
  instruments: Instrument[];
  onChange: (id: string | null) => void;
  onReset: () => void;
  onAddCustom: () => void;
}

/** Messmittel-Dropdown mit Regel-Hinweis, „Vorschlag übernehmen“ und „Eigenes hinzufügen“. */
export function InstrumentSelect({ id, value, manual, recommendation, instruments, onChange, onReset, onAddCustom }: Props) {
  const known = !value || instruments.some((i) => i.id === value);
  const priority = PRIORITY_INSTRUMENT_IDS.map((pid) => instruments.find((i) => i.id === pid)).filter((i): i is Instrument => !!i);
  const differs = manual && value !== recommendation.instrumentId;

  return (
    <div>
      <select
        id={id}
        aria-label="Messmittel"
        className={`input pr-7 text-sm ${!value ? "text-slate-500" : ""}`}
        value={value ?? ""}
        onChange={(e) => {
          if (e.target.value === ADD) onAddCustom();
          else onChange(e.target.value || null);
        }}
      >
        <option value="">– Bitte wählen –</option>
        {!known && value && <option value={value}>{value}</option>}
        {priority.length > 0 && (
          <optgroup label="Häufig verwendet">
            {priority.map((i) => (
              <option key={i.id} value={i.id}>
                {i.id === recommendation.instrumentId ? "★ " : ""}
                {i.name}
              </option>
            ))}
          </optgroup>
        )}
        {INSTRUMENT_GROUPS.map((g) => {
          const list = instruments.filter((i) => i.group === g && !PRIORITY_INSTRUMENT_IDS.includes(i.id));
          if (!list.length) return null;
          return (
            <optgroup key={g} label={g}>
              {list.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.id === recommendation.instrumentId ? "★ " : ""}
                  {i.name}
                </option>
              ))}
            </optgroup>
          );
        })}
        <option value={ADD}>＋ Eigenes Messmittel hinzufügen …</option>
      </select>
      <div className="mt-1 text-xs leading-snug text-slate-500">
        {differs ? (
          <>
            Eigene Wahl
            {recommendation.instrumentId && (
              <>
                {" · Vorschlag: "}
                <button type="button" className="font-medium text-amber-700 underline underline-offset-2" onClick={onReset}>
                  {instrumentName(recommendation.instrumentId, instruments)} ↺
                </button>
              </>
            )}
          </>
        ) : (
          <span className={!recommendation.instrumentId ? "text-orange-700" : ""}>{recommendation.hint}</span>
        )}
      </div>
    </div>
  );
}
