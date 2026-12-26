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

/** Plato que no tiene fila en la plantilla (plato nuevo de una ficha modificada): se añade como una fila más de su grupo. */
export interface LineaNueva {
  grupo: string | null;
  componente: string;
  unidad: string;
  cantidad: number;
  porcentaje: number;
  divisor: number;
  /** cantidad final / calculada para cada servicio (en el mismo orden que las columnas) */
  finales: number[];
  calculadas: number[];
}

const filaVacia = (xml: string, n: number) => {
  const m = xml.match(new RegExp(`<row r="${n}"[^>]*?(?:/>|>([\\s\\S]*?)</row>)`));
  return !m || !/<v>|<is>/.test(m[1] ?? "");
};
const finDeFila = (xml: string, n: number) => {
  const ini = xml.indexOf(`<row r="${n}"`);
  if (ini < 0) return -1;
  const cierre = xml.indexOf(">", ini);
  return xml[cierre - 1] === "/" ? cierre + 1 : xml.indexOf("</row>", ini) + "</row>".length;
};

/**
 * Añade las filas de los platos nuevos justo debajo del último plato de su grupo (copiando su formato y sus fórmulas).
 * Solo si debajo hay sitio libre; si el grupo no es el último de la hoja, el plato va al final de la tabla con el nombre de su grupo.
 */
function agregarFilas(xml: string, base: LineaMenu[], nuevas: LineaNueva[], columnas: ColumnaServicio[]): string {
  if (!nuevas.length || !base.length) return xml;
  const ultimaTabla = Math.max(...base.map((l) => l.fila));
  const desplazadas = new Map<number, number>(); // última fila de cada ancla → filas añadidas debajo
  for (const nv of nuevas) {
    const delGrupo = base.filter((l) => l.grupo && l.grupo === nv.grupo).map((l) => l.fila);
    const finGrupo = delGrupo.length ? Math.max(...delGrupo) : ultimaTabla;
    const ancla = ultimaTabla; // siempre debajo del final de la tabla, sin mover ninguna fila existente
    const etiqueta = finGrupo === ultimaTabla && delGrupo.length ? null : nv.grupo; // si el grupo es el último, ya tiene su nombre
    const ya = desplazadas.get(ancla) ?? 0;
    const n = ancla + 1 + ya;
    if (!filaVacia(xml, n)) continue; // no hay sitio libre debajo: se queda solo en pantalla
    const original = new RegExp(`<row r="${ancla}"[^>]*?(?:/>|>[\\s\\S]*?</row>)`).exec(xml)?.[0];
    if (!original) continue;

    // quita la fila vacía que hubiera en ese sitio y mete la copia justo debajo de la ancla (o de la anterior añadida)
    xml = xml.replace(new RegExp(`<row r="${n}"[^>]*?(?:/>|>[\\s\\S]*?</row>)`), "");
    const copia = original
      .replace(new RegExp(`\\b([A-Z]{1,2})${ancla}\\b`, "g"), `$1${n}`)
      .replace(`<row r="${ancla}"`, `<row r="${n}"`)
      .replace(/ thickBot="1"/, "");
    const pos = finDeFila(xml, n - 1);
    if (pos < 0) continue;
    xml = xml.slice(0, pos) + copia + xml.slice(pos);

    // contenido de la fila
    const col = nv.unidad === "g" ? "C" : "D";
    const sinValor = (ref: string) => { xml = celda(xml, ref, (a) => `<c r="${ref}"${sinTipo(a)}/>`); };
    sinValor(`A${n}`); sinValor(`C${n}`); sinValor(`D${n}`);
    if (etiqueta) xml = ponerTexto(xml, `A${n}`, etiqueta);
    xml = ponerTexto(xml, `B${n}`, nv.componente);
    xml = ponerNumero(xml, `${col}${n}`, nv.cantidad);
    let total = 0;
    COL_PAX.forEach((cp, k) => {
      const ct = COL_TOTAL[k];
      if (columnas[k]) {
        xml = ponerNumero(xml, `${cp}${n}`, columnas[k].pax);
        const fin = nv.finales[k] ?? 0;
        total += fin;
        const formula = `(${cp}${n}*${col}${n}${nv.porcentaje !== 1 ? `*${num(nv.porcentaje)}` : ""})${nv.divisor !== 1 ? `/${num(nv.divisor)}` : ""}`;
        xml = celda(xml, `${ct}${n}`, (a) => `<c r="${ct}${n}"${sinTipo(a)}><f>${formula}</f><v>${num(fin)}</v></c>`);
      }
    });
    xml = celda(xml, `M${n}`, (a) => `<c r="M${n}"${sinTipo(a)}><f>F${n}+H${n}+J${n}+L${n}</f><v>${num(total)}</v></c>`);

    // si el grupo tenía una celda combinada hasta la ancla, se alarga una fila
    xml = xml.replace(new RegExp(`<mergeCell ref="A(\\d+):A${ancla}"/>`), (_m, a: string) => (etiqueta ? _m : `<mergeCell ref="A${a}:A${n}"/>`));
    const dim = xml.match(/<dimension ref="([A-Z]+\d+):([A-Z]+)(\d+)"\/>/);
    if (dim && Number(dim[3]) < n) xml = xml.replace(dim[0], `<dimension ref="${dim[1]}:${dim[2]}${n}"/>`);
    desplazadas.set(ancla, ya + 1);
  }
  return xml;
}

export async function rellenarPlantilla(
  plantilla: ArrayBuffer | Uint8Array,
  opciones: { semanaTexto: string; columnas: ColumnaServicio[]; lineas: LineaMenu[]; filasOcultas?: number[]; nuevas?: LineaNueva[] },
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

  xml = agregarFilas(xml, opciones.lineas, opciones.nuevas ?? [], opciones.columnas);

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
