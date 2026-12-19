import type { Instrument } from "./types";

/**
 * Standard-Messmittel. Die IDs werden in den Regeln (measuringRules.ts) und in
 * gespeicherten Protokollen verwendet – IDs daher nicht umbenennen.
 * Eigene Messmittel legt der Prüfer in der App an (localStorage).
 */
export const STANDARD_INSTRUMENTS: Instrument[] = [
  { id: "messschieber", name: "Messschieber (Schieblehre)", group: "Längenmessung" },
  { id: "tiefenmessschieber", name: "Tiefenmessschieber", group: "Längenmessung" },
  { id: "buegelmessschraube", name: "Bügelmessschraube außen", group: "Längenmessung" },
  { id: "tiefenmessschraube", name: "Tiefenmessschraube", group: "Längenmessung" },
  { id: "hoehenmessgeraet", name: "Höhenmessgerät", group: "Längenmessung" },
  { id: "feinzeiger_rachenlehre", name: "Feinzeiger-Rachenlehre", group: "Längenmessung" },
  { id: "grenzrachenlehre", name: "Grenzrachenlehre", group: "Längenmessung" },

  { id: "innenmessschraube", name: "Innenmessschraube", group: "Bohrung/Innen" },
  { id: "innen_2punkt", name: "2-Punkt-Innenmessgerät (Feinzeiger)", group: "Bohrung/Innen" },
  { id: "innen_3punkt", name: "3-Punkt-Innenmessgerät", group: "Bohrung/Innen" },
  { id: "innenmessuhr", name: "Innenmessuhr", group: "Bohrung/Innen" },
  { id: "grenzlehrdorn", name: "Lehrdorn (Grenzlehrdorn)", group: "Bohrung/Innen" },
  { id: "messstifte", name: "Messstifte / Lehrstifte", group: "Bohrung/Innen" },

  { id: "gewindelehrdorn", name: "Gewindelehrdorn", group: "Gewinde" },
  { id: "gewindelehrring", name: "Gewindelehrring", group: "Gewinde" },
  { id: "gewindemessschraube", name: "Gewindemessschraube / 3-Draht", group: "Gewinde" },

  { id: "messuhr_stativ", name: "Messuhr mit Stativ", group: "Form/Lage" },
  { id: "fuehlhebel", name: "Fühlhebelmessgerät (Feinzeiger)", group: "Form/Lage" },
  { id: "taster_3d", name: "3D-Taster", group: "Form/Lage" },
  { id: "kmg", name: "Koordinatenmessgerät (KMG)", group: "Form/Lage" },
  { id: "formmessgeraet", name: "Formmessgerät", group: "Form/Lage" },

  { id: "winkelmesser", name: "Universalwinkelmesser", group: "Winkel/Radius/Optik" },
  { id: "sinuslineal", name: "Sinuslineal + Messuhr", group: "Winkel/Radius/Optik" },
  { id: "radiuslehre", name: "Radiuslehre", group: "Winkel/Radius/Optik" },
  { id: "profilprojektor", name: "Profilprojektor / optisch", group: "Winkel/Radius/Optik" },
  { id: "messmikroskop", name: "Messmikroskop", group: "Winkel/Radius/Optik" },
  { id: "keyence", name: "Keyence (Messsystem)", group: "Winkel/Radius/Optik" },

  { id: "rauheit", name: "Rauheitsmessgerät (Tastschnitt)", group: "Oberfläche/Sicht" },
  { id: "rauheit_vergleich", name: "Rauheitsvergleichsmuster", group: "Oberfläche/Sicht" },
  { id: "schichtdicke", name: "Schichtdickenmessgerät", group: "Oberfläche/Sicht" },
  { id: "sichtpruefung", name: "Sichtprüfung", group: "Oberfläche/Sicht" },
  { id: "vergleichsmuster", name: "Vergleichsmuster", group: "Oberfläche/Sicht" },
];

/**
 * Diese Messmittel stehen in der Auswahl immer ganz oben (in dieser Reihenfolge),
 * danach folgen die Gruppen. Reihenfolge hier ändern, um die Liste anzupassen.
 */
export const PRIORITY_INSTRUMENT_IDS = [
  "messschieber",
  "buegelmessschraube",
  "messuhr_stativ",
  "innenmessuhr",
  "gewindelehrdorn",
  "gewindelehrring",
  "grenzlehrdorn",
  "keyence",
];

export const INSTRUMENT_GROUPS: Instrument["group"][] = [
  "Längenmessung",
  "Bohrung/Innen",
  "Gewinde",
  "Form/Lage",
  "Winkel/Radius/Optik",
  "Oberfläche/Sicht",
  "Eigene",
];

export function instrumentName(id: string | null, all: Instrument[]): string {
  if (!id) return "";
  return all.find((i) => i.id === id)?.name ?? id;
}

/** ID für ein eigenes Messmittel aus dem Namen. */
export function customInstrumentId(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ß/g, "ss")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");
  return `eigen_${slug || Date.now().toString(36)}`;
}
