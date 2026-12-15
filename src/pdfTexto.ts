// Saca las líneas de texto de un PDF (en el navegador, sin enviar nada a ningún servidor).
import type { PDFDocumentProxy } from "pdfjs-dist";

interface Trozo { x: number; y: number; w: number; t: string }

/** Reconstruye las líneas de cada página agrupando los trozos de texto por altura. */
export async function lineasDePdf(pdf: PDFDocumentProxy): Promise<string[]> {
  const lineas: string[] = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    const pagina = await pdf.getPage(n);
    const contenido = await pagina.getTextContent();
    const trozos: Trozo[] = [];
    for (const it of contenido.items as any[]) {
      if (typeof it.str !== "string" || !it.str.trim()) continue;
      trozos.push({ x: it.transform[4], y: it.transform[5], w: it.width ?? 0, t: it.str });
    }
    // de arriba abajo; dentro de una línea, de izquierda a derecha
    trozos.sort((a, b) => (Math.abs(a.y - b.y) > 2.5 ? b.y - a.y : a.x - b.x));
    let actual: Trozo[] = [];
    const volcar = () => {
      if (!actual.length) return;
      actual.sort((a, b) => a.x - b.x);
      let texto = "";
      let finPrevio = -1e9;
      for (const t of actual) {
        if (texto && t.x - finPrevio > 1.2 && !texto.endsWith(" ") && !t.t.startsWith(" ")) texto += " ";
        texto += t.t;
        finPrevio = t.x + t.w;
      }
      lineas.push(texto.replace(/\s+/g, " ").trim());
      actual = [];
    };
    let yLinea = NaN;
    for (const t of trozos) {
      if (actual.length && Math.abs(t.y - yLinea) > 2.5) volcar();
      if (!actual.length) yLinea = t.y;
      actual.push(t);
    }
    volcar();
  }
  return lineas;
}
