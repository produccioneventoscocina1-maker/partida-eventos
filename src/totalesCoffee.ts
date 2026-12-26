// Totales de la semana (producción, por día) y pedido (lo que hay que comprar).
import {
  cantidadEfectiva, cantidadIngrediente, turnosDe,
  type HojaLinea, type Ingrediente, type MenuLinea, type Receta, type Servicio, type Unidad,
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
export interface LineaPedido extends FilaTotal { formato?: Formato; hay: number; minimo: number }
export interface ProductoPedido { nombre: string; unidad: Unidad }
/** Recuento de almacén (tabla inventario_coffee), en la unidad base del producto. */
export interface Existencia { producto: string; unidad: Unidad; hay: number | null; minimo: number | null; contado_at: string | null }

export const claveStock = (nombre: string, unidad: Unidad) => `${nombre.toLowerCase()}|${unidad}`;

/** Un recuento solo se descuenta durante 7 días: después ya no dice lo que hay. */
export const recuentoReciente = (e?: Existencia) =>
  e?.hay != null && e.contado_at != null && Date.now() - Date.parse(e.contado_at) < 7 * 86_400_000;

/** Todo lo que se puede llegar a pedir con los menús de coffee. */
export function catalogoPedido(menuLineas: MenuLinea[], ingredientes: Ingrediente[]): ProductoPedido[] {
  const mapa = new Map<string, ProductoPedido>();
  const poner = (nombre: string, unidad: Unidad) => mapa.set(claveStock(nombre, unidad), { nombre, unidad });
  for (const m of menuLineas) {
    const propios = ingredientes.filter((i) => i.receta_id === m.receta_id);
    if (!propios.some((i) => i.seccion === "base")) poner(m.componente, m.unidad);
    for (const i of propios) poner(i.nombre, i.unidad as Unidad);
  }
  return [...mapa.values()].sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
}

/** Envases enteros que hay que pedir ("2 cajas", "9 litros", "1 saco") y lo que sobra. */
export function pedidoDe(p: LineaPedido): { cuantos: number; envase: string; sobra: number } | null {
  const falta = redondear(p.total + p.minimo - p.hay);
  if (falta <= 0) return { cuantos: 0, envase: "", sobra: 0 };
  if (!p.formato) return null;
  const cuantos = Math.ceil(redondear(falta / Number(p.formato.rinde)));
  return { cuantos, envase: p.formato.presentacion + (cuantos === 1 ? "" : "s"), sobra: redondear(cuantos * Number(p.formato.rinde) - falta) };
}

/** El primer grupo que coincide; lo que no coincide va a "Salsas y cremas". */
const GRUPOS: [string, RegExp | null][] = [
  ["Saludables", /tostas? de arroz/i],
  ["Panes", /s[aá]ndwich|chapat|flauta|mollete|payesit|focaccia|bagel|tosta|baguette|bocadillo|pretzel|\bpan\b/i],
  // Clasificación de los extras según el PDF «coffes clasificación de extras» (22-12).
  ["Tarta y muffins", /muffin|bizcocho|tarta|tulipa/i],
  ["Bollería salada", /malla|quiche/i],
  ["Bollería dulce", /cookie|torrija|dots|donut|croissant|napolitana|ensaimada|hojaldre|lacito|palmerit|luna|danesa|bretzel|suso|capricho|caprice|sneken/i],
  ["Vasitos", /ch[ií]a|fruta|frutos|cubos|cacahuete/i],
  ["Rellenos", /relleno|philly|librito|jam[oó]n|tortilla|librito|queso b|carpaccio|sardina|ensalada|rodajas|piquillo grs|calamar|queso semicurado/i],
  ["Salsas y cremas", null],
];
const ORDEN = ["Panes", "Rellenos", "Bollería salada", "Bollería dulce", "Tarta y muffins", "Saludables", "Vasitos", "Salsas y cremas"];

/** Grupo de un producto de coffee (Bollería dulce, Tarta y muffins, Panes…). */
export const grupoDeProducto = (nombre: string): string => GRUPOS.find(([, re]) => !re || re.test(nombre))![0];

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
  lineas: HojaLinea[], servicios: Servicio[], recetas: Receta[], ingredientes: Ingrediente[], formatos: Formato[] = [], existencias: Existencia[] = [],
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
    // Cada repetición es un coffee completo nuevo (confirmado 26-12): las cantidades se producen y se piden otra vez por cada hora de servicio.
    const cantidad = cantidadEfectiva(l) * Math.max(1, turnosDe(s).length);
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
  // Con recuento reciente se descuenta lo que hay, y se repone lo que esté bajo el mínimo aunque no salga esta semana.
  const stock = new Map(existencias.map((e) => [claveStock(e.producto, e.unidad), e]));
  for (const [k, e] of stock) {
    if (recuentoReciente(e) && Number(e.hay) < Number(e.minimo ?? 0) && !pedir.has(k))
      pedir.set(k, { nombre: e.producto[0].toUpperCase() + e.producto.slice(1), unidad: e.unidad, porDia: {}, total: 0 });
  }
  const pedidos: LineaPedido[] = [...pedir]
    .map(([k, f]) => {
      const e = stock.get(k);
      const vale = recuentoReciente(e);
      return {
        ...f, formato: formatos.find((x) => x.producto === f.nombre.toLowerCase()),
        hay: vale ? Number(e!.hay) : 0, minimo: vale ? Number(e!.minimo ?? 0) : 0,
      };
    })
    .sort((a, b) => Number(!a.formato) - Number(!b.formato));
  return { dias: [...dias].sort(), grupos, pedidos, porConfirmar: [...avisos], sinRecuento: !existencias.some(recuentoReciente) };
}
