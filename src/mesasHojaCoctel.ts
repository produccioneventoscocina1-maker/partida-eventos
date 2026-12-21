// MESAS: modelo y Excel de la hoja de producción del cóctel (mismo formato que «Menú de Navidad 2026 I / II / III»).
import type { MenuCoctel, Mesa } from "./mesasCalculo";
import { rango, type CeldaE, type HojaEstilada } from "./mesasExcel";

export const redondea = (n: number) => Math.round(n * 100) / 100;
export const POR_HOJA = 4;


export interface FilaHoja {
  grupo: string; filasGrupo: number; esPrimera: boolean; nombre: string;
  gr: number | null; ud: number | null; nota?: string;
  /** PAX de cada mesa de la hoja (null si el bloque está libre). */
  pax: (number | null)[];
}

/** Filas de la hoja: una por componente de cada referencia, en el orden de la hoja. */
export function filasDeHoja(menu: MenuCoctel, mesas: Mesa[]): FilaHoja[] {
  const out: FilaHoja[] = [];
  for (const r of menu.referencias) {
    const comps = r.componentes.length ? r.componentes : [{ nombre: r.titulo, por_persona: 0, unidad: "g" as const, nota: "Sin cantidades por persona: falta su hoja de producción" }];
    comps.forEach((c, i) => out.push({
      grupo: r.titulo, filasGrupo: comps.length, esPrimera: i === 0, nombre: c.nombre,
      gr: c.por_persona && c.unidad !== "ud" ? c.por_persona : null,
      ud: c.por_persona && c.unidad === "ud" ? c.por_persona : null,
      nota: c.nota,
      pax: Array.from({ length: POR_HOJA }, (_, k) => (mesas[k] ? r.pax.get(mesas[k].id)?.final ?? null : null)),
    }));
  }
  return out;
}

export const trocear = (m: Mesa[]): Mesa[][] => { const o: Mesa[][] = []; for (let i = 0; i < m.length; i += POR_HOJA) o.push(m.slice(i, i + POR_HOJA)); return o; };
const colL = (i: number) => String.fromCharCode(65 + i);

/** Una hoja de Excel por cada grupo de hasta 4 mesas con el mismo cóctel. */
export function hojasExcelCoctel(menus: MenuCoctel[], fechaTxt: string): HojaEstilada[] {
  const hojas: HojaEstilada[] = [];
  let n = 0;
  for (const menu of menus) {
    for (const [pagina, mesas] of trocear(menu.mesas).entries()) {
      n++;
      const filas = filasDeHoja(menu, mesas);
      const celdas: Record<string, CeldaE> = {};
      const combinadas: string[] = [];
      const altos: Record<number, number> = { 1: 15, 2: 48 };
      // cabecera (igual que la hoja original)
      rango(celdas, "A1:D1", "cab", "SEMANA"); combinadas.push("A1:D1");
      rango(celdas, "A2:D2", "cab", "Evento"); combinadas.push("A2:D2");
      rango(celdas, "M1:M3", "grande", "TOTAL"); combinadas.push("M1:M3");
      rango(celdas, "A3:B3", "cab", "Cóctel de bienvenida"); combinadas.push("A3:B3");
      celdas.C3 = { v: "GRS", est: "cab" }; celdas.D3 = { v: "UND", est: "cab" };
      for (let k = 0; k < POR_HOJA; k++) {
        const a = colL(4 + 2 * k), b = colL(5 + 2 * k), m = mesas[k];
        celdas[`${a}3`] = { v: "PAX", est: "cab" }; celdas[`${b}3`] = { v: "TOTAL", est: "cab" };
        if (k < 3) {
          rango(celdas, `${a}1:${b}1`, "cabPeq", m ? fechaTxt : null); combinadas.push(`${a}1:${b}1`);
          rango(celdas, `${a}2:${b}2`, "cabPeq", m?.nombre ?? null, 9); combinadas.push(`${a}2:${b}2`);
        } else {
          rango(celdas, `${a}1:${b}2`, "cabPeq", m ? `${fechaTxt}\n${m.nombre}` : null, 9); combinadas.push(`${a}1:${b}2`);
        }
      }
      // referencias
      let fila = 4;
      const grupos = new Map<string, FilaHoja[]>();
      for (const f of filas) (grupos.get(f.grupo) ?? grupos.set(f.grupo, []).get(f.grupo)!).push(f);
      for (const [titulo, fs] of grupos) {
        const ini = fila;
        fs.forEach((f) => {
          const unico = fs.length === 1;
          const unidad = f.gr !== null ? "C" : "D";
          const cant = f.gr ?? f.ud ?? 0;
          if (unico) { rango(celdas, `A${fila}:B${fila}`, "texto", f.nombre); combinadas.push(`A${fila}:B${fila}`); }
          else celdas[`B${fila}`] = { v: f.nombre, est: "texto" };
          celdas[`C${fila}`] = { v: f.gr, est: "num" }; celdas[`D${fila}`] = { v: f.ud, est: "num" };
          const totales: string[] = [];
          for (let k = 0; k < POR_HOJA; k++) {
            const a = colL(4 + 2 * k), b = colL(5 + 2 * k);
            celdas[`${a}${fila}`] = { v: f.pax[k], est: "num" };
            celdas[`${b}${fila}`] = { f: `${a}${fila}*${unidad}${fila}`, v: redondea((f.pax[k] ?? 0) * cant), est: "num" };
            totales.push(`${b}${fila}`);
          }
          celdas[`M${fila}`] = { f: totales.join("+"), v: redondea(f.pax.reduce<number>((s, p) => s + (p ?? 0) * cant, 0)), est: "num" };
          fila++;
        });
        if (fs.length > 1) {
          const alto = fs.length * 15;
          const tam = Math.max(7, Math.min(11, Math.floor((alto * 2) / (titulo.length * 0.5))));
          rango(celdas, `A${ini}:A${fila - 1}`, "grupo", titulo, tam); combinadas.push(`A${ini}:A${fila - 1}`);
        }
      }
      // margen de seguridad de cada mesa (siempre a la vista)
      fila++;
      const paxDe = (k: number) => (mesas[k] ? menu.referencias.find((r) => r.pax.has(mesas[k].id))?.pax.get(mesas[k].id) : undefined);
      const lineas: [string, (k: number) => string | number | null][] = [
        ["Comensales originales (pedido del cóctel)", (k) => (mesas[k] ? paxDe(k)?.original ?? null : null)],
        ["% de seguridad", (k) => (mesas[k] ? `${paxDe(k)?.pct ?? 0} %` : null)],
        ["Extra por seguridad", (k) => (mesas[k] ? paxDe(k)?.extra ?? null : null)],
        ["PAX final (con margen)", (k) => (mesas[k] ? paxDe(k)?.final ?? null : null)],
      ];
      for (const [texto, valor] of lineas) {
        rango(celdas, `A${fila}:D${fila}`, "texto", texto); combinadas.push(`A${fila}:D${fila}`);
        for (let k = 0; k < POR_HOJA; k++) { const a = colL(4 + 2 * k), b = colL(5 + 2 * k); rango(celdas, `${a}${fila}:${b}${fila}`, "num", valor(k)); combinadas.push(`${a}${fila}:${b}${fila}`); }
        fila++;
      }
      const nombreHoja = (menu.menu ?? "Cóctel de bienvenida") + (menus.filter((x) => x.menu === menu.menu).length > 1 || pagina > 0 ? ` (${n})` : "");
      hojas.push({ nombre: nombreHoja, celdas, combinadas, altos, anchos: [9.33, 30.44, 8.22, 8.22, 6.55, 9.44, 6.55, 9.44, 6.44, 9.44, 6.55, 9.44, 11.55] });
    }
  }
  return hojas;
}

