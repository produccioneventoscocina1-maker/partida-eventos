// Totales de la semana: lo que hay que tener por día y en total, y lo que sale de las recetas para pedirlo.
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

/** El primer grupo que coincide; lo que no coincide va a "Salsas y cremas". */
const GRUPOS: [string, RegExp | null][] = [
  ["Panes", /chapat|flauta|mollete|payesit|focaccia|bagel|tosta|baguette|\bpan\b/i],
  ["Vasitos y fruta", /ch[ií]a|fruta|frutos|cubos|cacahuete/i],
  ["Dulces y bollería", /cookie|torrija|dots|muffin|donut|croissant|napolitana|ensaimada|tarta|bizcocho|hojaldre|palmerit|luna|malla de|danesa|tulipa/i],
  ["Jamón, tortilla y rellenos", /jam[oó]n|tortilla|librito|queso b|carpaccio|sardina|ensalada|rodajas|piquillo grs/i],
  ["Salsas y cremas", null],
];
const ORDEN = ["Panes", "Jamón, tortilla y rellenos", "Dulces y bollería", "Vasitos y fruta", "Salsas y cremas"];

/** La fruta se compra: no entra en los totales. Sus gramos se consultan en la ficha, desde la hoja. */
const SE_COMPRA = /^fruta( de temporada)?$/i;

const redondear = (n: number) => Math.round(n * 1000) / 1000;

function sumar(mapa: Map<string, FilaTotal>, nombre: string, unidad: Unidad, fecha: string, cantidad: number) {
  const k = `${nombre.toLowerCase()}|${unidad}`;
  const fila = mapa.get(k) ?? { nombre, unidad, porDia: {}, total: 0 };
  fila.porDia[fecha] = redondear((fila.porDia[fecha] ?? 0) + cantidad);
  fila.total = redondear(fila.total + cantidad);
  mapa.set(k, fila);
}

export function totalesDeSemana(lineas: HojaLinea[], servicios: Servicio[], recetas: Receta[], ingredientes: Ingrediente[]) {
  const porServicio = new Map(servicios.map((s) => [s.id, s]));
  const productos = new Map<string, FilaTotal>();
  const pedir = new Map<string, FilaTotal>();
  const avisos = new Set<string>();
  const dias = new Set<string>();

  for (const l of [...lineas].sort((a, b) => a.orden - b.orden)) {
    const s = l.servicio_id ? porServicio.get(l.servicio_id) : undefined;
    if (!s) continue;
    const receta = recetas.find((r) => r.id === l.receta_id);
    if (SE_COMPRA.test(l.producto) || SE_COMPRA.test(receta?.nombre ?? "")) continue;
    const cantidad = cantidadEfectiva(l);
    dias.add(s.fecha);
    sumar(productos, l.producto, l.unidad, s.fecha, cantidad);

    if (!receta) continue;
    // Los adornos ya salen como fila propia en la hoja: aquí solo la elaboración base.
    for (const i of ingredientes.filter((x) => x.receta_id === receta.id && x.seccion === "base")) {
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
  return { dias: [...dias].sort(), grupos, pedir: [...pedir.values()], porConfirmar: [...avisos] };
}
