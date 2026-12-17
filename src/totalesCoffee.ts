// Totales de la semana (producción, por día) y pedido (lo que hay que comprar).
import {
  cantidadEfectiva, cantidadIngrediente,
  type HojaLinea, type Ingrediente, type Receta, type Servicio, type Unidad,
} from "./coffeeReglas";

export interface FilaTotal {
  nombre: string;
  unidad: Unidad;
  porDia: Record<string, number>;
  total: number;
}
export interface Grupo { nombre: string; filas: FilaTotal[] }
/** Cómo llega un producto y cuánto rinde cada envase (tabla formatos_compra, producto en minúsculas). */
export interface Formato { producto: string; rinde: number; presentacion: string }
export interface LineaPedido extends FilaTotal { formato?: Formato }

/** Envases enteros que hay que pedir: "2 cajas", "9 litros", "1 saco". */
export function pedidoDe(p: LineaPedido): { cuantos: number; envase: string } | null {
  if (!p.formato) return null;
  const cuantos = Math.ceil(redondear(p.total / Number(p.formato.rinde)));
  return { cuantos, envase: p.formato.presentacion + (cuantos === 1 ? "" : "s") };
}

/** El primer grupo que coincide; lo que no coincide va a "Salsas y cremas". */
const GRUPOS: [string, RegExp | null][] = [
  ["Panes", /chapat|flauta|mollete|payesit|focaccia|bagel|tosta|baguette|\bpan\b/i],
  ["Vasitos", /ch[ií]a|fruta|frutos|cubos|cacahuete/i],
  ["Dulces y bollería", /cookie|torrija|dots|muffin|donut|croissant|napolitana|ensaimada|tarta|bizcocho|hojaldre|palmerit|luna|malla de|danesa|tulipa/i],
  ["Rellenos", /jam[oó]n|tortilla|librito|queso b|carpaccio|sardina|ensalada|rodajas|piquillo grs/i],
  ["Salsas y cremas", null],
];
const ORDEN = ["Panes", "Rellenos", "Dulces y bollería", "Vasitos", "Salsas y cremas"];

/** La fruta se compra: no entra en los totales de producción, solo en el pedido. */
const SE_COMPRA = /^fruta( de temporada)?$/i;

const redondear = (n: number) => Math.round(n * 1000) / 1000;

function sumar(mapa: Map<string, FilaTotal>, nombre: string, unidad: Unidad, fecha: string, cantidad: number) {
  const k = `${nombre.toLowerCase()}|${unidad}`;
  const fila = mapa.get(k) ?? { nombre, unidad, porDia: {}, total: 0 };
  fila.porDia[fecha] = redondear((fila.porDia[fecha] ?? 0) + cantidad);
  fila.total = redondear(fila.total + cantidad);
  mapa.set(k, fila);
}

export function totalesDeSemana(
  lineas: HojaLinea[], servicios: Servicio[], recetas: Receta[], ingredientes: Ingrediente[], formatos: Formato[] = [],
) {
  const porServicio = new Map(servicios.map((s) => [s.id, s]));
  const productos = new Map<string, FilaTotal>();
  const pedir = new Map<string, FilaTotal>();
  const avisos = new Set<string>();
  const dias = new Set<string>();

  for (const l of [...lineas].sort((a, b) => a.orden - b.orden)) {
    const s = l.servicio_id ? porServicio.get(l.servicio_id) : undefined;
    if (!s) continue;
    const receta = recetas.find((r) => r.id === l.receta_id);
    const cantidad = cantidadEfectiva(l);
    if (!SE_COMPRA.test(l.producto) && !SE_COMPRA.test(receta?.nombre ?? "")) {
      dias.add(s.fecha);
      sumar(productos, l.producto, l.unidad, s.fecha, cantidad);
    }

    // Lo que se hace en casa se pide por sus ingredientes; lo demás, tal cual.
    // (Los adornos ya salen como fila propia en la hoja: aquí solo la elaboración base.)
    const base = receta ? ingredientes.filter((x) => x.receta_id === receta.id && x.seccion === "base") : [];
    if (!receta || !base.length) {
      sumar(pedir, l.producto, l.unidad, s.fecha, cantidad);
      continue;
    }
    for (const i of base) {
      const q = cantidadIngrediente(i, receta, cantidad, l.unidad);
      if (q != null) sumar(pedir, i.nombre, i.unidad as Unidad, s.fecha, q);
    }
    if (receta.aviso) avisos.add(receta.nombre);
  }

  // Lo que se pide por piezas (huevos, ajos) va en enteros hacia arriba.
  for (const f of pedir.values()) {
    if (f.unidad !== "ud") continue;
    for (const d in f.porDia) f.porDia[d] = Math.ceil(f.porDia[d]);
    f.total = Math.ceil(f.total);
  }

  const grupoDe = (nombre: string) => GRUPOS.find(([, re]) => !re || re.test(nombre))![0];
  const grupos: Grupo[] = ORDEN
    .map((nombre) => ({ nombre, filas: [...productos.values()].filter((f) => grupoDe(f.nombre) === nombre) }))
    .filter((g) => g.filas.length);
    // Primero lo que ya se sabe cómo pedir.
  const pedidos: LineaPedido[] = [...pedir.values()]
    .map((f) => ({ ...f, formato: formatos.find((x) => x.producto === f.nombre.toLowerCase()) }))
    .sort((a, b) => Number(!a.formato) - Number(!b.formato));
  return { dias: [...dias].sort(), grupos, pedidos, porConfirmar: [...avisos] };
}
