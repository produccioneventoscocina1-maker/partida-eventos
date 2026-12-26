// Lectura y escritura del módulo Coffee sobre las tablas que ya existen en Supabase.
import { supabase } from "./supabase";
import {
  cantidadLinea, horasEn, lunesDe, segunOrden, sumarDias,
  type HojaLinea, type Ingrediente, type Marca, type MenuLinea, type Receta, type Servicio, type Tarea,
} from "./coffeeReglas";
import type { Existencia, Formato } from "./totalesCoffee";
import { clienteCorto, esCoffeePropio, lineasDeCoffeeModificado } from "./coffeeModificado";

export interface Hoja { id: string; estado: string; version: number }
export interface Reserva { id: string; nombre_reserva: string; documento_id: string | null; numero_contrato: string | null; notas_generales: string | null }
export interface Menu { id: string; nombre: string; descripcion?: string | null }

export interface Semana {
  hoja: Hoja | null;
  lineas: HojaLinea[];
  servicios: Servicio[];
  reservas: Reserva[];
  recetas: Receta[];
  ingredientes: Ingrediente[];
  tareas: Tarea[];
  menus: Menu[];
  menuLineas: MenuLinea[];
  platos: { servicio_id: string; descripcion: string }[];
  formatos: Formato[];
  existencias: Existencia[];
}

type Respuesta = { data: unknown; error: { message: string } | null };
function datos<T>(r: Respuesta): T {
  if (r.error) throw new Error(r.error.message);
  return r.data as T;
}

export async function cargarSemana(lunes: string, esAdmin: boolean): Promise<Semana> {
  const domingo = sumarDias(lunes, 6);
  const [hojas, servicios, recetas, ingredientes, tareas] = await Promise.all([
    supabase.from("hojas_produccion").select("id,estado,version").eq("area", "coffees").eq("semana_inicio", lunes)
      .order("version", { ascending: false }).limit(1),
    supabase.from("servicios").select("*").eq("area", "coffees").gte("fecha", lunes).lte("fecha", domingo)
      .order("fecha").order("hora_inicio"),
    supabase.from("recetas").select("*"),
    supabase.from("receta_ingredientes").select("*").order("orden"),
    supabase.from("receta_tareas").select("*").order("orden"),
  ]);
  const hoja = datos<Hoja[]>(hojas)[0] ?? null;
  const listaServicios = datos<Servicio[]>(servicios);
  const lineas = hoja
    ? datos<HojaLinea[]>(await supabase.from("hoja_lineas").select("*").eq("hoja_id", hoja.id).order("orden"))
    : [];
  const idsOds = [...new Set(listaServicios.map((s) => s.ods_id))];
  const reservas = idsOds.length
    ? datos<Reserva[]>(await supabase.from("ods").select("id,nombre_reserva,documento_id,numero_contrato,notas_generales").in("id", idsOds))
    : [];
  // Las fichas de menú solo las puede leer el administrador (regla ya existente).
  let menus: Menu[] = [];
  let menuLineas: MenuLinea[] = [];
  if (esAdmin) {
    menus = datos<Menu[]>(await supabase.from("menus").select("id,nombre,descripcion").eq("area", "coffees").eq("activo", true).order("nombre"));
    if (menus.length)
      menuLineas = datos<MenuLinea[]>(await supabase.from("menu_lineas").select("*").in("menu_id", menus.map((m) => m.id)).order("orden"));
  }
  const idsServicios = listaServicios.map((s) => s.id);
  const platos = idsServicios.length
    ? datos<Semana["platos"]>(await supabase.from("servicio_lineas").select("servicio_id,descripcion").in("servicio_id", idsServicios).order("orden"))
    : [];
  // Presentaciones de compra: solo las lee el administrador.
  const formatos = esAdmin ? datos<Formato[]>(await supabase.from("formatos_compra").select("producto,rinde,presentacion")) : [];
  const existencias = esAdmin ? datos<Existencia[]>(await supabase.from("inventario_coffee").select("producto,unidad,hay,minimo,contado_at")) : [];
  return {
    hoja, lineas, servicios: listaServicios, reservas, menus, menuLineas, platos, formatos, existencias,
    recetas: datos<Receta[]>(recetas),
    ingredientes: datos<Ingrediente[]>(ingredientes),
    tareas: datos<Tarea[]>(tareas),
  };
}

let cola: Promise<unknown> = Promise.resolve();

/**
 * Carga la semana y, para el administrador, calcula sola las cantidades de los coffees que aún no las
 * tienen: lo que ya viene en la orden de servicio no hay que volver a meterlo. Se hace de una en una
 * para no crear líneas repetidas si llegan dos cargas seguidas.
 */
export function cargarSemanaAlDia(lunes: string, esAdmin: boolean): Promise<Semana> {
  const turno = cola.then(async () => {
    let s = await cargarSemana(lunes, esAdmin);
    // Coffees modificados: la ficha se monta sola con los platos de la orden.
    const cambiados = esAdmin ? await crearFichasModificadas(s) : [];
    if (cambiados.length) {
      s = await cargarSemana(lunes, esAdmin);
      // los que ya tenían líneas de la ficha anterior (p. ej. «Completo 1» con 50 chapatas): se cambian a las de la ficha nueva
      if (s.hoja) await sincronizarHoja(lunes, s, s.servicios.filter((x) => cambiados.includes(x.id)));
      s = await cargarSemana(lunes, esAdmin);
    }
    const faltan = !esAdmin ? [] : s.servicios.filter((x) => x.pax
      && s.menuLineas.some((m) => m.menu_id === x.menu_id)
      && !s.lineas.some((l) => l.servicio_id === x.id));
    if (!faltan.length) return s;
    await sincronizarHoja(lunes, s, faltan);
    return cargarSemana(lunes, esAdmin);
  });
  cola = turno.catch(() => {});
  return turno;
}

const DESCRIPCION_AUTO = "Creada desde la orden de servicio.";

/** Líneas de la orden que no son platos (precios, horas, notas de cancelación, un buffet entero): no se toca nada con ellas. */
const lecturaDudosa = (platos: string[]) =>
  platos.length > 12 || platos.some((p) => /\bEUR\b|per person|\d{1,2}:\d{2}|\bnotes?\b|cancel|buffet|show ?cooking/i.test(p));

type LineaBase = { componente: string; unidad: string; cantidad_por_pax: number };
const clave = (l: LineaBase) => `${l.componente}|${l.unidad}|${Math.round(Number(l.cantidad_por_pax) * 1e4) / 1e4}`;
const firma = (l: LineaBase[]) => l.map(clave).sort().join("¦");
const texto = (l: LineaBase) => `${l.componente} ${Number(l.cantidad_por_pax)} ${l.unidad}`;

/** Qué cambia la orden respecto a la receta base, para dejarlo escrito en la ficha. */
function cambiosFrente(base: LineaBase[], nuevas: LineaBase[]): string {
  const alta = nuevas.filter((n) => !base.some((b) => clave(b) === clave(n)));
  const baja = base.filter((b) => !nuevas.some((n) => clave(b) === clave(n)));
  const partes: string[] = [];
  for (const n of alta) {
    const antes = baja.find((b) => b.componente === n.componente && b.unidad === n.unidad);
    partes.push(antes ? `${texto(n)} (base: ${Number(antes.cantidad_por_pax)})` : `${texto(n)} (nuevo)`);
  }
  for (const b of baja) if (!alta.some((n) => n.componente === b.componente && n.unidad === b.unidad)) partes.push(`${b.componente} (se quita)`);
  return partes.join("; ");
}

/**
 * Todo coffee que no sea exactamente uno de los tres establecidos (Básico, Completo 1, Completo 2) lleva su propia ficha
 * «Coffee modificado · cliente dd-mm hh:mm», hecha con los platos de la orden. Se mira lo que lleva (platos y cantidades,
 * como el «50X chapatita» de 25 pax), no el nombre: un «Completo 1» con una cantidad distinta también es modificado.
 * Si lo que trae la orden es justo una de las tres recetas, se usa esa. Devuelve los servicios cuya ficha cambió.
 */
export async function crearFichasModificadas(semana: Semana): Promise<string[]> {
  const esDeLaCarta = (id: string | null) => !!id && semana.menus.some((m) => m.id === id && !/^Coffee modificado/i.test(m.nombre));
  const pendientes = semana.servicios.filter((x) => x.pax
    && ((!x.menu_id && esCoffeePropio(x.menu_texto)) || esDeLaCarta(x.menu_id))
    && semana.platos.some((p) => p.servicio_id === x.id));
  const cambiados: string[] = [];
  if (!pendientes.length) return cambiados;
  const establecidos = datos<{ id: string; nombre: string }[]>(
    await supabase.from("menus").select("id,nombre").eq("area", "coffees").not("nombre", "ilike", "Coffee modificado%"),
  );
  const lineasEstablecidas = establecidos.length
    ? datos<(LineaBase & { menu_id: string })[]>(
        await supabase.from("menu_lineas").select("menu_id,componente,unidad,cantidad_por_pax").in("menu_id", establecidos.map((m) => m.id)),
      )
    : [];
  const deLaCarta = (id: string) => lineasEstablecidas.filter((l) => l.menu_id === id);
  for (const x of pendientes) {
    const platos = semana.platos.filter((p) => p.servicio_id === x.id).map((p) => p.descripcion);
    if (x.menu_id && lecturaDudosa(platos)) continue; // la orden se leyó mal: no se toca una ficha que ya estaba puesta
    const { lineas, sinReceta } = lineasDeCoffeeModificado(platos, semana.recetas, x.pax);
    if (!lineas.length) continue;
    const actual = x.menu_id ? establecidos.find((m) => m.id === x.menu_id) : undefined;
    if (actual && firma(deLaCarta(actual.id)) === firma(lineas)) continue; // es justo el de la carta: nada que hacer
    const igualA = establecidos.find((m) => firma(deLaCarta(m.id)) === firma(lineas));
    if (igualA) {
      datos(await supabase.from("servicios").update({ menu_id: igualA.id }).eq("id", x.id));
      cambiados.push(x.id);
      continue;
    }
    const cambios = actual ? cambiosFrente(deLaCarta(actual.id), lineas) : "";
    const cliente = clienteCorto(semana.reservas.find((r) => r.id === x.ods_id)?.nombre_reserva);
    const base = `Coffee modificado · ${cliente} ${x.fecha.slice(8)}-${x.fecha.slice(5, 7)} ${(x.hora_inicio ?? "").slice(0, 5)}`.trim();

    let menuId: string | null = null;
    for (let n = 1; n <= 9 && !menuId; n++) {
      const nombre = n === 1 ? base : `${base} (${n})`;
      const hay = datos<{ id: string }[]>(await supabase.from("menus").select("id").eq("area", "coffees").eq("nombre", nombre));
      if (!hay.length) {
        const nuevo = datos<{ id: string }>(await supabase.from("menus").insert({
          nombre, area: "coffees", activo: true,
          descripcion: [
            DESCRIPCION_AUTO,
            actual && cambios ? `Parte de «${actual.nombre}». Cambios: ${cambios}.` : "",
            sinReceta.length ? `Revisa: ${sinReceta.join("; ")}.` : "",
          ].filter(Boolean).join(" "),
        }).select("id").single());
        datos(await supabase.from("menu_lineas").insert(lineas.map((l) => ({ ...l, menu_id: nuevo.id, divisor: 1 }))));
        menuId = nuevo.id;
      } else {
        const propias = datos<LineaBase[]>(
          await supabase.from("menu_lineas").select("componente,unidad,cantidad_por_pax").eq("menu_id", hay[0].id),
        );
        if (firma(propias) === firma(lineas)) menuId = hay[0].id;
      }
    }
    if (!menuId) continue;
    datos(await supabase.from("servicios").update({ menu_id: menuId }).eq("id", x.id));
    cambiados.push(x.id);
  }
  return cambiados;
}

/** Semanas que tienen algún coffee, con cuántos, de la más reciente a la más antigua. */
export async function semanasConCoffee(): Promise<{ lunes: string; cuantos: number }[]> {
  const filas = datos<{ fecha: string }[]>(
    await supabase.from("servicios").select("fecha").eq("area", "coffees").order("fecha", { ascending: false }).limit(200),
  );
  const cuenta = new Map<string, number>();
  for (const f of filas) cuenta.set(lunesDe(f.fecha), (cuenta.get(lunesDe(f.fecha)) ?? 0) + 1);
  return [...cuenta].map(([lunes, cuantos]) => ({ lunes, cuantos }));
}
/** Guarda solo lo que cambia (lo que hay o el mínimo), sin pisar el resto de la fila. */
export async function guardarExistencia(cambio: Partial<Existencia> & { producto: string; unidad: string }): Promise<void> {
  datos(await supabase.from("inventario_coffee").upsert(cambio, { onConflict: "producto,unidad" }));
}

export async function cargarMarcas(idsServicios: string[]): Promise<Marca[]> {
  if (!idsServicios.length) return [];
  return datos<Marca[]>(await supabase.from("produccion_tareas").select("servicio_id,tarea_id,hecha").in("servicio_id", idsServicios));
}

export interface MarcaProducto { hoja_linea_id: string; turno: string; hecho: boolean }

export async function cargarMarcasProducto(idsLineas: string[]): Promise<MarcaProducto[]> {
  if (!idsLineas.length) return [];
  return datos<MarcaProducto[]>(await supabase.from("produccion_productos").select("hoja_linea_id,turno,hecho").in("hoja_linea_id", idsLineas));
}

export async function guardarMarcaProducto(m: MarcaProducto): Promise<void> {
  datos(await supabase.from("produccion_productos").upsert(m, { onConflict: "hoja_linea_id,turno" }));
}

export async function guardarMarca(m: Marca): Promise<void> {
  datos(await supabase.from("produccion_tareas").upsert(m, { onConflict: "servicio_id,tarea_id" }));
}

async function hojaDeLaSemana(lunes: string, actual: Hoja | null): Promise<Hoja> {
  if (actual) return actual;
  return datos<Hoja>(
    await supabase.from("hojas_produccion").insert({ semana_inicio: lunes, area: "coffees" }).select("id,estado,version").single(),
  );
}

/**
 * Crea o pone al día las líneas de la hoja para los servicios indicados.
 * Las líneas que ya existen se actualizan (conservan los ajustes manuales).
 */
export async function sincronizarHoja(lunes: string, semana: Semana, servicios: Servicio[]): Promise<void> {
  const hoja = await hojaDeLaSemana(lunes, semana.hoja);
  const actuales = datos<HojaLinea[]>(await supabase.from("hoja_lineas").select("*").eq("hoja_id", hoja.id));
  // Líneas que quedaron sin servicio (p. ej. al volver a subir una ODS): se retiran.
  const huerfanas = actuales.filter((l) => !l.servicio_id && l.menu_linea_id).map((l) => l.id);
  if (huerfanas.length) datos(await supabase.from("hoja_lineas").delete().in("id", huerfanas));
  const nuevas: Record<string, unknown>[] = [];
  for (const s of servicios) {
    const delServicio = actuales.filter((l) => l.servicio_id === s.id);
    const plantilla = s.menu_id && s.pax ? semana.menuLineas.filter((l) => l.menu_id === s.menu_id) : [];
    const usadas = new Set<string>();
    const platos = semana.platos.filter((p) => p.servicio_id === s.id).map((p) => p.descripcion);
    for (const m of plantilla) {
      const cantidad = cantidadLinea(s.pax!, m);
      const comun = { fecha: s.fecha, grupo: m.grupo, pax: s.pax };
      const filas = [{
        ...comun, producto: m.componente, unidad: m.unidad, cantidad_calculada: cantidad,
        orden: m.orden, receta_id: m.receta_id, notas: m.notas,
      }];
      // El topping que nombra la orden sale como fila propia, debajo de su preparación.
      const receta = semana.recetas.find((r) => r.id === m.receta_id);
      const adornos = receta
        ? segunOrden(receta, platos, semana.ingredientes, []).ingredientes.filter((i) => i.seccion === "acabado")
        : [];
      adornos.forEach((a, n) => filas.push({
        ...comun, producto: a.nombre, unidad: a.unidad as HojaLinea["unidad"], cantidad_calculada: cantidad * Number(a.cantidad),
        orden: m.orden + n + 1, receta_id: null, notas: null,
      }));
      for (const valores of filas) {
        const existente = delServicio.find((l) => l.menu_linea_id === m.id && !usadas.has(l.id)
          && (valores.receta_id === m.receta_id ? l.receta_id === m.receta_id : l.producto === valores.producto));
        if (existente) {
          usadas.add(existente.id);
          datos(await supabase.from("hoja_lineas").update(valores).eq("id", existente.id));
        } else {
          nuevas.push({ ...valores, hoja_id: hoja.id, servicio_id: s.id, menu_linea_id: m.id });
        }
      }
    }
    // Líneas generadas que ya no corresponden (p. ej. se cambió el menú).
    const sobran = delServicio.filter((l) => l.menu_linea_id && !usadas.has(l.id)).map((l) => l.id);
    if (sobran.length) datos(await supabase.from("hoja_lineas").delete().in("id", sobran));
  }
  if (nuevas.length) datos(await supabase.from("hoja_lineas").insert(nuevas));
}

export async function cambiarServicio(
  lunes: string, semana: Semana, s: Servicio, cambios: Partial<Pick<Servicio, "pax" | "menu_id" | "repeticiones">>,
): Promise<void> {
  datos(await supabase.from("servicios").update(cambios).eq("id", s.id));
  if (semana.hoja) await sincronizarHoja(lunes, semana, [{ ...s, ...cambios }]);
}

export interface EventoNuevo {
  fecha: string; hora_inicio: string; hora_fin: string; nombre: string; sala: string; pax: number; menu_id: string; notas: string; repeticiones: string;
}

export async function crearEvento(lunes: string, semana: Semana, e: EventoNuevo): Promise<void> {
  const reserva = datos<{ id: string }>(
    await supabase.from("ods").insert({ nombre_reserva: e.nombre, fecha_llegada: e.fecha, fecha_salida: e.fecha }).select("id").single(),
  );
  const servicio = datos<Servicio>(
    await supabase.from("servicios").insert({
      ods_id: reserva.id, fecha: e.fecha, hora_inicio: e.hora_inicio || null, hora_fin: e.hora_fin || null,
      funcion: "Coffee break", sala: e.sala || null, pax: e.pax, area: "coffees", area_confirmada: true,
      menu_id: e.menu_id || null, notas: e.notas || null,
      repeticiones: e.repeticiones.trim() ? horasEn(e.repeticiones) : null,
    }).select("*").single(),
  );
  // Si la semana aún no tenía hoja, se genera entera.
  await sincronizarHoja(lunes, semana, semana.hoja ? [servicio] : [...semana.servicios, servicio]);
}

export async function eliminarEventoManual(s: Servicio): Promise<void> {
  datos(await supabase.from("hoja_lineas").delete().eq("servicio_id", s.id));
  datos(await supabase.from("ods").delete().eq("id", s.ods_id)); // borra también el servicio y su checklist
}

export async function cambiarEstadoHoja(id: string, estado: "borrador" | "publicada"): Promise<void> {
  datos(
    await supabase.from("hojas_produccion")
      .update({ estado, publicado_en: estado === "publicada" ? new Date().toISOString() : null })
      .eq("id", id),
  );
}

/** Junta una ráfaga de avisos en uno solo: llama a `fn` una vez, `ms` después del último. */
function agrupar(fn: () => void, ms: number) {
  let reloj: number | undefined;
  return {
    avisar: () => {
      window.clearTimeout(reloj);
      reloj = window.setTimeout(fn, ms);
    },
    cancelar: () => window.clearTimeout(reloj),
  };
}

/**
 * Avisa cuando otro dispositivo cambia algo. Devuelve la función para dejar de escuchar.
 * Al crear una hoja entera llegan decenas de avisos seguidos: se agrupan para recargar una sola vez.
 */
export function escucharCambios(alCambiarMarcas: () => void, alCambiarHoja: () => void): () => void {
  const marcas = agrupar(alCambiarMarcas, 300);
  const hoja = agrupar(alCambiarHoja, 800);
  const canal = supabase
    .channel("coffee")
    .on("postgres_changes", { event: "*", schema: "public", table: "produccion_tareas" }, marcas.avisar)
    .on("postgres_changes", { event: "*", schema: "public", table: "produccion_productos" }, marcas.avisar)
    .on("postgres_changes", { event: "*", schema: "public", table: "hoja_lineas" }, hoja.avisar)
    .subscribe();
  return () => {
    marcas.cancelar();
    hoja.cancelar();
    void supabase.removeChannel(canal);
  };
}