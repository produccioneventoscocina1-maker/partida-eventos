// Relee las órdenes de servicio ya guardadas con el lector actual, a partir del PDF que se guardó al subirlas,
// para no tener que quitarlas y volver a subirlas cuando mejora el lector.
// Los servicios se actualizan EN SU SITIO (mismo id): así no se pierde el vínculo con las hojas de Coffee,
// las mesas ni las tareas de producción. Solo se añaden o se quitan los que de verdad aparecen o desaparecen.
import { supabase } from "./supabase";
import { parsearOds, VERSION_LECTURA } from "./ods";
import { lineasDePdf } from "./pdfTexto";
import { prepararServicios, type Area, type Equivalencia, type MenuFicha, type Regla, type ServicioPreparado } from "./servicios";
import { planificarRelectura, type ServicioViejo } from "./planRelectura";

export interface Referencias { reglas: Regla[]; equivalencias: Equivalencia[]; menus: MenuFicha[] }

export async function cargarReferencias(): Promise<Referencias> {
  const [r, e, m] = await Promise.all([
    supabase.from("reglas_clasificacion").select("patron,area,prioridad").eq("activa", true),
    supabase.from("equivalencias_menu").select("texto_ods,menu_id,area"),
    supabase.from("menus").select("id,nombre,area").eq("activo", true),
  ]);
  if (r.error || e.error || m.error) throw new Error("no se han podido cargar las reglas y los menús");
  return {
    reglas: (r.data ?? []) as Regla[],
    equivalencias: (e.data ?? []) as Equivalencia[],
    menus: (m.data ?? []) as MenuFicha[],
  };
}

// ---------------------------------------------------------------------
// relectura de una orden y de todas las pendientes
// ---------------------------------------------------------------------

async function cargarPdfjs() {
  const pdfjs = await import("pdfjs-dist");
  const worker = (await import("pdfjs-dist/build/pdf.worker.min.mjs?url")).default;
  pdfjs.GlobalWorkerOptions.workerSrc = worker;
  return pdfjs;
}

function fallo(e: unknown): never {
  throw new Error((e as { message?: string })?.message ?? "error desconocido");
}

export interface ResultadoRelectura { servicios: number; nuevos: number; quitados: number; sinCambios: boolean }

export async function releerOds(odsId: string, ref: Referencias): Promise<ResultadoRelectura> {
  // 1. el PDF guardado
  const o = await supabase.from("ods").select("id,nombre_reserva,documento_id").eq("id", odsId).single();
  if (o.error) fallo(o.error);
  if (!o.data.documento_id) throw new Error("esta orden no tiene guardado su PDF");
  const d = await supabase.from("documentos").select("storage_path").eq("id", o.data.documento_id).single();
  if (d.error) fallo(d.error);
  const bajada = await supabase.storage.from("documentos").download(d.data.storage_path);
  if (bajada.error) fallo(bajada.error);

  // 2. leerlo con el lector actual
  const pdfjs = await cargarPdfjs();
  const pdf = await pdfjs.getDocument({ data: new Uint8Array(await bajada.data.arrayBuffer()) }).promise;
  const ods = parsearOds(await lineasDePdf(pdf));
  const nuevos = prepararServicios(ods, ref.reglas, ref.equivalencias, ref.menus);

  // 3. lo guardado hasta ahora
  const v = await supabase
    .from("servicios")
    .select("id,fecha,hora_inicio,sala,funcion,menu_id,area,area_confirmada,servicio_lineas(orden,descripcion)")
    .eq("ods_id", odsId);
  if (v.error) fallo(v.error);
  const viejos: ServicioViejo[] = (v.data ?? []).map((x) => ({
    id: x.id as string, fecha: x.fecha as string, hora_inicio: x.hora_inicio as string | null,
    sala: x.sala as string | null, funcion: x.funcion as string | null, menu_id: x.menu_id as string | null,
    area: x.area as Area | null, area_confirmada: !!x.area_confirmada,
    platos: ((x.servicio_lineas ?? []) as { orden: number; descripcion: string }[])
      .sort((a, b) => a.orden - b.orden).map((l) => l.descripcion),
  }));

  // Si la lectura nueva no encuentra nada de comida pero había servicios, no se toca nada (por seguridad).
  if (!nuevos.length && viejos.length) {
    await marcarVersion(odsId);
    return { servicios: viejos.length, nuevos: 0, quitados: 0, sinCambios: true };
  }

  const idsMenus = [...new Set(viejos.map((x) => x.menu_id).filter((x): x is string => !!x))];
  let fichasAuto = new Set<string>();
  if (idsMenus.length) {
    const m = await supabase.from("menus").select("id,descripcion").in("id", idsMenus);
    if (m.error) fallo(m.error);
    fichasAuto = new Set((m.data ?? []).filter((x) => (x.descripcion as string | null)?.startsWith("Creada desde la orden de servicio.")).map((x) => x.id as string));
  }
  const plan = planificarRelectura(viejos, nuevos, fichasAuto);

  // 4. la orden
  const up = await supabase.from("ods").update({
    numero_contrato: ods.numeroContrato,
    nombre_reserva: ods.nombreReserva ?? o.data.nombre_reserva,
    cliente: ods.cliente,
    estado_reserva: ods.estadoReserva === "DEF" || ods.estadoReserva === "TEN" ? ods.estadoReserva : null,
    fecha_llegada: ods.fechaLlegada,
    fecha_salida: ods.fechaSalida,
    notas_generales: ods.intolerancias,
  }).eq("id", odsId);
  if (up.error) fallo(up.error);

  // 5. servicios que siguen: se actualizan en su sitio
  const idsFinales = new Map<ServicioPreparado, string>();
  for (const m of plan.mantener) {
    const s = m.nuevo;
    const r = await supabase.from("servicios").update({
      fecha: s.fecha, hora_inicio: s.horaInicio, hora_fin: s.horaFin, funcion: s.funcion, sala: s.sala || null,
      pax: s.pax, estado: s.estado, area: m.area, menu_texto: s.menuTexto, menu_id: m.menuId,
      intolerancias: s.intolerancias, notas: s.notas,
    }).eq("id", m.viejo.id);
    if (r.error) fallo(r.error);
    idsFinales.set(s, m.viejo.id);
  }
  // los que ya no aparecen
  if (plan.quitar.length) {
    const r = await supabase.from("servicios").delete().in("id", plan.quitar.map((x) => x.id));
    if (r.error) fallo(r.error);
  }
  // los que aparecen ahora
  if (plan.anadir.length) {
    const r = await supabase.from("servicios").insert(plan.anadir.map((s) => ({
      ods_id: odsId, fecha: s.fecha, hora_inicio: s.horaInicio, hora_fin: s.horaFin, funcion: s.funcion, sala: s.sala || null,
      pax: s.pax, estado: s.estado, area: s.area, area_confirmada: false, menu_texto: s.menuTexto, menu_id: s.menuId,
      intolerancias: s.intolerancias, notas: s.notas,
    }))).select("id");
    if (r.error) fallo(r.error);
    plan.anadir.forEach((s, i) => idsFinales.set(s, r.data[i].id as string));
  }

  // 6. platos y alertas de toda la orden, con la lectura nueva
  const conservados = plan.mantener.map((m) => m.viejo.id);
  if (conservados.length) {
    const r = await supabase.from("servicio_lineas").delete().in("servicio_id", conservados);
    if (r.error) fallo(r.error);
  }
  const platos = nuevos.flatMap((s) => s.platos.map((t, n) => ({ servicio_id: idsFinales.get(s), orden: n, descripcion: t })));
  if (platos.length) {
    const r = await supabase.from("servicio_lineas").insert(platos);
    if (r.error) fallo(r.error);
  }
  const borrar = await supabase.from("alertas").delete().eq("ods_id", odsId);
  if (borrar.error) fallo(borrar.error);
  const alertas = [
    ...ods.avisos.map((m) => ({ ods_id: odsId, servicio_id: null, severidad: "aviso", codigo: "lectura", mensaje: m })),
    ...nuevos.flatMap((s) => s.alertas.map((a) => ({
      ods_id: odsId, servicio_id: idsFinales.get(s), severidad: a.severidad, codigo: a.codigo, mensaje: a.mensaje,
    }))),
  ];
  if (alertas.length) {
    const r = await supabase.from("alertas").insert(alertas);
    if (r.error) fallo(r.error);
  }
  // solo al terminar todo: si algo falla a medias, la orden se vuelve a intentar la próxima vez
  await marcarVersion(odsId);
  return { servicios: nuevos.length, nuevos: plan.anadir.length, quitados: plan.quitar.length, sinCambios: false };
}

async function marcarVersion(odsId: string) {
  await supabase.from("ods").update({ lectura_version: VERSION_LECTURA }).eq("id", odsId);
}

let enCurso: Promise<ResumenActualizacion> | null = null;
export interface ResumenActualizacion { hechas: number; fallos: string[] }

/** Relee, una tras otra, las órdenes guardadas con una versión del lector anterior a la actual. */
export function actualizarLecturas(alProgreso?: (hecho: number, total: number) => void): Promise<ResumenActualizacion> {
  if (enCurso) return enCurso;
  enCurso = (async () => {
    const res: ResumenActualizacion = { hechas: 0, fallos: [] };
    const { data, error } = await supabase
      .from("ods").select("id,nombre_reserva")
      .lt("lectura_version", VERSION_LECTURA).not("documento_id", "is", null)
      .order("created_at", { ascending: false });
    if (error || !data?.length) return res;
    const ref = await cargarReferencias();
    alProgreso?.(0, data.length);
    for (const o of data) {
      try {
        await releerOds(o.id as string, ref);
        res.hechas++;
      } catch (e) {
        res.fallos.push(`${(o.nombre_reserva as string) ?? "Orden"}: ${(e as Error).message}`);
      }
      alProgreso?.(res.hechas + res.fallos.length, data.length);
    }
    return res;
  })().finally(() => { enCurso = null; });
  return enCurso;
}
