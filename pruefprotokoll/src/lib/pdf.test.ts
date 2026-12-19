import { describe, expect, it } from "vitest";
import { newProtocol } from "./protocol";
import { pdfFileName, pdfText } from "./pdf";

describe("PDF-Hilfsfunktionen", () => {
  it("ersetzt Symbole, die in der Schrift fehlen, durch Kürzel", () => {
    expect(pdfText("⌖ 0,1 A")).toBe("Pos. 0,1 A");
    expect(pdfText("⊥ 0,02 A")).toBe("⊥ 0,02 A");
    expect(pdfText("Ø 18 h11")).toBe("Ø 18 h11");
  });

  it("bildet einen sicheren Dateinamen", () => {
    const p = newProtocol("Prüfer");
    p.header.drawingNumber = "307/400";
    p.header.drawingTitle = "Ventil für Ø18";
    const name = pdfFileName(p);
    expect(name).toMatch(/^Pruefprotokoll_[A-Za-z0-9._-]+\.pdf$/);
    expect(name).toContain("307_400");
    expect(pdfFileName(newProtocol(""))).toBe("Pruefprotokoll_neu.pdf");
  });
});
