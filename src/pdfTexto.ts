// Saca las líneas de texto de un PDF (en el navegador, sin enviar nada a ningún servidor).
import type { PDFDocumentProxy } from "pdfjs-dist";

interface Trozo { x: number; y: number; w: number; t: string }

// Medidas de la sección "Food" de la ODS (en puntos desde el borde izquierdo).
const X_BEBIDAS = 300; // desde aquí es la columna "Beverage Service"
const X_PLATOS = 50; // por debajo: sala y nombre del menú; desde aquí: platos

const RE_CABECERA_COMIDA = /^Food( Beverage Service)?$/;
const RE_FIN_COMIDA = /^(Beverage Service|Audio \/ Video|General Notes|Accommodations Notes|Reservation Notes|Billing Instruction)/;
const RE_SALA_HORA = /^(.*\S)\s+(\d{2}:\d{2}\s*-\s*\d{2}:\d{2})$/;
/** Membrete y pie de cada página: no aportan nada y se colaban como platos. */
const RE_MEMBRETE = /^(H\. Novotel|C\/ O'Donnell|M , Madrid Spain|34 91 221 40 60|Customer Initials|Date Last Printed)/;
const RE_NUM_PAGINA = /^\d+\/\d+$/;

function unir(trozos: Trozo[]): string {
  let texto = "";
  let finPrevio = -1e9;
  for (const t of trozos) {
    if (texto && t.x - finPrevio > 1.2 && !texto.endsWith(" ") && !t.t.startsWith(" ")) texto += " ";
    texto += t.t;
    finPrevio = t.x + t.w;
  }
  return texto.replace(/\s+/g, " ").trim();
}

/**
 * Reconstruye las líneas de cada página agrupando los trozos de texto por altura.
 * En la sección de comida separa las dos columnas (comida y bebidas) y entrega cada
 * menú como lo espera el lector: sala, "pax nombre del menú", horario y platos.
 */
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

    const filas: Trozo[][] = [];
    let yFila = NaN;
    for (const t of trozos) {
      if (!filas.length || Math.abs(t.y - yFila) > 2.5) {
        filas.push([]);
        yFila = t.y;
      }
      filas[filas.length - 1].push(t);
    }

    let comida = false;
    let menu: { sala: string; hora: string; nombre: string[] } | null = null;
    const cerrarMenu = () => {
      if (!menu) return;
      lineas.push(menu.sala);
      if (menu.nombre.length) lineas.push(menu.nombre.join(" "));
      lineas.push(menu.hora);
      menu = null;
    };

    for (const fila of filas) {
      fila.sort((a, b) => a.x - b.x);
      const texto = unir(fila);
      if (RE_MEMBRETE.test(texto) || fila.some((t) => RE_NUM_PAGINA.test(t.t.trim()))) continue;

      if (RE_CABECERA_COMIDA.test(texto)) {
        cerrarMenu();
        comida = true;
        lineas.push("Food");
        continue;
      }
      if (!comida || RE_FIN_COMIDA.test(texto)) {
        cerrarMenu();
        comida = false;
        lineas.push(texto);
        continue;
      }

      const izquierda = fila.filter((t) => t.x < X_BEBIDAS);
      if (!izquierda.length) continue; // solo bebidas
      const linea = unir(izquierda);
      const sinSangria = izquierda[0].x < X_PLATOS;
      const inicio = sinSangria ? linea.match(RE_SALA_HORA) : null;
      if (inicio) {
        cerrarMenu();
        menu = { sala: inicio[1], hora: inicio[2], nombre: [] };
      } else if (menu && sinSangria) {
        menu.nombre.push(linea);
      } else {
        cerrarMenu();
        lineas.push(linea);
      }
    }
    cerrarMenu();
  }
  return lineas;
}
