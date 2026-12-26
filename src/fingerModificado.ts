// Finger (u otro menú de Eventos) cuya orden no coincide con el menú normal: crea su ficha «… modificado · cliente dd-mm hh:mm».
// Es una copia de la ficha normal en la que:
//   · los platos que la orden no trae quedan marcados «no va» (se omiten en la hoja y se ocultan en el Excel);
//   · los platos nuevos de la orden entran con cantidad 0 y la nota «falta el gramaje» (hasta que se sepa su gramaje).
// Solo actúa en menús que tienen su lista de platos normales en `menu_platos_orden`.
import { supabase } from "./supabase";
import { clienteCorto } from "./coffeeModificado";
import { buscarConocido, compararConBase, lineaDeAusente, type PlatoBase } from "./comparaMenu";
import { temporadaDe } from "./servicios";

export const DESCRIPCION_FINGER_AUTO = "Creada desde la orden de servicio.";
export const NOTA_PLATO_NUEVO = "Plato nuevo de la orden: falta el gramaje";

export interface ServicioParaComparar {
  id: string; fecha: string; hora_inicio: string | null; pax: number | null; menu_id: string | null;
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

async function crearFingersModificadosInterna(
  servicios: ServicioParaComparar[],
  platosOds: Record<string, string[]>,
): Promise<boolean> {
  const idsMenus = [...new Set(servicios.map((s) => s.menu_id).filter((x): x is string => !!x))];
  if (!idsMenus.length) return false;
  const filasBase = ok<{ menu_id: string; orden: number; texto: string; grupo: string | null; componente: string | null; opcional: boolean }[] | null>(await supabase.from("menu_platos_orden").select("menu_id,orden,texto,grupo,componente,opcional").in("menu_id", idsMenus).order("orden")) ?? [];
  if (!filasBase.length) return false;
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

  let cambio = false;
  for (const s of servicios) {
    const lista = s.menu_id ? base.get(s.menu_id) : undefined;
    const platos = platosOds[s.id] ?? [];
    if (!s.menu_id || !lista || !s.pax || platos.length < 5) continue; // sin platos leídos no se puede comparar
    const comp = compararConBase(platos, lista);
    const nuevos = comp.nuevos;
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
        menuId = await crearFicha(s.menu_id, nombre, descripcion, faltanFicha, nuevos);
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

async function crearFicha(
  menuNormalId: string, nombre: string, descripcion: string, faltan: PlatoBase[], nuevos: string[],
): Promise<string> {
  const lineas = ok<LineaFicha[]>(await supabase.from("menu_lineas")
    .select("orden,grupo,componente,unidad,cantidad_por_pax,porcentaje,divisor,fila_plantilla,notas,revisada,receta_id,temporada,no_va")
    .eq("menu_id", menuNormalId).order("orden"));
  const nuevo = ok<{ id: string }>(await supabase.from("menus").insert({ nombre, area: "eventos", activo: true, descripcion }).select("id").single());
  const maxOrden = lineas.reduce((m, l) => Math.max(m, l.orden), 0);
  const copia = lineas.map((l) => ({
    ...l, menu_id: nuevo.id, no_va: l.no_va || lineaDeAusente(l, faltan),
  }));
  // platos nuevos: si son conocidos (otra ficha, gramajes ya dados) entran con sus cantidades; si no, a 0 «falta el gramaje»
  const conocidos = ok<{ texto: string; grupo: string; lineas: { componente: string; unidad: string; cantidad_por_pax: number; divisor: number }[] }[] | null>(
    await supabase.from("platos_conocidos").select("texto,grupo,lineas")) ?? [];
  type FilaNueva = { menu_id: string; orden: number; grupo: string; componente: string; unidad: string; cantidad_por_pax: number; porcentaje: number; divisor: number; fila_plantilla: null; notas: string | null; revisada: boolean; receta_id: null; temporada: null; no_va: boolean };
  let orden = maxOrden;
  const platosNuevos = nuevos.flatMap((t): FilaNueva[] => {
    const k = buscarConocido(t, conocidos);
    if (k) {
      return k.lineas.map((l) => ({
        menu_id: nuevo.id, orden: ++orden, grupo: k.grupo, componente: l.componente, unidad: l.unidad,
        cantidad_por_pax: l.cantidad_por_pax, porcentaje: 1, divisor: l.divisor, fila_plantilla: null, notas: null,
        revisada: false, receta_id: null, temporada: null, no_va: false,
      }));
    }
    return [{
      menu_id: nuevo.id, orden: ++orden, grupo: t.length > 70 ? t.slice(0, 70) + "…" : t, componente: t, unidad: "ud",
      cantidad_por_pax: 0, porcentaje: 1, divisor: 1, fila_plantilla: null, notas: NOTA_PLATO_NUEVO, revisada: false,
      receta_id: null, temporada: null, no_va: false,
    }];
  });  ok<unknown>(await supabase.from("menu_lineas").insert([...copia, ...platosNuevos]).select("id"));
  // el mismo Excel que el menú normal (si ya tiene plantilla)
  await supabase.storage.from("plantillas").copy(`eventos/${menuNormalId}.xlsx`, `eventos/${nuevo.id}.xlsx`);
  return nuevo.id;
}





