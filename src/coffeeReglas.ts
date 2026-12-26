// Reglas de cálculo del módulo Coffee. Solo funciones puras: no tocan la base de datos.

export type Unidad = "ud" | "g" | "ml" | "racion";
export type Seccion = "base" | "acabado";

export interface Receta {
  id: string; nombre: string; porcion: number | null; rendimiento: number | null;
  instrucciones: string | null; observaciones: string | null; aviso: string | null; fuente: string | null;
  alergenos?: string[] | null; // confirmados; null = todavía sin revisar
}
export interface Ingrediente {
  id: string; receta_id: string; seccion: Seccion; orden: number; nombre: string;
  cantidad: number | null; unidad: string; por: "lote" | "unidad"; nota: string | null;
}
export interface Tarea {
  id: string; receta_id: string; seccion: Seccion; orden: number; texto: string; provisional: boolean;
}
export interface Marca { servicio_id: string; tarea_id: string; hecha: boolean }

export interface Servicio {
  id: string; ods_id: string; fecha: string; hora_inicio: string | null; hora_fin: string | null;
  funcion: string; sala: string | null; pax: number | null; menu_id: string | null;
  menu_texto: string | null; intolerancias: string | null; notas: string | null; repeticiones: string[] | null;
}
export interface MenuLinea {
  id: string; menu_id: string; orden: number; grupo: string | null; componente: string; unidad: Unidad;
  cantidad_por_pax: number; porcentaje: number; divisor: number; notas: string | null; receta_id: string | null;
}
export interface HojaLinea {
  id: string; hoja_id: string; servicio_id: string | null; menu_linea_id: string | null; fecha: string | null;
  grupo: string | null; producto: string; unidad: Unidad; pax: number | null; cantidad_calculada: number | null;
  cantidad_final: number | null; orden: number; receta_id: string | null; notas: string | null;
}

const redondear = (n: number, decimales = 3) => Math.round(n * 10 ** decimales) / 10 ** decimales;

/** Menos de 50 pax: 100 %. De 50 a 200: el % del producto. Más de 200: 80 % de los pax y luego el %. */
export function factorTramo(pax: number, porcentaje: number): number {
  if (pax < 50) return 1;
  if (pax <= 200) return porcentaje;
  return 0.8 * porcentaje;
}

/** Personas para las que se produce un producto, siempre en números enteros hacia arriba. */
export function personasAProducir(pax: number, porcentaje: number): number {
  // Se redondea antes del "ceil" para que 120 x 0,65 = 78,00000000001 no suba a 79.
  return Math.ceil(redondear(pax * factorTramo(pax, porcentaje), 6));
}

export function cantidadLinea(pax: number, l: Pick<MenuLinea, "cantidad_por_pax" | "porcentaje" | "divisor">): number {
  return redondear((personasAProducir(pax, Number(l.porcentaje)) * Number(l.cantidad_por_pax)) / Number(l.divisor || 1));
}

export const cantidadEfectiva = (l: HojaLinea): number => Number(l.cantidad_final ?? l.cantidad_calculada ?? 0);

const sinTildes = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const PALABRAS_COMUNES = new Set(["de", "en", "con", "y", "la", "el", "crema", "cubos", "brunoise", "fresca"]);
/** "Frutos rojos" -> ["fruto", "rojo"]; "Crema de cacahuetes" -> ["cacahuete"]. */
const claves = (nombre: string) => sinTildes(nombre).split(/[^a-z0-9]+/)
  .filter((p) => p && !PALABRAS_COMUNES.has(p)).map((p) => p.replace(/s$/, ""));

/**
 * De la ficha, deja solo la decoración que pide la orden de servicio en el plato de esa preparación
 * ("Vasito de chía con frutos rojos" -> solo frutos rojos). La elaboración base no cambia.
 * Si la orden no nombra ninguna, no se muestra ninguna.
 */
export function segunOrden(receta: Receta, platos: string[], ingredientes: Ingrediente[], tareas: Tarea[]) {
  const propios = ingredientes.filter((i) => i.receta_id === receta.id);
  const suyas = tareas.filter((t) => t.receta_id === receta.id);
  const adornos = propios.filter((i) => i.seccion === "acabado");
  const todo = { ingredientes: propios, tareas: suyas, aviso: null as string | null };
  if (!adornos.length) return todo;

  const clave = claves(receta.nombre).pop() ?? "";
  const delPlato = platos.map(sinTildes).filter((p) => p.includes(clave));
  const nombrado = (texto: string, i: Ingrediente) => claves(i.nombre).every((c) => texto.includes(c));
  const pedidos = adornos.filter((i) => delPlato.some((p) => nombrado(p, i)));
  const fuera = adornos.filter((i) => !pedidos.includes(i));
  return {
    ingredientes: propios.filter((i) => !fuera.includes(i)),
    tareas: suyas.filter((t) => t.seccion !== "acabado"
      || (pedidos.length > 0 && !fuera.some((i) => nombrado(sinTildes(t.texto), i)))),
    aviso: pedidos.length ? null : "La orden no pide decoración.",
  };
}

/** Cantidad de un ingrediente para lo que pide una línea de la hoja. null = "al gusto" o sin dato. */
export function cantidadIngrediente(
  ing: Ingrediente, receta: Receta, cantidad: number, unidad: Unidad,
): number | null {
  if (ing.cantidad == null) return null;
  const porcion = receta.porcion == null ? null : Number(receta.porcion);
  if (ing.por === "unidad") {
    const unidades = unidad === "g" ? (porcion ? cantidad / porcion : null) : cantidad;
    return unidades == null ? null : redondear(Number(ing.cantidad) * unidades);
  }
  const gramos = unidad === "g" ? cantidad : porcion ? cantidad * porcion : null;
  if (gramos == null || !receta.rendimiento) return null;
  return redondear((Number(ing.cantidad) * gramos) / Number(receta.rendimiento));
}

export function numero(n: number): string {
  const decimales = Math.abs(n) >= 20 ? 0 : Math.abs(n) >= 1 ? 1 : 2;
  return n.toLocaleString("es-ES", { maximumFractionDigits: decimales });
}

export function unidadTexto(u: string): string {
  return u === "ud" ? "uds" : u === "racion" ? "rac" : u;
}

// --- Fechas. Se trabaja siempre con el texto AAAA-MM-DD y en UTC, para que nunca "salte" un día.
const aUTC = (iso: string) => {
  const [a, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1, d));
};
export function sumarDias(iso: string, dias: number): string {
  const f = aUTC(iso);
  f.setUTCDate(f.getUTCDate() + dias);
  return f.toISOString().slice(0, 10);
}
export const lunesDe = (iso: string) => sumarDias(iso, -((aUTC(iso).getUTCDay() + 6) % 7));
export function hoyIso(): string {
  const d = new Date(); // fecha local del dispositivo
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
export function fechaCorta(iso: string | null): string {
  if (!iso) return "";
  const [a, m, d] = iso.split("-");
  return `${d}/${m}/${a}`;
}
export const fechaLarga = (iso: string) =>
  aUTC(iso).toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
export const hora = (h: string | null) => (h ? h.slice(0, 5) : "");

// --- Repeticiones de un coffee (p. ej. los permanentes): a qué horas se sirve.
export function horasEn(texto: string): string[] {
  const horas = [...texto.matchAll(/\b([01]?\d|2[0-3])(?:[:.h]([0-5]\d)?)?(?!\d)/g)]
    .map((m) => `${m[1].padStart(2, "0")}:${m[2] ?? "00"}`);
  return [...new Set(horas)].sort();
}

/** Un coffee permanente se repone cada 4 horas salvo que la orden diga otra cosa. */
const HORAS_ENTRE_REPETICIONES = 4;

/**
 * Se leen de la orden: las horas escritas en las notas o, en un coffee PERMANENTE, una repetición
 * cada 4 horas (o las que ponga «(8H)», «cada 6 horas») desde la hora de inicio y mientras no se llegue a la hora de fin.
 * "repeticiones" solo se rellena en los eventos añadidos a mano (no tienen orden).
 */
export function repeticionesDe(s: Servicio): string[] {
  if (s.repeticiones) return s.repeticiones;
  const texto = [s.notas, s.menu_texto, s.funcion].filter(Boolean).join(" ");
  if (!/repeti|reposi|reponer|permanente|cada\s+\d/i.test(texto)) return [];
  const inicio = hora(s.hora_inicio);
  const fin = hora(s.hora_fin);
  // En las notas solo cuentan las horas completas (11:00, 11h), nunca números sueltos ni el "(4H)".
  const escritas = texto.replace(/\(\s*\+?\s*\d{1,2}\s*h\s*\)/gi, " ").match(/\b([01]?\d|2[0-3])(:[0-5]\d|h([0-5]\d)?)(?!\d)/g) ?? [];
  const horas = horasEn(escritas.join(" ")).filter((h) => h !== inicio && h !== fin);
  if (horas.length) return horas;
  const escrito = texto.match(/cada\s+(\d{1,2})\s*(?:h\b|horas)/i)?.[1];
  // «(4H)», «(+4H)», «(8H)»: cada cuántas horas se repite. Un permanente sin número («BÁSICO PERMANENTE», «JORNADA COMPLETA»)
  // se repite cada 4 horas, que es lo habitual.
  const permanente = /permanente/i.test(texto);
  const entreParentesis = permanente ? texto.match(/\(\s*\+?\s*(\d{1,2})\s*h\s*\)/i)?.[1] : undefined;
  const cada = Number(escrito ?? entreParentesis ?? (permanente ? HORAS_ENTRE_REPETICIONES : 0));
  if (!cada || !inicio || !fin) return [];
  const [h, m] = inicio.split(":");
  const cadaHoras: string[] = [];
  for (let n = Number(h) + cada; n < 24; n += cada) {
    const turno = `${String(n).padStart(2, "0")}:${m}`;
    if (turno >= fin) break;
    cadaHoras.push(turno);
  }
  return cadaHoras;
}

/** La hora de inicio y cada repetición. */
export function turnosDe(s: Servicio): string[] {
  const inicio = hora(s.hora_inicio);
  return [inicio, ...repeticionesDe(s).filter((h) => h !== inicio)];
}

export function csv(filas: (string | number)[][]): string {
  const celda = (v: string | number) => {
    const t = typeof v === "number" ? String(v).replace(".", ",") : /^[=+\-@]/.test(v) ? `'${v}` : v;
    return `"${t.replace(/"/g, '""')}"`;
  };
  return "﻿" + filas.map((f) => f.map(celda).join(";")).join("\r\n");
}
