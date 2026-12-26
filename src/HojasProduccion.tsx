import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useAuth } from "./auth";
import { supabase } from "./supabase";
import { Cabecera, Icono } from "./ui";
import { gruposFueraDeTemporada, temporadaDe } from "./servicios";
import { compararConBase, type PlatoBase } from "./comparaMenu";
import { crearFingersModificados, NOTA_PLATO_NUEVO } from "./fingerModificado";
import { calcular, claveNombre, lunesDe, rellenarPlantilla, semanaTexto, sumarDias, type ColumnaServicio, type LineaMenu, type LineaNueva } from "./hojas";
import { unirLibros, type HojaParaUnir } from "./unirLibros";

type Menu = { id: string; nombre: string; area: string };
type LineaDB = {
  id: string; menu_id: string; orden: number; grupo: string | null; componente: string; unidad: string;
  cantidad_por_pax: number; porcentaje: number; divisor: number; fila_plantilla: number | null;
  temporada: "verano" | "invierno" | null; // línea que solo se produce en una temporada
  no_va: boolean; // línea de una ficha modificada que la orden no trae
  notas: string | null;
};
type Serv = {
  id: string; fecha: string; hora_inicio: string | null; hora_fin: string | null; funcion: string; sala: string | null;
  pax: number | null; estado: string | null; menu_id: string | null; area: string | null;
  ods: { nombre_reserva: string; cliente: string | null } | null;
};
type Hoja = {
  id: string; semana_inicio: string; area: string; estado: string; version: number;
  aprobado_en: string | null; publicado_en: string | null; archivo_excel_path: string | null;
};
type HL = { id: string; servicio_id: string | null; menu_linea_id: string | null; cantidad_calculada: number | null; cantidad_final: number | null };

const ESTADOS: Record<string, string> = {
  borrador: "Borrador", en_revision: "En revisión", aprobada: "Aprobada", publicada: "Publicada", archivada: "Archivada",
};

async function todo<T>(mk: (d: number, h: number) => PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> {
  const out: T[] = [];
  for (let d = 0; ; d += 1000) {
    const { data, error } = await mk(d, d + 999);
    if (error) throw error;
    out.push(...(data ?? []));
    if (!data || data.length < 1000) return out;
  }
}

const hh = (t: string | null) => (t ? t.slice(0, 5) : "");
const fmt = (n: number) => (Math.round(n * 100) / 100).toLocaleString("es-ES", { maximumFractionDigits: 2 });
/**
 * Líneas de una ficha en el orden de su plantilla. Las que no tienen fila de plantilla (platos nuevos de una ficha
 * modificada) se colocan justo después de la última línea de su mismo grupo, o al final si el grupo es nuevo.
 */
function enOrdenDePlantilla<T extends { fila_plantilla: number | null; orden: number; grupo: string | null }>(ls: T[], porOrden = false): T[] {
  // una ficha modificada sigue el orden de la orden de servicio (se guarda en `orden`); el Excel conserva el de su plantilla
  if (porOrden) return [...ls].sort((a, c) => a.orden - c.orden);
  const base = ls.filter((l) => l.fila_plantilla != null).sort((a, c) => a.fila_plantilla! - c.fila_plantilla!);
  for (const n of ls.filter((l) => l.fila_plantilla == null).sort((a, c) => a.orden - c.orden)) {
    let ultimo = -1;
    base.forEach((l, i) => { if (n.grupo && l.grupo === n.grupo) ultimo = i; });
    base.splice(ultimo < 0 ? base.length : ultimo + 1, 0, n);
  }
  return base;
}

const nombreArchivo =(s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^A-Za-z0-9 ._-]/g, "").replace(/\s+/g, " ").trim();

function descargar(nombre: string, datos: Uint8Array) {
  const blob = new Blob([datos.slice().buffer as ArrayBuffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = nombre;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

type Bloque = { menu: Menu; parte: number; partes: number; servs: Serv[] };

export default function HojasProduccion() {
  const { perfil } = useAuth();
  const esAdmin = perfil?.rol === "admin";
  const semanaPedida = useSearchParams()[0].get("semana"); // p. ej. desde el panel o el buscador
  const [lunes, setLunes] = useState(() => lunesDe(semanaPedida ?? new Date().toISOString().slice(0, 10)));
  useEffect(() => {
    if (semanaPedida) setLunes(lunesDe(semanaPedida));
  }, [semanaPedida]);
  const [menus, setMenus] = useState<Menu[]>([]);
  const [lineas, setLineas] = useState<LineaDB[]>([]);
  const [servs, setServs] = useState<Serv[]>([]);
  const [platosOds, setPlatosOds] = useState<Record<string, string[]>>({});
  const [basesMenu, setBasesMenu] = useState<Record<string, PlatoBase[]>>({}); // platos normales de cada menú (para los opcionales)
  const [hoja, setHoja] = useState<Hoja | null>(null);
  const [hls, setHls] = useState<HL[]>([]);
  const [plantillas, setPlantillas] = useState<Set<string>>(new Set());
  const [archivos, setArchivos] = useState<string[]>([]);
  const [msg, setMsg] = useState<{ tipo: "ok" | "error"; texto: string } | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [cargando, setCargando] = useState(true);
  // Las plantillas matriz (los Excel oficiales de cada menú) van en su propia pestaña, solo para el administrador.
  const [vista, setVista] = useState<"hojas" | "plantillas">("hojas");

  const cargar = useCallback(async () => {
    setCargando(true);
    try {
      const fin = sumarDias(lunes, 6);
      const traer = async () => {
        const [m, l, s] = await Promise.all([
          supabase.from("menus").select("id,nombre,area").eq("activo", true).eq("area", "eventos").order("nombre"),
          todo<LineaDB>((d, h) =>
            supabase.from("menu_lineas")
              .select("id,menu_id,orden,grupo,componente,unidad,cantidad_por_pax,porcentaje,divisor,fila_plantilla,temporada,no_va,notas")
              .order("orden").range(d, h)),
          supabase.from("servicios")
            .select("id,fecha,hora_inicio,hora_fin,funcion,sala,pax,estado,menu_id,area,ods(nombre_reserva,cliente)")
            .eq("area", "eventos").gte("fecha", lunes).lte("fecha", fin).order("fecha").order("hora_inicio"),
        ]);
        if (m.error || s.error) throw m.error ?? s.error;
        const servsData = (s.data ?? []) as unknown as Serv[];
        // Platos que dice la orden (para elegir verano/invierno según la fecha y para detectar menús modificados).
        const pl: Record<string, string[]> = {};
        if (servsData.length) {
          const sl = await supabase.from("servicio_lineas").select("servicio_id,descripcion,orden").in("servicio_id", servsData.map((x) => x.id)).order("orden");
          if (sl.error) throw sl.error;
          for (const r of sl.data ?? []) (pl[r.servicio_id as string] ??= []).push(r.descripcion as string);
        }
        // platos normales de los menús de la semana: sirven para omitir los opcionales (pulpo o dip) que la orden no trae
        const bases: Record<string, PlatoBase[]> = {};
        const ids = [...new Set(servsData.map((x) => x.menu_id).filter((x): x is string => !!x))];
        if (ids.length) {
          const b = await supabase.from("menu_platos_orden").select("menu_id,texto,grupo,componente,opcional").in("menu_id", ids).order("orden");
          if (b.error) throw b.error;
          for (const r of b.data ?? []) (bases[r.menu_id as string] ??= []).push({ texto: r.texto as string, grupo: r.grupo as string | null, componente: r.componente as string | null, opcional: !!r.opcional });
        }
        return { menusData: (m.data ?? []) as Menu[], l, servsData, pl, bases };
      };
      let t = await traer();
      // Un finger (u otro menú) con platos distintos a los del menú normal: se crea su ficha «… modificado · cliente fecha».
      if (esAdmin) {
        try {
          if (await crearFingersModificados(t.servsData, t.pl)) {
            t = await traer();
            setMsg({ tipo: "ok", texto: "Hay menús modificados en esta semana: se ha creado su ficha con los platos de la orden. Los platos nuevos llevan cantidad 0 hasta que se sepa su gramaje." });
          }
        } catch (e) {
          setMsg({ tipo: "error", texto: "No se ha podido crear la ficha del menú modificado: " + ((e as { message?: string }).message ?? "") });
        }
      }
      setMenus(t.menusData);
      setLineas(t.l.map((x) => ({ ...x, cantidad_por_pax: Number(x.cantidad_por_pax), porcentaje: Number(x.porcentaje), divisor: Number(x.divisor) })));
      setServs(t.servsData);
      setPlatosOds(t.pl);
      setBasesMenu(t.bases);

      const h = await supabase.from("hojas_produccion").select("*").eq("semana_inicio", lunes).eq("area", "eventos")
        .order("version", { ascending: false }).limit(1);
      const hj = ((h.data ?? [])[0] as Hoja | undefined) ?? null;
      setHoja(hj);
      if (hj) {
        const rows = await todo<HL>((d, hasta) =>
          supabase.from("hoja_lineas").select("id,servicio_id,menu_linea_id,cantidad_calculada,cantidad_final")
            .eq("hoja_id", hj.id).range(d, hasta));
        setHls(rows.map((r) => ({ ...r, cantidad_calculada: r.cantidad_calculada == null ? null : Number(r.cantidad_calculada),
          cantidad_final: r.cantidad_final == null ? null : Number(r.cantidad_final) })));
        const f = await supabase.storage.from("hojas").list(hj.id);
        setArchivos((f.data ?? []).map((x) => x.name));
      } else {
        setHls([]);
        setArchivos([]);
      }
      if (esAdmin) {
        const p = await supabase.storage.from("plantillas").list("eventos");
        setPlantillas(new Set((p.data ?? []).map((x) => x.name.replace(/\.xlsx$/, ""))));
      }
    } catch (e) {
      setMsg({ tipo: "error", texto: "No se han podido cargar los datos: " + ((e as { message?: string }).message ?? "") });
    } finally {
      setCargando(false);
    }
  }, [lunes, esAdmin]);

  useEffect(() => { cargar(); }, [cargar]);

  // Platos de la otra temporada (otoño e invierno = invierno; primavera y verano = verano): cantidad 0.
  const fuera = useMemo(() => {
    const out = new Set<string>();
    for (const s of servs) {
      if (!s.menu_id) continue;
      const ls = lineas.filter((l) => l.menu_id === s.menu_id);
      const gs = gruposFueraDeTemporada(s.fecha, platosOds[s.id] ?? [], [...new Set(ls.map((l) => l.grupo))]);
      if (gs.size) for (const l of ls) if (l.grupo && gs.has(l.grupo)) out.add(`${s.id}|${l.id}`);
      // líneas de la ficha marcadas con su temporada (p. ej. salmorejo = verano; sopa castellana y potaje = invierno)
      const hoy = temporadaDe(s.fecha);
      for (const l of ls) if ((l.temporada && l.temporada !== hoy) || l.no_va) out.add(`${s.id}|${l.id}`);
      // platos opcionales del menú normal (p. ej. pulpo o dip de patata): solo se hacen si la orden los trae
      const base = basesMenu[s.menu_id];
      const platos = platosOds[s.id] ?? [];
      if (base?.some((b) => b.opcional) && platos.length >= 5) {
        for (const f of compararConBase(platos, base).faltan) {
          if (f.opcional && f.grupo) for (const l of ls) if (l.grupo === f.grupo) out.add(`${s.id}|${l.id}`);
        }
      }
    }
    return out;
  }, [servs, lineas, platosOds, basesMenu]);
  const calcBruto = (s: Serv, l: LineaDB) =>
    fuera.has(`${s.id}|${l.id}`) ? 0 : calcular(s.pax ?? 0, { cantidad: l.cantidad_por_pax, porcentaje: l.porcentaje, divisor: l.divisor });
  // La hoja del FINGER ARTE (pedido del usuario, 26-12) solo usa números enteros: cada total se sube al entero siguiente.
  const esArte = (menuId: string) => /\barte\b/i.test(menus.find((m) => m.id === menuId)?.nombre ?? "");
  const aEntero = (menuId: string, v: number) => (esArte(menuId) && v > 0 ? Math.ceil(v - 1e-9) : v);
  const calc = (s: Serv, l: LineaDB) => aEntero(l.menu_id, calcBruto(s, l));

  // ---- agrupación: un bloque = una plantilla (máx. 4 servicios) de servicios que hacen los mismos platos,
  // así lo que una orden no pide (otra temporada, pulpo o dip, plato quitado) no aparece ni en la hoja ni en el Excel.
  const bloques = useMemo<Bloque[]>(() => {
    const out: Bloque[] = [];
    for (const m of menus) {
      const lista = servs.filter((s) => s.menu_id === m.id && (s.pax ?? 0) > 0);
      const ls = lineas.filter((l) => l.menu_id === m.id);
      const grupos = new Map<string, Serv[]>();
      for (const s of lista) {
        const firma = ls.filter((l) => fuera.has(`${s.id}|${l.id}`)).map((l) => l.id).join(",");
        grupos.set(firma, [...(grupos.get(firma) ?? []), s]);
      }
      const trozos: Serv[][] = [];
      for (const g of grupos.values()) for (let i = 0; i < g.length; i += 4) trozos.push(g.slice(i, i + 4));
      trozos.forEach((sv, i) => out.push({ menu: m, parte: i + 1, partes: trozos.length, servs: sv }));
    }
    return out;
  }, [menus, servs, lineas, fuera]);

  const sinFicha = servs.filter((s) => !s.menu_id || !(s.pax && s.pax > 0));
  const hlMap = useMemo(() => {
    const m = new Map<string, HL>();
    for (const h of hls) if (h.servicio_id && h.menu_linea_id) m.set(`${h.servicio_id}|${h.menu_linea_id}`, h);
    return m;
  }, [hls]);
  const huerfanas = hls.some((h) => !h.servicio_id);
  const editable = esAdmin && !!hoja && (hoja.estado === "borrador" || hoja.estado === "en_revision");

  // ---- generar borrador
  async function generar() {
    setOcupado(true); setMsg(null);
    try {
      let version = 1;
      if (hoja) {
        if (hoja.estado === "borrador" || hoja.estado === "en_revision") {
          const d = await supabase.from("hojas_produccion").delete().eq("id", hoja.id);
          if (d.error) throw d.error;
          version = hoja.version;
        } else {
          version = hoja.version + 1;
        }
      }
      const h = await supabase.from("hojas_produccion").insert({ semana_inicio: lunes, area: "eventos", version }).select("*").single();
      if (h.error) throw h.error;
      const filas: Record<string, unknown>[] = [];
      for (const b of bloques) {
        const ls = enOrdenDePlantilla(lineas.filter((l) => l.menu_id === b.menu.id), /modificado/i.test(b.menu.nombre));
        for (const s of b.servs) {
          for (const l of ls) {
            if (fuera.has(`${s.id}|${l.id}`)) continue; // plato de la otra temporada: se omite
            filas.push({
              hoja_id: h.data.id, servicio_id: s.id, menu_linea_id: l.id, fecha: s.fecha, grupo: l.grupo,
              producto: l.componente, unidad: l.unidad, pax: s.pax,
              cantidad_calculada: calc(s, l),
              orden: l.fila_plantilla ?? l.orden,
            });
          }
        }
      }
      for (let i = 0; i < filas.length; i += 500) {
        const r = await supabase.from("hoja_lineas").insert(filas.slice(i, i + 500));
        if (r.error) throw r.error;
      }
      setMsg({ tipo: "ok", texto: `Borrador generado: ${bloques.length} hoja(s), ${filas.length} líneas calculadas.` });
      await cargar();
    } catch (e) {
      setMsg({ tipo: "error", texto: "No se ha podido generar: " + ((e as { message?: string }).message ?? "") });
    } finally { setOcupado(false); }
  }

  async function cambiarEstado(estado: string) {
    if (!hoja) return;
    setOcupado(true); setMsg(null);
    try {
      const cambios: Record<string, unknown> = { estado, updated_at: new Date().toISOString() };
      if (estado === "aprobada") {
        const u = await supabase.auth.getUser();
        cambios.aprobado_por = u.data.user?.id ?? null;
        cambios.aprobado_en = new Date().toISOString();
      }
      if (estado === "publicada") {
        const nombres: string[] = [];
        const hechos = new Map<Bloque, Uint8Array>();
        for (const b of bloques) {
          const a = await archivoDe(b);
          hechos.set(b, a.datos);
          const sub = await supabase.storage.from("hojas").upload(`${hoja.id}/${a.nombre}`, a.datos, {
            upsert: true, contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          });
          if (sub.error) throw sub.error;
          nombres.push(a.nombre);
        }
        // además, un solo Excel con todas las hojas, para que cocina no tenga que bajarlas una a una
        if (bloques.length > 1) {
          const todas = await supabase.storage.from("hojas").upload(`${hoja.id}/${nombreTodas()}`, await todasEnUno(hechos), {
            upsert: true, contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          });
          if (todas.error) throw todas.error;
        }
        cambios.publicado_en = new Date().toISOString();
        cambios.archivo_excel_path = `${hoja.id}/`;
      }
      const r = await supabase.from("hojas_produccion").update(cambios).eq("id", hoja.id);
      if (r.error) throw r.error;
      setMsg({ tipo: "ok", texto: `Hoja ${ESTADOS[estado].toLowerCase()}.` });
      await cargar();
    } catch (e) {
      setMsg({ tipo: "error", texto: "No se ha podido cambiar el estado: " + ((e as { message?: string }).message ?? "") });
    } finally { setOcupado(false); }
  }

  // ---- Excel
  async function archivoDe(b: Bloque): Promise<{ nombre: string; datos: Uint8Array }> {
    const p = await supabase.storage.from("plantillas").download(`eventos/${b.menu.id}.xlsx`);
    if (p.error || !p.data) throw new Error(`Falta la plantilla Excel de "${b.menu.nombre}". Súbela abajo, en "Plantillas Excel".`);
    const ls = lineas.filter((l) => l.menu_id === b.menu.id && l.fila_plantilla);
    const lm: LineaMenu[] = ls.map((l) => ({
      id: l.id, fila: l.fila_plantilla!, grupo: l.grupo, componente: l.componente, unidad: l.unidad,
      cantidad: l.cantidad_por_pax, porcentaje: l.porcentaje, divisor: l.divisor, orden: l.orden,
    }));
    const columnas: ColumnaServicio[] = b.servs.map((s) => {
      const finales: Record<number, number> = {};
      const calculadas: Record<number, number> = {};
      for (const l of ls) {
        const h = hlMap.get(`${s.id}|${l.id}`);
        // en el FINGER ARTE el Excel lleva el total entero como cifra fija (sin fórmula, que daría decimales)
        const cal = esArte(b.menu.id) ? calcBruto(s, l) : h?.cantidad_calculada ?? calc(s, l);
        calculadas[l.fila_plantilla!] = cal;
        finales[l.fila_plantilla!] = aEntero(b.menu.id, h?.cantidad_final ?? cal);
      }
      return { fecha: s.fecha, horaInicio: hh(s.hora_inicio), evento: s.ods?.nombre_reserva ?? s.funcion, pax: s.pax ?? 0, finales, calculadas };
    });
    // Fila oculta si ningún servicio de la hoja produce ese plato (es de la otra temporada).
    const filasOcultas = ls.filter((l) => b.servs.length > 0 && b.servs.every((s) => fuera.has(`${s.id}|${l.id}`))).map((l) => l.fila_plantilla!);
    // Platos nuevos de una ficha modificada (sin fila en la plantilla): se añaden como fila nueva en su grupo, p. ej. Postres.
    const nuevas: LineaNueva[] = lineas
      .filter((l) => l.menu_id === b.menu.id && !l.fila_plantilla && !l.no_va && !b.servs.every((s) => fuera.has(`${s.id}|${l.id}`)))
      .sort((a, c) => a.orden - c.orden)
      .map((l) => ({
        grupo: l.grupo, componente: l.componente, unidad: l.unidad, cantidad: l.cantidad_por_pax, porcentaje: l.porcentaje, divisor: l.divisor, orden: l.orden,
        finales: b.servs.map((s) => aEntero(b.menu.id, hlMap.get(`${s.id}|${l.id}`)?.cantidad_final ?? calc(s, l))),
        calculadas: b.servs.map((s) => (esArte(b.menu.id) ? calcBruto(s, l) : hlMap.get(`${s.id}|${l.id}`)?.cantidad_calculada ?? calc(s, l))),
      }));
    const datos = await rellenarPlantilla(await p.data.arrayBuffer(), { semanaTexto: semanaTexto(lunes), columnas, lineas: lm, filasOcultas, nuevas, reordenar: /modificado/i.test(b.menu.nombre) });
    const parte = b.partes > 1 ? ` parte ${b.parte}` : "";
    return { nombre: nombreArchivo(`${b.menu.nombre} - semana ${lunes}${parte}`) + ".xlsx", datos };
  }

  async function bajar(b: Bloque) {
    setMsg(null);
    try { const a = await archivoDe(b); descargar(a.nombre, a.datos); }
    catch (e) { setMsg({ tipo: "error", texto: (e as Error).message }); }
  }

  // Un solo Excel con todas las hojas de la semana, una pestaña por hoja y por orden de fecha.
  const nombreTodas = () => nombreArchivo(`Todas las hojas - semana ${lunes}`) + ".xlsx";
  const pestanaDe = (b: Bloque) => {
    const n = b.menu.nombre.replace(/Finger Opción /i, "Finger ").replace(/\s*modificado\s*·\s*/i, " mod. ");
    const s = b.servs[0];
    return /mod\./.test(n) ? n : `${n} ${s.fecha.slice(8)}-${s.fecha.slice(5, 7)}`;
  };
  async function todasEnUno(archivos?: Map<Bloque, Uint8Array>): Promise<Uint8Array> {
    const orden = [...bloques].sort((a, c) => `${a.servs[0].fecha}${a.servs[0].hora_inicio ?? ""}`.localeCompare(`${c.servs[0].fecha}${c.servs[0].hora_inicio ?? ""}`));
    const hojas: HojaParaUnir[] = [];
    for (const b of orden) hojas.push({ nombre: pestanaDe(b), datos: archivos?.get(b) ?? (await archivoDe(b)).datos });
    return unirLibros(hojas);
  }
  async function bajarTodas() {
    setMsg(null); setOcupado(true);
    try {
      descargar(nombreTodas(), await todasEnUno());
      setMsg({ tipo: "ok", texto: `Excel con las ${bloques.length} hojas de la semana descargado: una pestaña por hoja.` });
    } catch (e) { setMsg({ tipo: "error", texto: (e as Error).message }); }
    finally { setOcupado(false); }
  }

  async function bajarPublicado(nombre: string) {
    if (!hoja) return;
    const r = await supabase.storage.from("hojas").createSignedUrl(`${hoja.id}/${nombre}`, 600, { download: nombre });
    if (r.error || !r.data) setMsg({ tipo: "error", texto: "No se ha podido descargar el archivo." });
    else window.open(r.data.signedUrl, "_blank");
  }

  async function subirPlantilla(m: Menu, f: File | undefined) {
    if (!f) return;
    setMsg(null);
    const r = await supabase.storage.from("plantillas").upload(`eventos/${m.id}.xlsx`, f, {
      upsert: true, contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    if (r.error) setMsg({ tipo: "error", texto: "No se ha podido subir la plantilla: " + r.error.message });
    else { setMsg({ tipo: "ok", texto: `Plantilla de "${m.nombre}" guardada.` }); setPlantillas((p) => new Set(p).add(m.id)); }
  }

  async function subirVarias(files: File[]) {
    if (!files.length) return;
    setMsg(null);
    const ok: string[] = [];
    const sinPareja: string[] = [];
    for (const f of files) {
      const k = claveNombre(f.name);
      const m = menus.find((x) => claveNombre(x.nombre) === k) ?? menus.find((x) => k.startsWith(claveNombre(x.nombre)) || claveNombre(x.nombre).startsWith(k));
      if (!m) { sinPareja.push(f.name); continue; }
      const r = await supabase.storage.from("plantillas").upload(`eventos/${m.id}.xlsx`, f, {
        upsert: true, contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      if (r.error) sinPareja.push(`${f.name} (${r.error.message})`);
      else { ok.push(m.nombre); setPlantillas((p) => new Set(p).add(m.id)); }
    }
    setMsg({
      tipo: sinPareja.length ? "error" : "ok",
      texto: `Guardadas: ${ok.join(", ") || "ninguna"}.` + (sinPareja.length ? ` No se han podido asignar: ${sinPareja.join(", ")}. Súbelas con el botón de su menú.` : ""),
    });
  }

  async function guardarCelda(h: HL, valor: number | null) {
    const r = await supabase.from("hoja_lineas").update({ cantidad_final: valor }).eq("id", h.id);
    if (r.error) setMsg({ tipo: "error", texto: "No se ha podido guardar el cambio." });
    else setHls((x) => x.map((y) => (y.id === h.id ? { ...y, cantidad_final: valor } : y)));
  }

  const lunesSemana = (v: string) => v && setLunes(lunesDe(v));

  return (
    <div className="space-y-6">
      {/* Al imprimir: hoja apaisada y solo las tablas de producción */}
      <style>{`@media print { @page { size: A4 landscape; margin: 10mm; } }`}</style>
      <Cabecera
        sobre="Hojas de producción"
        titulo="Eventos"
        acciones={
          <div className="flex items-center rounded-xl border border-stone-300 bg-white print:hidden">
            <button onClick={() => setLunes(sumarDias(lunes, -7))} className="flex min-h-11 min-w-11 items-center justify-center rounded-l-xl hover:bg-bosque-50" aria-label="Semana anterior"><Icono nombre="izquierda" className="h-4 w-4" /></button>
            <input type="date" value={lunes} aria-label="Ir a la semana de" onChange={(e) => lunesSemana(e.target.value)} className="min-h-11 border-x border-stone-200 bg-transparent px-2 text-sm" />
            <button onClick={() => setLunes(sumarDias(lunes, 7))} className="flex min-h-11 min-w-11 items-center justify-center rounded-r-xl hover:bg-bosque-50" aria-label="Semana siguiente"><Icono nombre="derecha" className="h-4 w-4" /></button>
          </div>
        }
      >
        Semana del {semanaTexto(lunes).replace(" AL ", " al ")}
      </Cabecera>

      {msg && (
        <p role="status" className={`aviso print:hidden ${msg.tipo === "ok" ? "aviso-ok" : "aviso-error"}`}>{msg.texto}</p>
      )}
      {cargando && <p className="text-sm text-stone-500">Cargando…</p>}

      {esAdmin && (
        <nav className="flex gap-1 rounded-2xl bg-stone-200 p-1 print:hidden" aria-label="Vista">
          {([["hojas", "Hojas de la semana"], ["plantillas", "Plantillas matriz"]] as const).map(([v, texto]) => (
            <button
              key={v} onClick={() => setVista(v)} aria-pressed={vista === v}
              className={`min-h-12 flex-1 rounded-xl text-sm font-bold ${vista === v ? "bg-white text-bosque-900 shadow" : "text-stone-600"}`}
            >
              {texto}
              {v === "plantillas" && menus.some((m) => !plantillas.has(m.id)) && (
                <span className="chip chip-aviso ml-2">faltan {menus.filter((m) => !plantillas.has(m.id)).length}</span>
              )}
            </button>
          ))}
        </nav>
      )}

      {esAdmin && !cargando && vista === "hojas" && (
        <section className="tarjeta space-y-3 p-4 print:hidden">
          <h2 className="text-lg font-bold">Servicios de Eventos de esta semana ({servs.length})</h2>
          {servs.length === 0 ? (
            <p className="text-sm text-stone-500">No hay servicios de Eventos guardados para esta semana. Sube las ODS en «Órdenes de servicio» y deja el área en Eventos.</p>
          ) : (
            <ul className="divide-y divide-stone-200 text-sm">
              {servs.map((s) => (
                <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <span>{s.fecha.slice(8)}/{s.fecha.slice(5, 7)} {hh(s.hora_inicio)} · {s.ods?.nombre_reserva ?? s.funcion} · {s.pax ?? "?"} pax</span>
                  <span className={`chip !whitespace-normal ${s.menu_id ? "" : "chip-aviso"}`}>
                    {s.menu_id ? menus.find((m) => m.id === s.menu_id)?.nombre : "sin ficha de menú"}{s.estado === "TEN" ? " · TENTATIVO" : ""}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {sinFicha.length > 0 && (
            <p className="aviso aviso-alerta">
              {sinFicha.length} servicio(s) no entran en la hoja porque no tienen ficha de menú o PAX. Corrígelo en «Órdenes de servicio».
            </p>
          )}
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button onClick={generar} disabled={ocupado || bloques.length === 0} className="btn btn-primario">
              <Icono nombre="actualizar" className="h-4 w-4" />
              {ocupado ? "Trabajando…" : hoja ? "Volver a calcular la hoja" : "Generar hoja de producción"}
            </button>
            {hoja && (hoja.estado === "aprobada" || hoja.estado === "publicada") && (
              <span className="text-xs text-amber-700">Esta hoja ya está {ESTADOS[hoja.estado].toLowerCase()}: se creará una versión nueva ({hoja.version + 1}).</span>
            )}
          </div>
        </section>
      )}

      {hoja && (!esAdmin || vista === "hojas") && (
        <section className="space-y-4">
          <div className="tarjeta flex flex-wrap items-center justify-between gap-3 p-4">
            <div>
              <p className="text-sm font-bold">Hoja versión {hoja.version} · <span className={`chip ${hoja.estado === "publicada" ? "chip-ok" : "chip-aviso"}`}>{ESTADOS[hoja.estado]}</span></p>
              {huerfanas && <p className="mt-1 text-xs text-amber-700">Algún servicio de la hoja ya no existe (¿volviste a subir la ODS?). Vuelve a calcular la hoja.</p>}
            </div>
            <div className="flex flex-wrap gap-2 print:hidden">
              <button onClick={() => window.print()} className="btn"><Icono nombre="imprimir" className="h-4 w-4" />Imprimir</button>
              {esAdmin && bloques.length > 1 && (
                <button disabled={ocupado} onClick={bajarTodas} className="btn btn-cobre">
                  <Icono nombre="descargar" className="h-4 w-4" />{ocupado ? "Trabajando…" : `Descargar todas en un Excel (${bloques.length})`}
                </button>
              )}
              {esAdmin && (<>
                {hoja.estado === "borrador" && <button disabled={ocupado} onClick={() => cambiarEstado("en_revision")} className="btn">Enviar a revisión</button>}
                {hoja.estado === "en_revision" && <button disabled={ocupado} onClick={() => cambiarEstado("aprobada")} className="btn btn-primario">Aprobar</button>}
                {hoja.estado === "aprobada" && <button disabled={ocupado} onClick={() => cambiarEstado("publicada")} className="btn btn-primario">Publicar para cocina</button>}
                {(hoja.estado === "en_revision" || hoja.estado === "aprobada") && <button disabled={ocupado} onClick={() => cambiarEstado("borrador")} className="btn">Volver a borrador</button>}
                {hoja.estado === "publicada" && <button disabled={ocupado} onClick={() => cambiarEstado("aprobada")} className="btn">Retirar publicación</button>}
              </>)}
            </div>
          </div>

          {hoja.estado === "publicada" && archivos.length > 0 && (
            <div className="tarjeta p-4 print:hidden">
              <p className="mb-2 text-sm font-bold">Excel para imprimir</p>
              <ul className="flex flex-wrap gap-2">
                {[...archivos].sort((a, c) => Number(c.startsWith("Todas")) - Number(a.startsWith("Todas")) || a.localeCompare(c)).map((n) => (
                  <li key={n}><button onClick={() => bajarPublicado(n)} className={`btn btn-sm ${n.startsWith("Todas") ? "btn-cobre" : ""}`}><Icono nombre="descargar" className="h-4 w-4" />{n}</button></li>
                ))}
              </ul>
            </div>
          )}

          {bloques.map((b) => {
            const todas = enOrdenDePlantilla(lineas.filter((l) => l.menu_id === b.menu.id), /modificado/i.test(b.menu.nombre));
            // Se omiten los platos de la otra temporada (si ningún servicio de la hoja los produce, ni se enseñan).
            const ls = todas.filter((l) => !b.servs.every((s) => fuera.has(`${s.id}|${l.id}`)));
            const omitidosGrupos = [...new Set(todas.filter((l) => b.servs.some((s) => fuera.has(`${s.id}|${l.id}`))).map((l) => l.grupo))].filter(Boolean);
            return (
              <div key={`${b.menu.id}-${b.parte}`} className="tarjeta overflow-hidden print:overflow-visible print:break-inside-avoid">
                <div className="tarjeta-titulo">
                  <h3>{b.menu.nombre}{b.partes > 1 ? ` · parte ${b.parte} de ${b.partes}` : ""}</h3>
                  {esAdmin && (
                    <button onClick={() => bajar(b)} className="btn btn-sm btn-cobre print:hidden"><Icono nombre="descargar" className="h-4 w-4" />Descargar Excel</button>
                  )}
                </div>
                {omitidosGrupos.length > 0 && (
                  <p className="px-4 pb-2 text-xs text-stone-600">Omitido por la temporada de la fecha (21 mar–21 sep = verano; 22 sep–20 mar = invierno): {omitidosGrupos.join(", ")}.</p>
                )}
                <div className="overflow-x-auto print:overflow-visible">
                  <table className="tabla text-sm">
                    <thead>
                      <tr className="text-left align-bottom">
                        <th>Grupo</th><th>Producto</th><th>Ud.</th>
                        {b.servs.map((s) => (
                          <th key={s.id} className="min-w-[7rem] text-right">
                            {s.fecha.slice(8)}/{s.fecha.slice(5, 7)} {hh(s.hora_inicio)}<br />
                            <span className="font-normal normal-case tracking-normal">{(s.ods?.nombre_reserva ?? s.funcion).slice(0, 22)} · {s.pax} pax</span>
                          </th>
                        ))}
                        <th className="!bg-cobre-600 text-right">Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {ls.map((l, i) => {
                        let total = 0;
                        const celdas = b.servs.map((s) => {
                          const omitida = fuera.has(`${s.id}|${l.id}`);
                          const h = omitida ? undefined : hlMap.get(`${s.id}|${l.id}`);
                          const cal = aEntero(l.menu_id, h?.cantidad_calculada ?? calc(s, l));
                          const fin = omitida ? 0 : aEntero(l.menu_id, h?.cantidad_final ?? cal);
                          total += fin;
                          return { s, h, cal, fin, omitida };
                        });
                        return (
                          <tr key={l.id} className="border-t border-stone-200 hover:bg-bosque-50">
                            <td className="px-3 py-1.5 text-xs font-bold text-bosque-700">{i === 0 || ls[i - 1].grupo !== l.grupo ? l.grupo : ""}</td>
                            <td className="px-3 py-1">
                              {l.componente}
                              {l.notas === NOTA_PLATO_NUEVO && <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-xs font-bold text-amber-800">plato nuevo: falta el gramaje</span>}
                            </td>
                            <td className="px-3 py-1 text-xs text-stone-500">{l.unidad}</td>
                            {celdas.map(({ s, h, cal, fin, omitida }) => (
                              <td key={s.id} className="px-3 py-1 text-right">
                                {omitida ? (
                                  <span className="text-stone-400">—</span>
                                ) : editable && h ? (
                                  <input
                                    key={`${h.id}-${fin}`} type="number" step="any" defaultValue={Math.round(fin * 100) / 100}
                                    onBlur={(e) => {
                                      const v = Number(e.target.value);
                                      if (e.target.value === "" || Number.isNaN(v)) return;
                                      const igual = Math.abs(v - cal) < 0.005;
                                      if (igual && h.cantidad_final == null) return;
                                      if (!igual && Math.abs(v - fin) < 0.005) return;
                                      guardarCelda(h, igual ? null : v);
                                    }}
                                    className={`min-h-10 w-24 rounded-lg border px-2 text-right tabular-nums ${h.cantidad_final != null ? "border-amber-400 bg-amber-50" : "border-stone-300 bg-white"}`}
                                  />
                                ) : (
                                  <span className={h?.cantidad_final != null ? "font-medium text-amber-700" : ""}>{fmt(fin)}</span>
                                )}
                              </td>
                            ))}
                            <td className="bg-stone-50 px-3 py-1.5 text-right font-bold tabular-nums">{fmt(total)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })}
          {editable && <p className="text-xs text-stone-500 print:hidden">Puedes corregir cualquier cantidad: se marca en naranja y se usa en el Excel. Si escribes de nuevo la cantidad calculada, vuelve a la normal.</p>}
        </section>
      )}

      {!hoja && !esAdmin && !cargando && (
        <p className="vacio">Todavía no hay una hoja de producción publicada para esta semana.</p>
      )}

      {esAdmin && vista === "plantillas" && (
        <section className="tarjeta space-y-3 p-4 print:hidden">
          <h2 className="text-lg font-bold">Plantillas matriz (Excel oficiales)</h2>
          <p className="text-xs text-stone-500">Sube una vez el Excel oficial de cada menú. Se guardan en un almacén privado y se usan para rellenar las hojas.</p>
          <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed border-bosque-200 bg-bosque-50 px-4 py-6 text-center text-sm font-bold text-bosque-800 hover:border-bosque-500">
            <Icono nombre="subir" />
            Pulsa aquí y elige los Excel a la vez (se asignan solos a cada menú)
            <input type="file" accept=".xlsx" multiple className="hidden" onChange={(e) => { subirVarias(Array.from(e.target.files ?? [])); e.target.value = ""; }} />
          </label>
          <ul className="divide-y divide-stone-100 text-sm">
            {menus.map((m) => (
              <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span>{m.nombre} <span className={`chip ml-1 ${plantillas.has(m.id) ? "chip-ok" : "chip-aviso"}`}>{plantillas.has(m.id) ? "subida ✓" : "falta"}</span></span>
                <label className="btn btn-sm cursor-pointer">
                  {plantillas.has(m.id) ? "Reemplazar" : "Subir Excel"}
                  <input type="file" accept=".xlsx" className="hidden" onChange={(e) => { subirPlantilla(m, e.target.files?.[0]); e.target.value = ""; }} />
                </label>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}


