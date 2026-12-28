// Finger (u otro menú de Eventos) cuya orden no coincide con el menú normal: crea su ficha «… modificado · cliente dd-mm hh:mm».
// Es una copia de la ficha normal en la que:
//   · los platos que la orden no trae quedan marcados «no va» (se omiten en la hoja y se ocultan en el Excel);
//   · los platos nuevos de la orden entran con cantidad 0 y la nota «falta el gramaje» (hasta que se sepa su gramaje).
// Solo actúa en menús que tienen su lista de platos normales en `menu_platos_orden`.
import { supabase } from "./supabase";
import { clienteCorto } from "./coffeeModificado";
import { analizarConBase, buscarConocido, lineaDeAusente, menuMasParecido, type PlatoBase } from "./comparaMenu";
import { temporadaDe } from "./servicios";

export const DESCRIPCION_FINGER_AUTO = "Creada desde la orden de servicio.";
export const NOTA_PLATO_NUEVO = "Plato nuevo de la orden: falta el gramaje";

export interface ServicioParaComparar {
  id: string; fecha: string; hora_inicio: string | null; pax: number | null; menu_id: string | null;
  funcion?: string | null;
  ods: { nombre_reserva: string } | null;
}

interface LineaFicha {
  orden: number; grupo: string | null; componente: string; unidad: string; cantidad_por_pax: number; porcentaje: number;
  divisor: number; fila_plantilla: number | null; notas: string | null; revisada: boolean; receta_id: string | null;
  temporada: string | null; no_va: boolean;
}

function ok<T>(r: { data: unknown; error: unknown }): T {
  if (r.error) throw new Error((r.error as { message?: string }).message ?? "error");
  return r.data as T;
}

let turno: Promise<unknown> = Promise.resolve();

/** Devuelve true si cambió algún servicio (para que la pantalla recargue). Una llamada tras otra, nunca a la vez. */
export function crearFingersModificados(
  servicios: ServicioParaComparar[],
  platosOds: Record<string, string[]>,
): Promise<boolean> {
  const r = turno.catch(() => {}).then(() => crearFingersModificadosInterna(servicios, platosOds));
  turno = r;
  return r;
}

/**
 * Un servicio de Eventos con platos pero sin menú reconocido («FINGER ARTE»…) siempre lleva ficha: se parte del menú normal
 * más parecido y de ahí sale la ficha «… modificado» con los platos de la orden. Si ningún menú se parece (o trae muy pocos
 * platos), se hace una ficha propia con los platos de la orden (pedido del usuario, 28-12). Devuelve true si asignó alguno.
 */
async function asignarMenuMasParecido(servicios: ServicioParaComparar[], platosOds: Record<string, string[]>): Promise<boolean> {
  const sinMenu = servicios.filter((s) => !s.menu_id && !!s.pax && analizarConBase(platosOds[s.id] ?? [], []).nuevos.length > 0);
  if (!sinMenu.length) return false;
  const menus = ok<{ id: string; nombre: string }[] | null>(await supabase.from("menus").select("id,nombre").eq("area", "eventos").eq("activo", true)) ?? [];
  const normales = new Set(menus.filter((m) => !/modificado/i.test(m.nombre)).map((m) => m.id));
  const filas = ok<{ menu_id: string; texto: string; grupo: string | null; componente: string | null; opcional: boolean }[] | null>(
    await supabase.from("menu_platos_orden").select("menu_id,texto,grupo,componente,opcional").order("orden")) ?? [];
  const bases = new Map<string, PlatoBase[]>();
  for (const f of filas) {
    if (!normales.has(f.menu_id)) continue;
    const lista = bases.get(f.menu_id) ?? [];
    lista.push({ texto: f.texto, grupo: f.grupo, componente: f.componente, opcional: f.opcional });
    bases.set(f.menu_id, lista);
  }
  let cambio = false;
  for (const s of sinMenu) {
    const platos = platosOds[s.id];
    // con 5 platos o más se busca el menú normal más parecido; si no hay (o trae pocos platos), ficha propia con sus platos
    const id = (platos.length >= 5 ? menuMasParecido(platos, bases) : null) ?? (await crearFichaPropia(s, platos));
    ok<unknown>(await supabase.from("servicios").update({ menu_id: id }).eq("id", s.id).select("id"));
    s.menu_id = id;
    cambio = true;
  }
  return cambio;
}

/** Ficha nueva «Finger modificado · cliente dd-mm hh:mm» con solo los platos de la orden (ningún menú normal se le parece). */
async function crearFichaPropia(s: ServicioParaComparar, platos: string[]): Promise<string> {
  const nuevos = analizarConBase(platos, []).nuevos;
  const cliente = clienteCorto(s.ods?.nombre_reserva);
  const tipo = /finger/i.test(s.funcion ?? "") ? "Finger" : "Menú";
  const nombreBase = `${tipo} modificado · ${cliente} ${s.fecha.slice(8)}-${s.fecha.slice(5, 7)} ${(s.hora_inicio ?? "").slice(0, 5)}`.trim();
  const descripcion = `${DESCRIPCION_FINGER_AUTO} Menú propio de la orden: ${nuevos.map((x) => x.texto).join("; ")}.`;
  for (let n = 1; n <= 9; n++) {
    const nombre = n === 1 ? nombreBase : `${nombreBase} (${n})`;
    const hay = ok<{ id: string; descripcion: string | null }[] | null>(await supabase.from("menus").select("id,descripcion").eq("area", "eventos").eq("nombre", nombre)) ?? [];
    if (!hay.length) return crearFicha(null, nombre, descripcion, [], nuevos, [], []);
    if (hay[0].descripcion === descripcion) return hay[0].id;
  }
  throw new Error("No se ha podido crear la ficha del menú de la orden.");
}

async function crearFingersModificadosInterna(
  servicios: ServicioParaComparar[],
  platosOds: Record<string, string[]>,
): Promise<boolean> {
  const asignado = await asignarMenuMasParecido(servicios, platosOds);
  const idsMenus = [...new Set(servicios.map((s) => s.menu_id).filter((x): x is string => !!x))];
  if (!idsMenus.length) return asignado;
  const filasBase = ok<{ menu_id: string; orden: number; texto: string; grupo: string | null; componente: string | null; opcional: boolean }[] | null>(await supabase.from("menu_platos_orden").select("menu_id,orden,texto,grupo,componente,opcional").in("menu_id", idsMenus).order("orden")) ?? [];
  if (!filasBase.length) return asignado;
  const base = new Map<string, PlatoBase[]>();
  for (const f of filasBase) {
    const lista = base.get(f.menu_id) ?? [];
    lista.push({ texto: f.texto, grupo: f.grupo, componente: f.componente, opcional: f.opcional });
    base.set(f.menu_id, lista);
  }

  // temporadas de cada plato de la ficha (grupo → temporadas de sus líneas): un plato de la otra temporada ya se omite solo
  const temporadas = new Map<string, Map<string, Set<string | null>>>();
  for (const id of base.keys()) {
    const ls = ok<{ grupo: string | null; temporada: string | null }[] | null>(await supabase.from("menu_lineas").select("grupo,temporada").eq("menu_id", id)) ?? [];
    const porGrupo = new Map<string, Set<string | null>>();
    for (const l of ls) if (l.grupo) porGrupo.set(l.grupo, (porGrupo.get(l.grupo) ?? new Set<string | null>()).add(l.temporada));
    temporadas.set(id, porGrupo);
  }

  let cambio = asignado;
  for (const s of servicios) {
    const lista = s.menu_id ? base.get(s.menu_id) : undefined;
    const platos = platosOds[s.id] ?? [];
    if (!s.menu_id || !lista || !s.pax || platos.length < 5) continue; // sin platos leídos no se puede comparar
    const comp = analizarConBase(platos, lista);
    const nuevosPos = comp.nuevos;
    const nuevos = nuevosPos.map((x) => x.texto);
    // «faltan» solo cuenta si el plato tiene líneas en la ficha y no es de la otra temporada (alternativas como Pulpo/Dip no cuentan)
    const hoy = temporadaDe(s.fecha);
    const faltanFicha = comp.faltan.filter((f) => !!f.grupo); // todo lo que la orden no trae y tiene líneas: se marca «no va» en la copia
    const faltan = comp.faltan.filter((f) => {
      if (!f.grupo || f.opcional) return false; // un plato opcional (pulpo o dip) que no viene no es una modificación
      const ts = temporadas.get(s.menu_id!)?.get(f.grupo);
      return !(ts && ts.size > 0 && [...ts].every((x) => !!x && x !== hoy));
    });
    if (!nuevos.length && !faltan.length) continue;

    const normal = ok<{ id: string; nombre: string }>(await supabase.from("menus").select("id,nombre").eq("id", s.menu_id).single());
    const cliente = clienteCorto(s.ods?.nombre_reserva);
    const nombreBase = `${normal.nombre} modificado · ${cliente} ${s.fecha.slice(8)}-${s.fecha.slice(5, 7)} ${(s.hora_inicio ?? "").slice(0, 5)}`.trim();
    const descripcion = `${DESCRIPCION_FINGER_AUTO} Quita: ${faltan.map((f) => f.texto).join("; ") || "nada"}. Añade: ${nuevos.join("; ") || "nada"}.`;

    let menuId: string | null = null;
    for (let n = 1; n <= 9 && !menuId; n++) {
      const nombre = n === 1 ? nombreBase : `${nombreBase} (${n})`;
      const hay = ok<{ id: string; descripcion: string | null }[] | null>(await supabase.from("menus").select("id,descripcion").eq("area", "eventos").eq("nombre", nombre)) ?? [];
      if (!hay.length) {
        menuId = await crearFicha(s.menu_id, nombre, descripcion, faltanFicha, nuevosPos, lista, comp.posBase);
      } else if (hay[0].descripcion === descripcion) {
        menuId = hay[0].id; // ya se había creado igual (otro servicio con la misma modificación)
      }
    }
    if (!menuId) continue;
    ok<unknown>(await supabase.from("servicios").update({ menu_id: menuId }).eq("id", s.id).select("id"));
    cambio = true;
  }
  return cambio;
}

interface LineaConocida { componente: string; unidad: string; cantidad_por_pax: number; divisor: number; temporada?: string | null }

/**
 * Líneas de un plato que ya está en otro menú de Eventos (p. ej. la ensalada asiática del Finger 1): sus gramajes ya están dados.
 * Se busca por el nombre del plato entre los platos de los demás menús normales.
 */
async function lineasDeOtroMenu(
  plato: string, otros: { menu_id: string; texto: string; grupo: string | null; componente: string | null }[],
): Promise<{ grupo: string; lineas: LineaConocida[] } | null> {
  const o = buscarConocido(plato, otros);
  if (!o || !o.grupo) return null;
  const ls = ok<{ grupo: string | null; componente: string; unidad: string; cantidad_por_pax: number; divisor: number; temporada: string | null; no_va: boolean }[] | null>(
    await supabase.from("menu_lineas").select("grupo,componente,unidad,cantidad_por_pax,divisor,temporada,no_va").eq("menu_id", o.menu_id).eq("grupo", o.grupo).order("orden")) ?? [];
  const suyas = ls.filter((l) => !l.no_va && (!o.componente || l.componente === o.componente));
  return suyas.length ? { grupo: o.grupo, lineas: suyas.map((l) => ({ componente: l.componente, unidad: l.unidad, cantidad_por_pax: Number(l.cantidad_por_pax), divisor: Number(l.divisor), temporada: l.temporada })) } : null;
}

async function crearFicha(
  menuNormalId: string | null, nombre: string, descripcion: string, faltan: PlatoBase[], nuevos: { texto: string; pos: number }[],
  platosBase: PlatoBase[], posBase: number[],
): Promise<string> {
  // menuNormalId null = ficha propia: sin líneas de partida, solo los platos de la orden
  const lineas = menuNormalId ? ok<LineaFicha[]>(await supabase.from("menu_lineas")
    .select("orden,grupo,componente,unidad,cantidad_por_pax,porcentaje,divisor,fila_plantilla,notas,revisada,receta_id,temporada,no_va")
    .eq("menu_id", menuNormalId).order("orden")) : [];
  const nuevo = ok<{ id: string }>(await supabase.from("menus").insert({ nombre, area: "eventos", activo: true, descripcion }).select("id").single());
  const maxOrden = lineas.reduce((m, l) => Math.max(m, l.orden), 0);
  const copia = lineas.map((l) => ({
    ...l, menu_id: nuevo.id, no_va: l.no_va || lineaDeAusente(l, faltan),
  }));
  // platos nuevos: si son conocidos (otra ficha, gramajes ya dados) entran con sus cantidades; si no, a 0 «falta el gramaje»
  const conocidos = ok<{ texto: string; grupo: string; lineas: { componente: string; unidad: string; cantidad_por_pax: number; divisor: number }[] }[] | null>(
    await supabase.from("platos_conocidos").select("texto,grupo,lineas")) ?? [];
  type FilaNueva = { menu_id: string; orden: number; grupo: string; componente: string; unidad: string; cantidad_por_pax: number; porcentaje: number; divisor: number; fila_plantilla: null; notas: string | null; revisada: boolean; receta_id: null; temporada: null; no_va: boolean };
  // platos de los demás menús normales de Eventos (si el plato ya está en otro finger, se usan sus gramajes)
  const normales = new Set((ok<{ id: string; nombre: string }[] | null>(await supabase.from("menus").select("id,nombre").eq("area", "eventos").eq("activo", true)) ?? [])
    .filter((m) => m.id !== menuNormalId && !/modificado/i.test(m.nombre)).map((m) => m.id));
  const otros = (ok<{ menu_id: string; texto: string; grupo: string | null; componente: string | null }[] | null>(
    await supabase.from("menu_platos_orden").select("menu_id,texto,grupo,componente"))  ?? []).filter((p) => normales.has(p.menu_id));
  let orden = maxOrden;
  const rangoNuevo = new Map<number, number>(); // orden de cada línea nueva → posición de su plato en la orden
  const platosNuevos: FilaNueva[] = [];
  for (const n of nuevos) {
    const t = n.texto;
    const k = buscarConocido(t, conocidos) ?? (await lineasDeOtroMenu(t, otros));
    const filas: FilaNueva[] = k
      ? k.lineas.map((l) => ({
        menu_id: nuevo.id, orden: ++orden, grupo: k.grupo, componente: l.componente, unidad: l.unidad,
        cantidad_por_pax: l.cantidad_por_pax, porcentaje: 1, divisor: l.divisor, fila_plantilla: null, notas: null,
        revisada: false, receta_id: null, temporada: ((l as LineaConocida).temporada ?? null) as null, no_va: false,
      }))
      : [{
        menu_id: nuevo.id, orden: ++orden, grupo: t.length > 70 ? t.slice(0, 70) + "…" : t, componente: t, unidad: "ud",
        cantidad_por_pax: 0, porcentaje: 1, divisor: 1, fila_plantilla: null, notas: NOTA_PLATO_NUEVO, revisada: false,
        receta_id: null, temporada: null, no_va: false,
      }];
    for (const f of filas) rangoNuevo.set(f.orden, n.pos);
    platosNuevos.push(...filas);
  }

  // la ficha sigue el orden de la orden de servicio: cada línea va donde la orden pone su plato (lo que no viene, al final)
  const posDeLinea = (l: { grupo: string | null; componente: string }) => {
    const b = platosBase.findIndex((p, i) => posBase[i] >= 0 && !!p.grupo && l.grupo === p.grupo && (!p.componente || l.componente === p.componente));
    return b >= 0 ? posBase[b] : 1000;
  };
  const todas = [
    ...copia.map((l, i) => ({ l, rango: posDeLinea(l), seq: i })),
    ...platosNuevos.map((l, i) => ({ l, rango: rangoNuevo.get(l.orden) ?? 1000, seq: 100000 + i })),
  ].sort((a, b) => a.rango - b.rango || a.seq - b.seq);
  todas.forEach((x, i) => { x.l.orden = i + 1; });
  ok<unknown>(await supabase.from("menu_lineas").insert(todas.map((x) => x.l)).select("id"));
  // el mismo Excel que el menú normal (si ya tiene plantilla)
  if (menuNormalId) await supabase.storage.from("plantillas").copy(`eventos/${menuNormalId}.xlsx`, `eventos/${nuevo.id}.xlsx`);
  return nuevo.id;
}





