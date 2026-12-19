/**
 * Unterverzeichnis, unter dem die App ausgeliefert wird (z. B. "/Daten-bertragung-CNC" auf
 * GitHub Pages). Leer bei eigenem Server, lokal und in der Desktop-EXE.
 * Wird beim Build über NEXT_PUBLIC_BASE_PATH gesetzt.
 */
export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

/** Macht aus "/icons/x.png" die richtige Adresse für den aktuellen Ort der App. */
export const assetUrl = (path: string) => BASE_PATH + path;
