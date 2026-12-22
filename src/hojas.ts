// Cálculo de cantidades y relleno de las plantillas Excel oficiales.
// El Excel se rellena editando directamente su XML, para no perder ni un detalle de formato.
import JSZip from "jszip";

export interface LineaMenu {
  id: string;
  fila: number; // fila de la plantilla
  grupo: string | null;
  componente: string;
  unidad: string;
  cantidad: number; // por pax (g o ud)
  porcentaje: number;
  divisor: number;
}

/** cantidad = pax x cantidad por pax x porcentaje / divisor (igual que las fórmulas del Excel) */
export function calcular(pax: number, l: { cantidad: number; porcentaje: number; divisor: number }): number {
  return Math.round(((pax * l.cantidad * l.porcentaje) / l.divisor) * 1e6) / 1e6;
}

export interface ColumnaServicio {
  fecha: string; // AAAA-MM-DD
  horaInicio: string;
  evento: string;
  pax: number;
  /** cantidad final de cada fila de la plantilla (la calculada, o la ajustada a mano) */
  finales: Record<number, number>;
  calculadas: Record<number, number>;
}

const COL_PAX = ["E", "G", "I", "K"];
const COL_TOTAL = ["F", "H", "J", "L"];

function esc(t: string) {
  return t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function celda(xml: string, ref: string, fn: (attrs: string, inner: string) => string): string {
  const re = new RegExp(`<c r="${ref}"([^>]*?)(?:/>|>([\\s\\S]*?)</c>)`);
  const m = xml.match(re);
  if (!m) return xml;
  return xml.replace(re, () => fn(m[1] ?? "", m[2] ?? ""));
}
const sinTipo = (a: string) => a.replace(/\s+t="[^"]*"/, "");
const num = (n: number) => String(Math.round(n * 1e6) / 1e6);

function ponerTexto(xml: string, ref: string, texto: string) {
  return celda(xml, ref, (a) => `<c r="${ref}"${sinTipo(a)} t="inlineStr"><is><t xml:space="preserve">${esc(texto)}</t></is></c>`);
}
function ponerNumero(xml: string, ref: string, n: number) {
  return celda(xml, ref, (a) => `<c r="${ref}"${sinTipo(a)}><v>${num(n)}</v></c>`);
}
/** Actualiza el valor guardado de una celda con fórmula; si se ajustó a mano, quita la fórmula cuando es seguro. */
function ponerResultado(xml: string, ref: string, n: number, ajustada: boolean) {
  return celda(xml, ref, (a, inner) => {
    const f = inner.match(/<f[^>]*?(?:\/>|>[\s\S]*?<\/f>)/)?.[0] ?? "";
    const esMaestra = /<f[^>]*\bref=/.test(f);
    const conservar = f && !(ajustada && !esMaestra);
    return `<c r="${ref}"${sinTipo(a)}>${conservar ? f : ""}<v>${num(n)}</v></c>`;
  });
}

function fechaCorta(iso: string) {
  const [, m, d] = iso.split("-");
  return `${d}/${m}`;
}

export async function rellenarPlantilla(
  plantilla: ArrayBuffer | Uint8Array,
  opciones: { semanaTexto: string; columnas: ColumnaServicio[]; lineas: LineaMenu[]; filasOcultas?: number[] },
): Promise<Uint8Array> {
  if (opciones.columnas.length > 4) throw new Error("Una plantilla admite como máximo 4 servicios.");
  const zip = await JSZip.loadAsync(plantilla);
  const ruta = Object.keys(zip.files).find((n) => /^xl\/worksheets\/sheet\d+\.xml$/.test(n));
  if (!ruta) throw new Error("La plantilla no tiene hoja de cálculo.");
  let xml = await zip.file(ruta)!.async("string");

  xml = ponerTexto(xml, "A1", `SEMANA ${opciones.semanaTexto}`);

  opciones.columnas.forEach((c, k) => {
    xml = ponerTexto(xml, `${COL_PAX[k]}1`, `${fechaCorta(c.fecha)} ${c.horaInicio}`);
    xml = ponerTexto(xml, `${COL_PAX[k]}2`, c.evento.slice(0, 18));
  });

  for (const l of opciones.lineas) {
    let total = 0;
    opciones.columnas.forEach((c, k) => {
      xml = ponerNumero(xml, `${COL_PAX[k]}${l.fila}`, c.pax);
      const fin = c.finales[l.fila] ?? 0;
      const cal = c.calculadas[l.fila] ?? 0;
      total += fin;
      xml = ponerResultado(xml, `${COL_TOTAL[k]}${l.fila}`, fin, Math.abs(fin - cal) > 1e-9);
    });
    xml = ponerResultado(xml, `M${l.fila}`, total, false);
  }

  // Filas de platos que no se producen (otra temporada): ocultas, así no salen al imprimir.
  for (const n of opciones.filasOcultas ?? []) {
    xml = xml.replace(new RegExp(`<row r="${n}"([^>]*?)(/?)>`), (m, attrs: string, cierre: string) =>
      /\bhidden=/.test(attrs) ? m : `<row r="${n}"${attrs} hidden="1"${cierre}>`);
  }

  zip.file(ruta, xml);
  return zip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
}

/** Lunes de la semana de una fecha AAAA-MM-DD. */
export function lunesDe(iso: string): string {
  const [a, m, d] = iso.split("-").map(Number);
  const f = new Date(Date.UTC(a, m - 1, d));
  const dia = (f.getUTCDay() + 6) % 7;
  f.setUTCDate(f.getUTCDate() - dia);
  return f.toISOString().slice(0, 10);
}
export function sumarDias(iso: string, n: number): string {
  const [a, m, d] = iso.split("-").map(Number);
  const f = new Date(Date.UTC(a, m - 1, d + n));
  return f.toISOString().slice(0, 10);
}
export function semanaTexto(lunes: string): string {
  const fin = sumarDias(lunes, 6);
  const [a1, m1, d1] = lunes.split("-");
  const [, m2, d2] = fin.split("-");
  return `${d1}/${m1} AL ${d2}/${m2}/${a1}`;
}

/** Nombre de archivo o de menú comparable: sin acentos, sin fechas ni palabras sueltas, números romanos en cifras. */
export function claveNombre(texto: string): string {
  const romanos: Record<string, string> = { i: "1", ii: "2", iii: "3", iv: "4", v: "5" };
  return texto
    .normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/\.xlsx$/, "")
    .replace(/[^a-z0-9]+/g, " ")
    .split(" ")
    .filter((p) => p && !/^\d{4,}$/.test(p) && !["hp", "ods", "xlsx", "plantilla", "vacio"].includes(p))
    .map((p) => romanos[p] ?? p)
    .join(" ");
}
