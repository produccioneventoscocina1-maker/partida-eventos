// MESAS: convierte las líneas de una orden de servicio en platos de una mesa.
// No inventa nada: lo que no reconoce queda sin vincular y se avisa en «Pendientes».
import type { Categoria, Elaboracion } from "./mesasCalculo";

export interface PlatoBorrador { categoria: Categoria; texto: string; cantidad: number | null; elaboracion_id: string | null }

export const norm = (s: string): string =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** Busca la elaboración del catálogo cuyo alias aparece en el texto (gana el alias más largo; solo de la misma categoría). */
export function buscarElaboracion(texto: string, categoria: Categoria, elaboraciones: Elaboracion[]): Elaboracion | null {
  const t = norm(texto);
  let mejor: { e: Elaboracion; largo: number } | null = null;
  for (const e of elaboraciones) {
    if (e.categoria !== categoria) continue;
    for (const a of [e.nombre, ...e.alias]) {
      const n = norm(a);
      if (n && t.includes(n) && (!mejor || n.length > mejor.largo)) mejor = { e, largo: n.length };
    }
  }
  return mejor?.e ?? null;
}

function categoriaDe(seccion: string): Categoria | null {
  const s = norm(seccion);
  if (s.startsWith("entrante")) return "entrante";
  if (s.startsWith("principal") || s.startsWith("plato principal")) return "principal";
  if (s.startsWith("postre")) return "postre";
  if (s.includes("cocktail") || s.includes("coctel") || s.includes("cocktel")) return "coctel";
  return null;
}

/** `lineas` son las `descripcion` de servicio_lineas: «SECCION: texto» o solo «texto». */
export function interpretarLineas(lineas: string[], infantil: boolean, elaboraciones: Elaboracion[]): PlatoBorrador[] {
  const out: PlatoBorrador[] = [];
  let actual: Categoria = "coctel";
  for (const bruta of lineas) {
    let texto = bruta.trim();
    if (!texto) continue;
    const m = texto.match(/^([A-ZÁÉÍÓÚÑ ]{4,30}):\s*(.+)$/);
    if (m) {
      const c = categoriaDe(m[1]);
      if (c) { actual = c; texto = m[2].trim(); }
    } else {
      // Línea que solo anuncia el bloque («COCKTAIL DE BIENVENIDA»).
      const c = categoriaDe(texto);
      if (c && texto.length < 40 && texto === texto.toUpperCase()) { actual = c; continue; }
    }
    let cantidad: number | null = null;
    const q = texto.match(/^(\d{1,3})\s*[xX×]\s+(.+)$/);
    if (q) { cantidad = Number(q[1]); texto = q[2].trim(); }
    const categoria: Categoria = infantil ? "infantil" : actual;
    const e = buscarElaboracion(texto, categoria, elaboraciones);
    out.push({ categoria, texto, cantidad, elaboracion_id: e?.id ?? null });
  }
  return out;
}

export const esMenuInfantil = (menuTexto: string | null): boolean => !!menuTexto && /infantil|ni[ñn]os/i.test(menuTexto);
