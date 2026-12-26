// Compara los platos que trae una orden de servicio con los del menú normal («Finger Opción 2», …)
// para detectar un menú modificado (lógica pura, sin base de datos).
import { normalizar } from "./ods";

/** Un plato del menú normal tal como lo escribe la orden, y a qué grupo (y componente) de la ficha corresponde. */
export interface PlatoBase { texto: string; grupo: string | null; componente: string | null; opcional?: boolean }

const STOP = new Set(["de", "del", "la", "el", "los", "las", "con", "y", "en", "su", "sus", "al", "un", "una", "para", "por"]);
// líneas de la orden que no son platos (notas de alergias, separadores…)
const RUIDO = /^(catering notes|alergias|alergenos|alérgenos|intolerancias|general notes|_+$)/i;

/** «SOPAS: Consomé asiático» → «Consomé asiático»; «Verano: Gazpacho…» → «Gazpacho…» */
export function limpiarPlato(p: string): string {
  return p.replace(/^[A-ZÁÉÍÓÚÑ ]+:\s*/, "").replace(/^(verano|invierno)\s*:\s*/i, "").replace(/^[-–•]\s*/, "").trim();
}

/** Raíces de las palabras con sentido (5 letras): «garbanzos» y «garbanzo», «aceituning» y «aceitunas» coinciden. */
function raices(t: string): Set<string> {
  return new Set(
    normalizar(limpiarPlato(t)).split(" ").filter((w) => w.length >= 3 && !STOP.has(w)).map((w) => w.slice(0, 5)),
  );
}

export interface Comparacion {
  /** platos de la orden que no están en el menú normal */
  nuevos: string[];
  /** platos del menú normal que la orden no trae */
  faltan: PlatoBase[];
}

export function compararConBase(platosOds: string[], base: PlatoBase[]): Comparacion {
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
  for (const c of candidatos) {
    if (baseUsada.has(c.i) || odsUsado.has(c.j)) continue;
    baseUsada.add(c.i);
    odsUsado.add(c.j);
  }
  return {
    nuevos: ods.filter((_, j) => !odsUsado.has(j)).map((x) => x.texto),
    faltan: base.filter((_, i) => !baseUsada.has(i)),
  };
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


