// Compara los platos que trae una orden de servicio con los del menú normal («Finger Opción 2», …)
// para detectar un menú modificado (lógica pura, sin base de datos).
import { normalizar } from "./ods";

/** Un plato del menú normal tal como lo escribe la orden, y a qué grupo (y componente) de la ficha corresponde. */
export interface PlatoBase { texto: string; grupo: string | null; componente: string | null; opcional?: boolean }

// «mini» no distingue platos: «mini hamburguesas de ternera» no es «mini albóndigas de ternera»
const STOP = new Set(["de", "del", "la", "el", "los", "las", "con", "y", "en", "su", "sus", "al", "un", "una", "para", "por", "mini"]);
// líneas de la orden que no son platos (notas de alergias, separadores…)
// («Exp 200» es el código de expedición de una estación, no un plato)
const RUIDO = /^(catering notes|alergias|alergenos|alérgenos|intolerancias|general notes|_+$|dish$|exp\.?\s*\d+$)/i;

/** ¿Esta línea de la orden es un plato de verdad (y no una nota, un separador o un código)? */
export function esPlatoDeLaOrden(p: string): boolean {
  return !RUIDO.test(p.trim()) && raices(p).size > 0;
}

/** «SOPAS: Consomé asiático» → «Consomé asiático»; «Verano: Gazpacho…» → «Gazpacho…» */
export function limpiarPlato(p: string): string {
  return p.replace(/^[A-ZÁÉÍÓÚÑ ]+:\s*/, "").replace(/^(verano|invierno)\s*:\s*/i, "").replace(/^[-–•]\s*/, "").trim();
}

/** Raíces de las palabras con sentido (5 letras): «garbanzos» y «garbanzo», «aceituning» y «aceitunas» coinciden. */
// «Degustación», «variedad», «selección» y «surtido» de croquetas son lo mismo: cocina las llama de una forma u otra
const SURTIDO = new Set(["degustacion", "variedad", "seleccion", "surtido", "surtidos"]);
function raices(t: string): Set<string> {
  return new Set(
    normalizar(limpiarPlato(t)).split(" ").filter((w) => w.length >= 3 && !STOP.has(w)).map((w) => (SURTIDO.has(w) ? "surti" : w.slice(0, 5))),
  );
}

export interface Comparacion {
  /** platos de la orden que no están en el menú normal */
  nuevos: string[];
  /** platos del menú normal que la orden no trae */
  faltan: PlatoBase[];
}

export function compararConBase(platosOds: string[], base: PlatoBase[]): Comparacion {
  const a = analizarConBase(platosOds, base);
  return { nuevos: a.nuevos.map((n) => n.texto), faltan: a.faltan };
}

export interface Analisis {
  /** platos de la orden que no están en el menú normal, con su posición en la orden */
  nuevos: { texto: string; pos: number }[];
  faltan: PlatoBase[];
  /** para cada plato del menú normal: su posición en la orden (-1 si la orden no lo trae) */
  posBase: number[];
}

/** Igual que compararConBase, pero dice además en qué posición de la orden está cada plato (para ordenar la ficha como la orden). */
export function analizarConBase(platosOds: string[], base: PlatoBase[]): Analisis {
  const ods = platosOds
    .filter((p) => !RUIDO.test(p.trim()))
    .map((p) => ({ texto: limpiarPlato(p), r: raices(p) }))
    .filter((x) => x.r.size > 0);
  const bases = base.map((b) => raices(b.texto));
  const candidatos: { i: number; j: number; pt: number; comunes: number }[] = [];
  bases.forEach((rb, i) =>
    ods.forEach((o, j) => {
      const comunes = [...rb].filter((x) => o.r.has(x)).length;
      const pt = comunes / Math.min(rb.size || 1, o.r.size);
      if (comunes > 0 && pt >= 0.6) candidatos.push({ i, j, pt, comunes });
    }),
  );
  candidatos.sort((a, b) => b.pt - a.pt || b.comunes - a.comunes);
  const baseUsada = new Set<number>();
  const odsUsado = new Set<number>();
  const posBase: number[] = base.map(() => -1);
  for (const c of candidatos) {
    if (baseUsada.has(c.i) || odsUsado.has(c.j)) continue;
    baseUsada.add(c.i);
    odsUsado.add(c.j);
    posBase[c.i] = c.j;
  }
  return {
    nuevos: ods.map((x, j) => ({ texto: x.texto, pos: j })).filter((x) => !odsUsado.has(x.pos)),
    faltan: base.filter((_, i) => !baseUsada.has(i)),
    posBase,
  };
}

/**
 * Menú normal más parecido a los platos de una orden que no trae un menú reconocido («FINGER ARTE», «Cocktail» a medida…).
 * Es el que menos platos añade y quita; con él se crea la ficha «… modificado». null si no se parece a ninguno.
 */
export function menuMasParecido(platos: string[], bases: Map<string, PlatoBase[]>): string | null {
  let mejor: { id: string; dif: number; comunes: number } | null = null;
  for (const [id, lista] of bases) {
    const c = compararConBase(platos, lista);
    const comunes = lista.length - c.faltan.length;
    // se parece de verdad si la orden trae al menos la mitad de los platos del menú (un solo plato en común no basta)
    if (comunes < 1 || comunes * 2 < lista.length) continue;
    const dif = c.nuevos.length + c.faltan.length;
    if (!mejor || dif < mejor.dif || (dif === mejor.dif && comunes > mejor.comunes)) mejor = { id, dif, comunes };
  }
  return mejor?.id ?? null;
}

/** Busca, entre los platos conocidos, el que corresponde a un plato de la orden (por su nombre). */
export function buscarConocido<T extends { texto: string }>(plato: string, conocidos: T[]): T | null {
  const r = compararConBase([plato], conocidos.map((c) => ({ texto: c.texto, grupo: null, componente: null })));
  if (r.nuevos.length) return null;
  const quedan = new Set(r.faltan.map((f) => f.texto));
  return conocidos.find((c) => !quedan.has(c.texto)) ?? null;
}

/** ¿Esta línea de la ficha pertenece a un plato del menú normal que la orden no trae? */
export function lineaDeAusente(l: { grupo: string | null; componente: string }, faltan: PlatoBase[]): boolean {
  return faltan.some((f) => !!f.grupo && l.grupo === f.grupo && (!f.componente || l.componente === f.componente));
}


