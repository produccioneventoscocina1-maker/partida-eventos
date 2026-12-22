// MESAS: lectura y escritura sobre las tablas mesa_* (y las órdenes de servicio que ya existen).
import { supabase } from "./supabase";
import type { Elaboracion, Estado, Ingrediente, Mesa, Plato, Receta } from "./mesasCalculo";
import { esMenuInfantil, interpretarLineas } from "./mesasInterpretar";
import { SEMILLA } from "./mesasSemilla";

type Respuesta = { data: unknown; error: { message: string } | null };
function datos<T>(r: Respuesta): T {
  if (r.error) throw new Error(r.error.message);
  return r.data as T;
}

export interface Logistica {
  id: string; mesa_id: string; titulo: string; material: string | null; bandejas: string | null; carros: string | null;
  distribucion: string | null; previas: string | null; montaje: string | null; observaciones: string | null; orden: number;
}
export interface Foto { id: string; mesa_id: string | null; logistica_id: string | null; ruta: string; descripcion: string | null }
export interface Carro { id: string; fecha: string; nombre: string; temperatura: "frio" | "caliente" | "ambiente"; ubicacion: string | null; observaciones: string | null }
export interface CarroLinea { id: string; carro_id: string; mesa_id: string | null; texto: string; cantidad: number | null; nota: string | null; orden: number }
export interface Seguimiento { fecha: string; tipo: "hoja" | "logistica" | "carro" | "vajilla"; ref: string; estado: Estado }
export interface Pendiente { id: string; fecha: string | null; texto: string; detalle: string | null; resuelto: boolean }

export interface Jornada {
  fecha: string;
  nombre: string;
  /** Solo las mesas que vienen de una orden de servicio subida en Gestión. */
  mesas: Mesa[];
  /** Mesas del día que no tienen orden de servicio en la aplicación (no se enseñan). */
  sinOrden: number;
  platos: Plato[];
  elaboraciones: Elaboracion[];
  recetas: Receta[];
  ingredientes: Ingrediente[];
  logistica: Logistica[];
  fotos: Foto[];
  carros: Carro[];
  carroLineas: CarroLinea[];
  seguimiento: Seguimiento[];
  pendientes: Pendiente[];
}

export async function cargarJornada(fecha: string): Promise<Jornada> {
  const [mesasR, elabR, recR, ingR, jorR, carR, segR, penR] = await Promise.all([
    supabase.from("mesas").select("*").eq("fecha", fecha).order("hora_inicio").order("nombre"),
    supabase.from("mesa_elaboraciones").select("*").order("nombre"),
    supabase.from("mesa_recetas").select("*").order("nombre"),
    supabase.from("mesa_receta_ingredientes").select("*").order("orden"),
    supabase.from("mesa_jornadas").select("*").eq("fecha", fecha),
    supabase.from("mesa_carros").select("*").eq("fecha", fecha).order("nombre"),
    supabase.from("mesa_seguimiento").select("*").eq("fecha", fecha),
    supabase.from("mesa_pendientes").select("*").eq("fecha", fecha).order("created_at"),
  ]);
  const todas = datos<Mesa[]>(mesasR);
  await vincularConOrdenes(fecha, todas);
  // Mesas se alimenta de Gestión → Órdenes de servicio: sin orden subida, la mesa no se ve.
  const mesas = todas.filter((m) => m.servicio_id);
  const sinOrden = todas.length - mesas.length;
  const ids = mesas.map((m) => m.id);
  const carros = datos<Carro[]>(carR);
  const [platosR, logR, fotR, linR] = await Promise.all([
    ids.length ? supabase.from("mesa_platos").select("*").in("mesa_id", ids).order("orden") : Promise.resolve({ data: [], error: null }),
    ids.length ? supabase.from("mesa_logistica").select("*").in("mesa_id", ids).order("orden") : Promise.resolve({ data: [], error: null }),
    ids.length ? supabase.from("mesa_fotos").select("*").in("mesa_id", ids) : Promise.resolve({ data: [], error: null }),
    carros.length ? supabase.from("mesa_carro_lineas").select("*").in("carro_id", carros.map((c) => c.id)).order("orden") : Promise.resolve({ data: [], error: null }),
  ]);
  return {
    fecha,
    nombre: datos<{ nombre: string }[]>(jorR)[0]?.nombre ?? "",
    mesas, sinOrden, carros,
    platos: datos<Plato[]>(platosR),
    elaboraciones: datos<Elaboracion[]>(elabR),
    recetas: datos<Receta[]>(recR),
    ingredientes: datos<Ingrediente[]>(ingR),
    logistica: datos<Logistica[]>(logR),
    fotos: datos<Foto[]>(fotR),
    carroLineas: datos<CarroLinea[]>(linR),
    seguimiento: datos<Seguimiento[]>(segR),
    pendientes: datos<Pendiente[]>(penR),
  };
}

const sinTildes = (s: string | null) => (s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

/**
 * Ata cada mesa sin orden a su orden de servicio (mismo número de contrato, mismo día y, si hay varias, misma sala).
 * Así, si se vuelve a subir una orden (que sustituye a la anterior), la mesa recupera su vínculo sola.
 * Solo el administrador puede guardar el vínculo; para los demás no pasa nada.
 */
async function vincularConOrdenes(fecha: string, mesas: Mesa[]): Promise<void> {
  const libres = mesas.filter((m) => !m.servicio_id && m.contrato);
  if (!libres.length) return;
  try {
    const ods = datos<{ id: string; numero_contrato: string | null }[]>(
      await supabase.from("ods").select("id,numero_contrato").in("numero_contrato", [...new Set(libres.map((m) => m.contrato as string))]),
    );
    if (!ods.length) return;
    const sv = datos<{ id: string; ods_id: string; sala: string | null; menu_texto: string | null; area: string | null }[]>(
      await supabase.from("servicios").select("id,ods_id,sala,menu_texto,area").eq("fecha", fecha).in("ods_id", ods.map((o) => o.id)).order("hora_inicio"),
    );
    for (const m of libres) {
      const odsId = ods.find((o) => o.numero_contrato === m.contrato)?.id;
      const delContrato = sv.filter((s) => s.ods_id === odsId && s.area !== "coffees");
      const adultos = delContrato.filter((s) => !esMenuInfantil(s.menu_texto));
      const elegido = adultos.find((s) => sinTildes(s.sala) === sinTildes(m.sala)) ?? adultos[0] ?? delContrato[0];
      if (!elegido) continue;
      const r = await supabase.from("mesas").update({ servicio_id: elegido.id }).eq("id", m.id);
      if (!r.error) m.servicio_id = elegido.id;
    }
  } catch {
    // Sin permiso o sin red: la mesa sigue sin enseñarse hasta que se pueda vincular.
  }
}

/** Días con órdenes de servicio subidas en Gestión (salvo coffees) o con mesas ya vinculadas, del más reciente al más antiguo. */
export async function fechasConMesas(): Promise<string[]> {
  const [a, b] = await Promise.all([
    supabase.from("mesas").select("fecha").not("servicio_id", "is", null).order("fecha", { ascending: false }).limit(300),
    supabase.from("servicios").select("fecha").neq("area", "coffees").order("fecha", { ascending: false }).limit(300),
  ]);
  const todas = [...datos<{ fecha: string }[]>(a), ...datos<{ fecha: string }[]>(b)].map((x) => x.fecha);
  return [...new Set(todas)].sort().reverse();
}

// ---------------------------------------------------------------- escritura genérica
export type Tabla =
  | "mesas" | "mesa_platos" | "mesa_elaboraciones" | "mesa_recetas" | "mesa_receta_ingredientes" | "mesa_logistica"
  | "mesa_fotos" | "mesa_carros" | "mesa_carro_lineas" | "mesa_pendientes" | "mesa_jornadas";

export async function insertar<T = { id: string }>(tabla: Tabla, fila: Record<string, unknown> | Record<string, unknown>[]): Promise<T[]> {
  return datos<T[]>(await supabase.from(tabla).insert(fila).select());
}
export async function actualizar(tabla: Tabla, id: string, cambio: Record<string, unknown>): Promise<void> {
  datos(await supabase.from(tabla).update(cambio).eq("id", id));
}
export async function borrar(tabla: Tabla, id: string): Promise<void> {
  datos(await supabase.from(tabla).delete().eq("id", id));
}
export async function guardarJornada(fecha: string, nombre: string): Promise<void> {
  datos(await supabase.from("mesa_jornadas").upsert({ fecha, nombre }, { onConflict: "fecha" }));
}
export async function guardarEstado(fecha: string, tipo: Seguimiento["tipo"], ref: string, estado: Estado, usuario: string | null): Promise<void> {
  datos(await supabase.from("mesa_seguimiento").upsert(
    { fecha, tipo, ref, estado, actualizado_por: usuario, updated_at: new Date().toISOString() },
    { onConflict: "fecha,tipo,ref" },
  ));
}

// ---------------------------------------------------------------- fotos
export async function subirFoto(fichero: File, mesaId: string, logisticaId: string | null, descripcion: string): Promise<void> {
  const extension = (fichero.name.split(".").pop() ?? "jpg").toLowerCase().replace(/[^a-z0-9]/g, "");
  const ruta = `${mesaId}/${crypto.randomUUID()}.${extension || "jpg"}`;
  const s = await supabase.storage.from("mesas").upload(ruta, fichero, { contentType: fichero.type || undefined });
  if (s.error) throw new Error(s.error.message);
  await insertar("mesa_fotos", { mesa_id: mesaId, logistica_id: logisticaId, ruta, descripcion: descripcion || null });
}
export async function urlFoto(ruta: string): Promise<string | null> {
  const r = await supabase.storage.from("mesas").createSignedUrl(ruta, 3600);
  return r.data?.signedUrl ?? null;
}
export async function borrarFoto(f: Foto): Promise<void> {
  await supabase.storage.from("mesas").remove([f.ruta]);
  await borrar("mesa_fotos", f.id);
}

// ---------------------------------------------------------------- órdenes de servicio existentes
export interface CandidatoOrden {
  clave: string; odsId: string; nombre: string; contrato: string | null; sala: string | null;
  horaInicio: string | null; horaFin: string | null; adultos: number; ninos: number; intolerancias: string | null; notas: string | null;
  servicios: { id: string; infantil: boolean; lineas: string[] }[];
}

/** Servicios del día que aún no son mesa (se junta el menú de adultos y el infantil de la misma reserva y sala). */
export async function ordenesDelDia(fecha: string, yaVinculados: Set<string>): Promise<CandidatoOrden[]> {
  const s = datos<{ id: string; ods_id: string; sala: string | null; hora_inicio: string | null; hora_fin: string | null; pax: number | null; area: string | null; menu_texto: string | null; intolerancias: string | null; notas: string | null; ods: { nombre_reserva: string; numero_contrato: string | null } | null }[]>(
    await supabase.from("servicios").select("*, ods(nombre_reserva,numero_contrato)").eq("fecha", fecha).order("hora_inicio"),
  );
  const libres = s.filter((x) => x.area !== "coffees" && !yaVinculados.has(x.id));
  if (!libres.length) return [];
  const lineas = datos<{ servicio_id: string; descripcion: string; orden: number }[]>(
    await supabase.from("servicio_lineas").select("servicio_id,descripcion,orden").in("servicio_id", libres.map((x) => x.id)).order("orden"),
  );
  const grupos = new Map<string, CandidatoOrden>();
  for (const x of libres) {
    const clave = `${x.ods_id}|${x.sala ?? ""}`;
    let g = grupos.get(clave);
    if (!g) {
      g = { clave, odsId: x.ods_id, nombre: x.ods?.nombre_reserva ?? "Sin nombre", contrato: x.ods?.numero_contrato ?? null, sala: x.sala, horaInicio: x.hora_inicio, horaFin: x.hora_fin, adultos: 0, ninos: 0, intolerancias: null, notas: null, servicios: [] };
      grupos.set(clave, g);
    }
    const infantil = esMenuInfantil(x.menu_texto);
    if (infantil) g.ninos += x.pax ?? 0; else g.adultos += x.pax ?? 0;
    g.intolerancias = g.intolerancias ?? x.intolerancias;
    g.notas = g.notas ?? x.notas;
    g.servicios.push({ id: x.id, infantil, lineas: lineas.filter((l) => l.servicio_id === x.id).map((l) => l.descripcion) });
  }
  return [...grupos.values()];
}

export async function crearMesaDeOrden(fecha: string, c: CandidatoOrden, elaboraciones: Elaboracion[]): Promise<void> {
  const [mesa] = await insertar<Mesa>("mesas", {
    fecha, nombre: c.nombre, sala: c.sala, hora_inicio: c.horaInicio, hora_fin: c.horaFin, adultos: c.adultos, ninos: c.ninos,
    comensales_orden: c.adultos + c.ninos, contrato: c.contrato, intolerancias: c.intolerancias, observaciones: c.notas,
    servicio_id: c.servicios.find((x) => !x.infantil)?.id ?? c.servicios[0]?.id ?? null,
  });
  const filas = c.servicios.flatMap((sv) => interpretarLineas(sv.lineas, sv.infantil, elaboraciones))
    .map((p, orden) => ({ mesa_id: mesa.id, categoria: p.categoria, elaboracion_id: p.elaboracion_id, texto: p.texto, cantidad: p.cantidad, orden }));
  if (filas.length) await insertar("mesa_platos", filas);
}

// ---------------------------------------------------------------- datos iniciales (solo administrador)
/** Carga las recetas facilitadas y el catálogo de elaboraciones. No repite lo que ya está. */
export async function cargarDatosIniciales(): Promise<string> {
  type R = { nombre: string; id: string };
  const recetasEx = datos<R[]>(await supabase.from("mesa_recetas").select("id,nombre"));
  const idReceta = new Map(recetasEx.map((r) => [r.nombre, r.id]));
  for (const r of SEMILLA.recetas) {
    if (idReceta.has(r.nombre)) continue;
    const { ingredientes, ...resto } = r;
    const [nueva] = await insertar<R>("mesa_recetas", resto);
    idReceta.set(r.nombre, nueva.id);
    await insertar("mesa_receta_ingredientes", ingredientes.map((i: Record<string, unknown>, orden: number) => ({ ...i, receta_id: nueva.id, orden })));
  }
  const elabEx = datos<R[]>(await supabase.from("mesa_elaboraciones").select("id,nombre"));
  const idElab = new Map(elabEx.map((e) => [e.nombre, e.id]));
  const nuevas = SEMILLA.elaboraciones.filter((e: { nombre: string }) => !idElab.has(e.nombre));
  if (nuevas.length) {
    const creadas = await insertar<R>("mesa_elaboraciones", nuevas.map(({ receta, ...e }: { receta: string | null }) => ({ ...e, receta_id: receta ? idReceta.get(receta) ?? null : null })));
    for (const c of creadas) idElab.set(c.nombre, c.id);
  }
  return `Cargado: ${SEMILLA.recetas.length - recetasEx.length > 0 ? SEMILLA.recetas.length - recetasEx.length : 0} recetas nuevas y ${nuevas.length} elaboraciones nuevas en el catálogo.`;
}

// ---------------------------------------------------------------- avisos de otros dispositivos
export function escuchar(alCambiar: () => void): () => void {
  let reloj: number | undefined;
  const avisar = () => { window.clearTimeout(reloj); reloj = window.setTimeout(alCambiar, 500); };
  let canal = supabase.channel("mesas");
  for (const tabla of ["mesas", "mesa_platos", "mesa_seguimiento", "mesa_carros", "mesa_carro_lineas", "mesa_logistica", "mesa_fotos", "mesa_pendientes"])
    canal = canal.on("postgres_changes", { event: "*", schema: "public", table: tabla }, avisar);
  canal.subscribe();
  return () => { window.clearTimeout(reloj); void supabase.removeChannel(canal); };
}
