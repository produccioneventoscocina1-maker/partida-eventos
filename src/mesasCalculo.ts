// MESAS: cálculos puros (margen de seguridad, escandallos, vajilla). No toca la base de datos.
// Regla de la cocina (21-12-2026): ver margenPlatosPct (platos) y margenCoctelPct (cócteles).
// El margen se calcula mesa a mesa y se aplica una sola vez; las unidades se redondean hacia arriba.

export type Categoria = "coctel" | "entrante" | "principal" | "postre" | "infantil";
export type TipoPlato = "trinchero" | "sombrero" | "triangular";
export type Temperatura = "frio" | "caliente" | "servicio";
export type Estado = "pendiente" | "proceso" | "completado";

export const CATEGORIAS: { valor: Categoria; texto: string; plural: string }[] = [
  // Cada mesa lleva UN solo cóctel de bienvenida, con tres o cuatro referencias.
  { valor: "coctel", texto: "Cóctel de bienvenida", plural: "Cóctel de bienvenida" },
  { valor: "entrante", texto: "Entrante", plural: "Entrantes" },
  { valor: "principal", texto: "Plato principal", plural: "Platos principales" },
  { valor: "postre", texto: "Postre", plural: "Postres" },
  { valor: "infantil", texto: "Menú infantil", plural: "Menú infantil" },
];

/** «1 cóctel de bienvenida (3 referencias)», «2 platos principales», «Menú infantil (7 platos)»… */
export function resumenCategoria(c: Categoria, n: number): string {
  switch (c) {
    case "coctel": return `1 cóctel de bienvenida (${n} ${n === 1 ? "referencia" : "referencias"})`;
    case "entrante": return n === 1 ? "1 entrante" : `${n} entrantes`;
    case "principal": return n === 1 ? "1 plato principal" : `${n} platos principales`;
    case "postre": return n === 1 ? "1 postre" : `${n} postres`;
    default: return `Menú infantil (${n} ${n === 1 ? "plato" : "platos"})`;
  }
}

export interface Mesa {
  id: string; fecha: string; nombre: string; sala: string | null; hora_inicio: string | null; hora_fin: string | null;
  adultos: number; ninos: number; comensales_orden: number | null; contrato: string | null;
  intolerancias: string | null; observaciones: string | null; servicio_id: string | null;
  /** Menú de la orden (p. ej. «Menú de Navidad 2026 I»): dice con qué hoja de cóctel se produce. */
  menu: string | null;
}
export interface Plato {
  id: string; mesa_id: string; categoria: Categoria; elaboracion_id: string | null; texto: string;
  cantidad: number | null; orden: number; nota: string | null;
}
export interface Componente { nombre: string; por_persona: number; unidad: "g" | "ud" | "ml"; nota?: string }
export interface Elaboracion {
  id: string; nombre: string; categoria: Categoria; tipo_plato: TipoPlato | null; temperatura: Temperatura | null;
  receta_id: string | null; racion: number | null; racion_unidad: "g" | "ud" | "racion" | null;
  componentes: Componente[]; alias: string[]; notas: string | null;
  /** Título de la referencia en la hoja de producción del cóctel (columna A). */
  titulo_hoja: string | null;
}
export interface Receta {
  id: string; nombre: string; rendimiento: number | null; base_raciones: number | null;
  pasos: string | null; mise: string | null; material: string | null; conservacion: string | null; montaje: string | null; observaciones: string | null;
}
export interface Ingrediente { id: string; receta_id: string; orden: number; nombre: string; cantidad: number | null; unidad: string; nota: string | null }

// ---------------------------------------------------------------- margen
/** Redondea hacia arriba sin que un error de coma flotante (66,00000000000001) sume una unidad de más. */
export function arriba(x: number): number {
  return Math.ceil(Math.round(x * 1e6) / 1e6);
}
/** Gramos: a múltiplos de 10 g si pasan de 100 g; al gramo si son menos. */
export function gramosPracticos(g: number): number {
  const v = Math.round(g * 1e6) / 1e6;
  return v >= 100 ? Math.ceil(v / 10) * 10 : Math.ceil(v);
}
/**
 * Margen de entrantes, principales, postres y menú infantil (adultos y niños por igual), según los comensales de la mesa
 * (regla del usuario, 21-12-2026): hasta 10 → 50 %; de 11 a 50 → 20 %; de 51 a 100 → 15 %; de 101 a 199 → 10 %; desde 200 → 5 %.
 */
export const margenPlatosPct = (comensales: number): number =>
  comensales <= 10 ? 50 : comensales <= 50 ? 20 : comensales <= 100 ? 15 : comensales < 200 ? 10 : 5;
/** Cócteles de bienvenida: hasta 50 → 15 %, de 51 a 199 → 10 % (regla anterior); desde 200 → 5 % (indicado por el usuario el 21-12 para Madrid). */
export const margenCoctelPct = (comensales: number): number => (comensales <= 50 ? 15 : comensales < 200 ? 10 : 5);
export const margenPct = (comensales: number, categoria?: Categoria): number =>
  categoria === "coctel" ? margenCoctelPct(comensales) : margenPlatosPct(comensales);
export const tramoMargen = (comensales: number): string =>
  comensales <= 10 ? "hasta 10 comensales" : comensales <= 50 ? "de 11 a 50 comensales" : comensales <= 100 ? "de 51 a 100 comensales" : comensales < 200 ? "de 101 a 199 comensales" : "200 comensales o más";
export const totalMesa = (m: Pick<Mesa, "adultos" | "ninos">): number => m.adultos + m.ninos;

export interface Margen { original: number; pct: number; exacto: number; final: number; extra: number }
export function conMargen(original: number, comensales: number, categoria?: Categoria): Margen {
  const pct = margenPct(comensales, categoria);
  const exacto = original * (1 + pct / 100);
  const final = arriba(exacto);
  return { original, pct, exacto, final, extra: final - original };
}

/** Cantidad pedida de un plato: la indicada en la orden o, si no hay, todos los adultos (todos los niños en el infantil). */
export function pedidoPlato(p: Pick<Plato, "cantidad" | "categoria">, m: Pick<Mesa, "adultos" | "ninos">): number {
  return p.cantidad ?? (p.categoria === "infantil" ? m.ninos : m.adultos);
}

export interface Fila { mesa: Mesa; plato: Plato; margen: Margen }
export interface Grupo {
  clave: string; elaboracionId: string | null; nombre: string; categoria: Categoria;
  filas: Fila[]; original: number; exacto: number; final: number; extra: number;
}

/** Junta los platos de varias mesas por elaboración. Los que no están vinculados al catálogo se agrupan por su texto. */
export function agrupar(mesas: Mesa[], platos: Plato[], elaboraciones: Elaboracion[]): Grupo[] {
  const porId = new Map(mesas.map((m) => [m.id, m]));
  const elab = new Map(elaboraciones.map((e) => [e.id, e]));
  const grupos = new Map<string, Grupo>();
  const ordenados = [...platos].sort((a, b) => a.orden - b.orden);
  for (const p of ordenados) {
    const m = porId.get(p.mesa_id);
    if (!m) continue;
    const e = p.elaboracion_id ? elab.get(p.elaboracion_id) : undefined;
    const clave = e ? e.id : `sin|${p.categoria}|${p.texto.trim().toLowerCase()}`;
    let g = grupos.get(clave);
    if (!g) {
      g = { clave, elaboracionId: e?.id ?? null, nombre: e?.nombre ?? p.texto, categoria: p.categoria, filas: [], original: 0, exacto: 0, final: 0, extra: 0 };
      grupos.set(clave, g);
    }
    const margen = conMargen(pedidoPlato(p, m), totalMesa(m), p.categoria);
    g.filas.push({ mesa: m, plato: p, margen });
    g.original += margen.original; g.exacto += margen.exacto; g.final += margen.final; g.extra += margen.extra;
  }
  return [...grupos.values()];
}

// ---------------------------------------------------------------- hoja de producción del cóctel
export interface RefCoctel {
  clave: string; elaboracion: Elaboracion | undefined; titulo: string;
  componentes: Componente[];
  /** Margen de esta referencia en cada mesa del menú (clave: id de la mesa). */
  pax: Map<string, Margen>;
}
export interface MenuCoctel { clave: string; menu: string | null; mesas: Mesa[]; referencias: RefCoctel[] }

/**
 * Agrupa las mesas por el cóctel que llevan (mismas referencias): cada grupo es una hoja de producción
 * como las de «Menú de Navidad» (referencias en filas, un bloque PAX/TOTAL por mesa).
 */
export function menusCoctel(mesas: Mesa[], platos: Plato[], elaboraciones: Elaboracion[]): MenuCoctel[] {
  const elab = new Map(elaboraciones.map((e) => [e.id, e]));
  const out = new Map<string, MenuCoctel>();
  for (const m of mesas) {
    const suyos = platos.filter((p) => p.mesa_id === m.id && p.categoria === "coctel").sort((a, b) => a.orden - b.orden);
    if (!suyos.length) continue;
    const refs = suyos.map((p) => p.elaboracion_id ?? `texto:${p.texto.trim().toLowerCase()}`);
    // Mesas con el mismo menú comparten hoja aunque una lleve otra referencia (la hoja suma las filas de todas);
    // sin menú indicado, se agrupan las que llevan exactamente las mismas referencias.
    const clave = m.menu ? "coctel:menu:" + m.menu.trim().toLowerCase() : "coctel:" + [...refs].sort().join("+");
    let g = out.get(clave);
    if (!g) { g = { clave, menu: m.menu, mesas: [], referencias: [] }; out.set(clave, g); }
    suyos.forEach((p, i) => {
      if (g!.referencias.some((x) => x.clave === refs[i])) return;
      const e = p.elaboracion_id ? elab.get(p.elaboracion_id) : undefined;
      g!.referencias.push({ clave: refs[i], elaboracion: e, titulo: e?.titulo_hoja ?? e?.nombre ?? p.texto, componentes: e?.componentes ?? [], pax: new Map() });
    });
    g.mesas.push(m);
    if (g.menu !== m.menu) g.menu = null;
    suyos.forEach((p, i) => {
      const r = g!.referencias.find((x) => x.clave === refs[i]);
      if (r) r.pax.set(m.id, conMargen(pedidoPlato(p, m), totalMesa(m), "coctel"));
    });
  }
  // Orden de las hojas: por el número romano del menú (I, II, III, IV…); los sin menú, al final.
  const romano = (s: string | null) => {
    const m = (s ?? "").trim().match(/\b([IVXL]+)$/i);
    if (!m) return 999;
    const v: Record<string, number> = { I: 1, V: 5, X: 10, L: 50 };
    const r = m[1].toUpperCase().split("").map((c) => v[c]);
    return r.reduce((s2, n, i) => s2 + (r[i + 1] > n ? -n : n), 0);
  };
  return [...out.values()].sort((a, b) => romano(a.menu) - romano(b.menu));
}

/** Referencias de seguimiento de las hojas de producción del día: una por elaboración (salvo cócteles) y una por hoja de cóctel. */
export function refsHojas(mesas: Mesa[], platos: Plato[], elaboraciones: Elaboracion[]): string[] {
  // Solo hay hojas de producción para el cóctel (una por menú); los demás platos llevan su receta en «Recetas».
  return menusCoctel(mesas, platos, elaboraciones).map((m) => m.clave);
}

// ---------------------------------------------------------------- escandallos
export function rendimientoReal(r: Receta, ingredientes: Ingrediente[]): number {
  if (r.rendimiento && r.rendimiento > 0) return r.rendimiento;
  return ingredientes.filter((i) => i.unidad === "g" || i.unidad === "ml").reduce((s, i) => s + (i.cantidad ?? 0), 0);
}

export interface LineaEscalada { nombre: string; base: number | null; unidad: string; nota: string | null; exacto: number | null; practico: number | null }
export interface Escandallo { factor: number; lineas: LineaEscalada[]; objetivo: string }

/** `por: "g"` → objetivo en gramos de producto terminado; `por: "raciones"` → para N raciones (recetas escritas para N raciones). */
export function escalarReceta(r: Receta, ingredientes: Ingrediente[], objetivo: { por: "g" | "raciones"; valor: number }): Escandallo | null {
  let base = 0;
  if (objetivo.por === "g") base = rendimientoReal(r, ingredientes);
  else base = r.base_raciones ?? 1;
  if (!(base > 0)) return null;
  const factor = objetivo.valor / base;
  const lineas = [...ingredientes].sort((a, b) => a.orden - b.orden).map((i) => {
    const exacto = i.cantidad === null ? null : i.cantidad * factor;
    const practico = exacto === null ? null : i.unidad === "ud" ? arriba(exacto) : gramosPracticos(exacto);
    return { nombre: i.nombre, base: i.cantidad, unidad: i.unidad, nota: i.nota, exacto, practico };
  });
  return { factor, lineas, objetivo: objetivo.por === "g" ? `${Math.round(objetivo.valor)} g` : `${Math.round(objetivo.valor * 100) / 100} raciones` };
}

export interface Necesidad {
  /** Raciones con margen, ya redondeadas hacia arriba mesa a mesa (es lo que se cocina). */
  equivalentes: number;
  unidades: number;
  gramos: number | null;
  escandallo: Escandallo | null;
  componentes: { nombre: string; unidad: string; porPersona: number; total: number; nota?: string }[];
}

/** Lo que hay que producir de una elaboración sumando todas sus mesas. */
export function necesidad(g: Grupo, e: Elaboracion | undefined, receta: Receta | undefined, ingredientes: Ingrediente[]): Necesidad {
  const equivalentes = g.final;
  let gramos: number | null = null;
  let escandallo: Escandallo | null = null;
  if (e && receta) {
    if (e.racion_unidad === "g" && e.racion) {
      gramos = equivalentes * e.racion;
      escandallo = escalarReceta(receta, ingredientes, { por: "g", valor: gramos });
    } else if (e.racion_unidad === "racion" || receta.base_raciones) {
      escandallo = escalarReceta(receta, ingredientes, { por: "raciones", valor: equivalentes * (e.racion ?? 1) });
    }
  }
  const componentes = (e?.componentes ?? []).map((c) => {
    // Raciones con margen ya redondeadas hacia arriba (mesa a mesa) × cantidad por persona.
    const bruto = g.filas.reduce((s, f) => s + f.margen.final * c.por_persona, 0);
    const total = c.unidad === "ud" ? arriba(bruto) : gramosPracticos(bruto);
    return { nombre: c.nombre, unidad: c.unidad, porPersona: c.por_persona, total, nota: c.nota };
  });
  return { equivalentes, unidades: g.final, gramos, escandallo, componentes };
}

// ---------------------------------------------------------------- vajilla (office)
export type ClaveVajilla = "trinchero-frio" | "trinchero-caliente" | "sombrero-caliente" | "triangular" | "sin-asignar";
export const VAJILLA: { clave: ClaveVajilla; texto: string; temp: string }[] = [
  { clave: "trinchero-frio", texto: "Plato trinchero frío", temp: "Frío" },
  { clave: "trinchero-caliente", texto: "Plato trinchero caliente", temp: "Caliente" },
  { clave: "sombrero-caliente", texto: "Plato sombrero caliente", temp: "Caliente" },
  { clave: "triangular", texto: "Plato triangular (postres)", temp: "Según servicio" },
];

export function claveVajilla(e: Elaboracion | undefined): ClaveVajilla {
  if (!e || !e.tipo_plato) return "sin-asignar";
  if (e.tipo_plato === "triangular") return "triangular";
  if (e.temperatura === "frio") return e.tipo_plato === "trinchero" ? "trinchero-frio" : "sin-asignar";
  if (e.temperatura === "caliente") return e.tipo_plato === "trinchero" ? "trinchero-caliente" : "sombrero-caliente";
  return "sin-asignar";
}

export interface FilaVajilla { mesa: Mesa; clave: ClaveVajilla; nombre: string; platos: number; elaboracionId: string | null }
/** Platos que necesita office: entrantes, principales y postres con margen. El cóctel y el menú infantil no llevan plato de esta tabla. */
export function vajilla(mesas: Mesa[], platos: Plato[], elaboraciones: Elaboracion[]): FilaVajilla[] {
  const elab = new Map(elaboraciones.map((e) => [e.id, e]));
  const out: FilaVajilla[] = [];
  for (const g of agrupar(mesas, platos.filter((p) => p.categoria === "entrante" || p.categoria === "principal" || p.categoria === "postre"), elaboraciones)) {
    const e = g.elaboracionId ? elab.get(g.elaboracionId) : undefined;
    for (const f of g.filas) out.push({ mesa: f.mesa, clave: claveVajilla(e), nombre: g.nombre, platos: f.margen.final, elaboracionId: g.elaboracionId });
  }
  return out;
}

export function totalesVajilla(filas: FilaVajilla[]): Record<ClaveVajilla | "total", number> {
  const t = { "trinchero-frio": 0, "trinchero-caliente": 0, "sombrero-caliente": 0, triangular: 0, "sin-asignar": 0, total: 0 };
  for (const f of filas) { t[f.clave] += f.platos; t.total += f.platos; }
  return t;
}

// ---------------------------------------------------------------- comprobaciones
export interface Aviso { gravedad: "error" | "aviso" | "info"; texto: string; mesaId?: string; elaboracionId?: string }

export function comprobar(mesas: Mesa[], platos: Plato[], elaboraciones: Elaboracion[], recetas: Receta[]): Aviso[] {
  const out: Aviso[] = [];
  const elab = new Map(elaboraciones.map((e) => [e.id, e]));
  const rec = new Set(recetas.map((r) => r.id));
  for (const m of mesas) {
    const total = totalMesa(m);
    if (total === 0) out.push({ gravedad: "error", texto: `${m.nombre}: no tiene comensales.`, mesaId: m.id });
    if (m.comensales_orden != null && m.comensales_orden !== total)
      out.push({ gravedad: "aviso", texto: `${m.nombre}: la orden dice ${m.comensales_orden} comensales y los menús suman ${total} (${m.adultos} adultos + ${m.ninos} niños).`, mesaId: m.id });
    const suyos = platos.filter((p) => p.mesa_id === m.id);
    if (!suyos.length) out.push({ gravedad: "aviso", texto: `${m.nombre}: todavía no tiene platos.`, mesaId: m.id });
    const principales = suyos.filter((p) => p.categoria === "principal");
    const sumaPrincipales = principales.reduce((s, p) => s + (p.cantidad ?? 0), 0);
    if (principales.length && principales.every((p) => p.cantidad != null) && sumaPrincipales !== m.adultos)
      out.push({ gravedad: "aviso", texto: `${m.nombre}: ${m.adultos} adultos pero ${sumaPrincipales} principales elegidos (${principales.map((p) => p.cantidad).join(" + ")}).`, mesaId: m.id });
    if (m.intolerancias) out.push({ gravedad: "info", texto: `${m.nombre}: alergias/intolerancias — ${m.intolerancias}`, mesaId: m.id });
    for (const p of suyos) {
      const e = p.elaboracion_id ? elab.get(p.elaboracion_id) : undefined;
      if (!e) out.push({ gravedad: "aviso", texto: `${m.nombre}: «${p.texto}» no está vinculado a ninguna elaboración del catálogo.`, mesaId: m.id });
    }
  }
  const vistas = new Set<string>();
  for (const p of platos) {
    const e = p.elaboracion_id ? elab.get(p.elaboracion_id) : undefined;
    if (!e || vistas.has(e.id)) continue;
    vistas.add(e.id);
    if (e.categoria === "coctel" && !e.componentes.length)
      out.push({ gravedad: "aviso", texto: `«${e.nombre}» no tiene cantidades por persona (falta su hoja de producción).`, elaboracionId: e.id });
    for (const c of e.componentes) if (c.nota) out.push({ gravedad: "info", texto: `«${e.nombre}» · ${c.nombre}: ${c.nota}`, elaboracionId: e.id });
    if (e.categoria !== "coctel" && e.categoria !== "infantil" && (!e.tipo_plato || !e.temperatura))
      out.push({ gravedad: "aviso", texto: `«${e.nombre}» no tiene tipo de plato o temperatura para office.`, elaboracionId: e.id });
    if (e.categoria !== "infantil" && !e.receta_id) out.push({ gravedad: "info", texto: `«${e.nombre}» no tiene receta ni escandallo.`, elaboracionId: e.id });
    else if (e.receta_id && !rec.has(e.receta_id)) out.push({ gravedad: "error", texto: `«${e.nombre}» apunta a una receta que no existe.`, elaboracionId: e.id });
  }
  return out;
}
