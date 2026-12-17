// Hoja de producción semanal de Coffee. Los productos con receta salen en azul y abren su ficha.
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { useAuth } from "./auth";
import CoffeeFicha from "./CoffeeFicha";
import CoffeeTotales from "./CoffeeTotales";
import CoffeePedidos from "./CoffeePedidos";
import CoffeeInventario from "./CoffeeInventario";
import { catalogoPedido, claveStock, pedidoDe, recuentoReciente, totalesDeSemana } from "./totalesCoffee";
import {
  cantidadEfectiva, csv, fechaCorta, fechaLarga, hora, horasEn, hoyIso, lunesDe, numero, repeticionesDe, segunOrden, sumarDias, turnosDe, unidadTexto,
  type HojaLinea, type Marca, type Servicio, type Tarea,
} from "./coffeeReglas";
import {
  cambiarEstadoHoja, cambiarServicio, cargarMarcas, cargarMarcasProducto, cargarSemana, crearEvento, eliminarEventoManual,
  escucharCambios, guardarExistencia, guardarMarca, guardarMarcaProducto, sincronizarHoja, type EventoNuevo, type MarcaProducto, type Semana,
} from "./coffeeDatos";

const clave = (servicio: string, tarea: string) => `${servicio}:${tarea}`;
const claveProducto = (linea: string, turno: string) => `p:${linea}:${turno}`;
// Columnas de la hoja: con repeticiones, la de «Hecho» necesita sitio para varias horas.
const COLUMNAS_UNA = "@xl:grid-cols-[1fr_5.5rem_3rem_3.5rem] print:grid-cols-[1fr_5.5rem_3rem_3.5rem]";
const COLUMNAS_VARIAS = "@xl:grid-cols-[1fr_5.5rem_3rem_12rem] print:grid-cols-[1fr_5.5rem_3rem_12rem]";
const BOTON = "min-h-11 rounded-xl border border-stone-300 bg-white px-4 text-sm font-medium hover:bg-stone-100 disabled:opacity-50";

function leerTactil(): boolean {
  const guardado = localStorage.getItem("coffee.tactil");
  if (guardado) return guardado === "1";
  return window.matchMedia("(pointer: coarse) and (min-width: 1200px)").matches;
}

// Inventario aparcado por ahora: con true vuelven la pestaña y el descuento en Pedidos.
const INVENTARIO: boolean = false;

export default function Coffee() {
  const { perfil } = useAuth();
  const esAdmin = perfil?.rol === "admin";
  const [params, setParams] = useSearchParams();
  const lunes = lunesDe(params.get("semana") ?? hoyIso());
  const fichaId = params.get("ficha");
  const vistaUrl = params.get("vista");
  const pestana = vistaUrl === "totales" ? "totales" : esAdmin && (vistaUrl === "pedidos" || (INVENTARIO && vistaUrl === "inventario")) ? vistaUrl : "coffee";
  const enCoffee = pestana === "coffee";

  const [semana, setSemana] = useState<Semana | null>(null);
  const [hechas, setHechas] = useState<Set<string>>(new Set());
  const [error, setError] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [dia, setDia] = useState("");
  const [nuevo, setNuevo] = useState(false);
  const [verPendientes, setVerPendientes] = useState(false);
  const [tactil, setTactil] = useState(leerTactil);
  const enVuelo = useRef(new Map<string, boolean>()); // marcas que aún se están guardando
  const peticion = useRef(0);
  const serviciosRef = useRef<string[]>([]);
  const lineasRef = useRef<string[]>([]);

  // Modo táctil: agranda toda la interfaz (monitor de cocina).
  useEffect(() => {
    document.documentElement.style.fontSize = tactil ? "19px" : "";
    return () => {
      document.documentElement.style.fontSize = "";
    };
  }, [tactil]);

  const aplicarMarcas = useCallback(([tareas, productos]: [Marca[], MarcaProducto[]]) => {
    const s = new Set([
      ...tareas.filter((m) => m.hecha).map((m) => clave(m.servicio_id, m.tarea_id)),
      ...productos.filter((m) => m.hecho).map((m) => claveProducto(m.hoja_linea_id, m.turno)),
    ]);
    for (const [k, v] of enVuelo.current) v ? s.add(k) : s.delete(k);
    setHechas(s);
  }, []);

  const cargar = useCallback(async () => {
    const n = ++peticion.current;
    try {
      const s = await cargarSemana(lunes, esAdmin);
      const marcas = await Promise.all([cargarMarcas(s.servicios.map((x) => x.id)), cargarMarcasProducto(s.lineas.map((x) => x.id))]);
      if (n !== peticion.current) return; // ya se pidió otra semana
      serviciosRef.current = s.servicios.map((x) => x.id);
      lineasRef.current = s.lineas.map((x) => x.id);
      setSemana(s);
      aplicarMarcas(marcas);
      setError("");
    } catch (e) {
      if (n !== peticion.current) return;
      const m = (e as Error).message;
      setError(/recetas|receta_|produccion_|receta_id|repeticiones/.test(m)
        ? "Falta preparar la base de datos: ejecuta sql/04_coffee_fichas.sql en Supabase."
        : "No se ha podido cargar: " + m);
    }
  }, [lunes, esAdmin, aplicarMarcas]);

  const refrescarMarcas = useCallback(() => {
    Promise.all([cargarMarcas(serviciosRef.current), cargarMarcasProducto(lineasRef.current)]).then(aplicarMarcas).catch(() => {});
  }, [aplicarMarcas]);

  useEffect(() => {
    setSemana(null);
    setDia("");
    void cargar();
    const dejar = escucharCambios(refrescarMarcas, () => void cargar());
    // Respaldo por si se corta la conexión en directo (tablets que se duermen).
    const reloj = window.setInterval(refrescarMarcas, 20000);
    const alVolver = () => document.visibilityState === "visible" && void cargar();
    document.addEventListener("visibilitychange", alVolver);
    return () => {
      dejar();
      window.clearInterval(reloj);
      document.removeEventListener("visibilitychange", alVolver);
    };
  }, [cargar, refrescarMarcas]);

  const poner = (cambios: Record<string, string | null>, reemplazar = false) =>
    setParams((p) => {
      const q = new URLSearchParams(p);
      for (const [k, v] of Object.entries(cambios)) v == null ? q.delete(k) : q.set(k, v);
      return q;
    }, { replace: reemplazar, preventScrollReset: true });

  const cerrarFicha = useCallback(() => {
    setParams((p) => {
      const q = new URLSearchParams(p);
      q.delete("ficha");
      return q;
    }, { replace: true });
  }, [setParams]);

  async function guardarCheck(k: string, hecha: boolean, guardar: () => Promise<void>) {
    const aplicar = (v: boolean) =>
      setHechas((s) => {
        const n = new Set(s);
        v ? n.add(k) : n.delete(k);
        return n;
      });
    enVuelo.current.set(k, hecha);
    aplicar(hecha);
    try {
      await guardar();
      setError("");
    } catch (e) {
      aplicar(!hecha);
      setError("No se ha guardado la marca: " + (e as Error).message);
    } finally {
      if (enVuelo.current.get(k) === hecha) enVuelo.current.delete(k);
    }
  }
  const marcar = (servicio: string, tarea: Tarea, hecha: boolean) =>
    guardarCheck(clave(servicio, tarea.id), hecha, () => guardarMarca({ servicio_id: servicio, tarea_id: tarea.id, hecha }));
  const marcarProducto = (linea: string, turno: string, hecho: boolean) =>
    guardarCheck(claveProducto(linea, turno), hecho, () => guardarMarcaProducto({ hoja_linea_id: linea, turno, hecho }));
  async function hacer(accion: () => Promise<void>) {
    setOcupado(true);
    setError("");
    try {
      await accion();
      await cargar();
    } catch (e) {
      setError("No se ha podido completar: " + (e as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  const vista = useMemo(() => {
    if (!semana) return null;
    // La ficha de cada línea: la receta, con la decoración que pide la orden de ese servicio.
    const fichaDe = (l: HojaLinea) => {
      const receta = semana.recetas.find((r) => r.id === l.receta_id);
      if (!receta) return null;
      const platos = semana.platos.filter((p) => p.servicio_id === l.servicio_id).map((p) => p.descripcion);
      return segunOrden(receta, platos, semana.ingredientes, semana.tareas);
    };
    const tareasDe = (l: HojaLinea) => fichaDe(l)?.tareas ?? [];
    const evento = (s: Servicio) => semana.reservas.find((r) => r.id === s.ods_id)?.nombre_reserva ?? s.funcion;
    const eventos = semana.servicios.map((s) => {
      const lineas = semana.lineas.filter((l) => l.servicio_id === s.id).sort((a, b) => a.orden - b.orden);
      const reserva = semana.reservas.find((r) => r.id === s.ods_id);
      return { s, lineas, nombre: evento(s), manual: !!reserva && !reserva.documento_id && !reserva.numero_contrato };
    })
      // La cocina solo ve los eventos que ya están en una hoja publicada.
      .filter((e) => esAdmin || e.lineas.length > 0);
    return { fichaDe, tareasDe, eventos, dias: [...new Set(eventos.map((e) => e.s.fecha))].sort() };
  }, [semana, esAdmin]);

  const visibles = vista?.eventos.filter((e) => !dia || e.s.fecha === dia) ?? [];
  // Progreso de la hoja: un check por producto y por hora de servicio.
  let total = 0;
  let hechasTotal = 0;
  const pendientes: { linea: HojaLinea; nombre: string; quedan: string[]; s: Servicio }[] = [];
  for (const e of visibles) {
    for (const l of e.lineas) {
      const turnos = turnosDe(e.s);
      const quedan = turnos.filter((t) => !hechas.has(claveProducto(l.id, t)));
      total += turnos.length;
      hechasTotal += turnos.length - quedan.length;
      if (quedan.length) pendientes.push({ linea: l, nombre: e.nombre, quedan, s: e.s });
    }
  }

  const checks = (l: HojaLinea, turnos: string[], conHora: boolean) =>
    turnos.map((t) => {
      const ok = hechas.has(claveProducto(l.id, t));
      return (
        <button
          key={t} type="button" role="checkbox" aria-checked={ok}
          aria-label={`${l.producto}${conHora ? ` de las ${t}` : ""}: hecho`}
          onClick={() => void marcarProducto(l.id, t, !ok)}
          className={`flex min-h-12 min-w-14 flex-col items-center justify-center rounded-xl border-2 px-1 leading-tight text-sm font-semibold tabular-nums print:border-stone-500 ${ok ? "border-emerald-600 bg-emerald-600 text-white" : "border-stone-300 bg-white text-stone-500"}`}
        >
          {ok && <span aria-hidden className="text-lg">✓</span>}
          {conHora && t}
        </button>
      );
    });
  const lineaAbierta = semana?.lineas.find((l) => l.id === fichaId) ?? null;
  const eventoAbierto = lineaAbierta ? vista?.eventos.find((e) => e.s.id === lineaAbierta.servicio_id) : undefined;
  const recetaAbierta = lineaAbierta ? semana?.recetas.find((r) => r.id === lineaAbierta.receta_id) : undefined;
  const abierta = !!(lineaAbierta && eventoAbierto && recetaAbierta);

  const totales = semana ? totalesDeSemana(semana.lineas, semana.servicios, semana.recetas, semana.ingredientes, semana.formatos, INVENTARIO ? semana.existencias : []) : null;
  const catalogo = semana ? catalogoPedido(semana.menuLineas, semana.ingredientes) : [];
  const sinSumar = vista?.eventos.filter((e) => !e.lineas.length).map((e) => "${e.nombre} (${fechaCorta(e.s.fecha)}, ${hora(e.s.hora_inicio)})") ?? [];

  function descargarTotales() {
    if (!totales) return;
    const cabecera = ["Producto", "Unidad", ...totales.dias.map(fechaCorta), "Total"];
    const filas: (string | number)[][] = [
      [`Totales de coffee · semana del ${fechaCorta(lunes)} al ${fechaCorta(sumarDias(lunes, 6))}`],
      ["Producto", "Unidad", ...totales.dias.map(fechaCorta), "Total"],
      ...totales.grupos.flatMap((g) => [
        [g.nombre],
        ...g.filas.map((f) => [f.nombre, unidadTexto(f.unidad), ...totales.dias.map((d) => f.porDia[d] ?? ""), f.total]),
      ]),
    ];    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv(filas)], { type: "text/csv;charset=utf-8" }));
    a.download = `coffee-totales-${lunes}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  function descargarInventario() {
    if (!semana) return;
    const stock = new Map(semana.existencias.map((e) => [claveStock(e.producto, e.unidad), e]));
    const filas: (string | number)[][] = [["Producto", "En", "Hay", "Mínimo"], ...catalogo.map((p) => {
      const e = stock.get(claveStock(p.nombre, p.unidad));
      const f = semana.formatos.find((x) => x.producto === p.nombre.toLowerCase());
      const en = (v: number | null | undefined) => (v == null ? "" : Math.round((Number(v) / Number(f?.rinde ?? 1)) * 100) / 100);
      return [p.nombre, f ? `${f.presentacion}s` : unidadTexto(p.unidad), recuentoReciente(e) ? en(e!.hay) : "", en(e?.minimo)];
    })];
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv(filas)], { type: "text/csv;charset=utf-8" }));
    a.download = `coffee-inventario-${hoyIso()}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  function descargarPedido() {
    if (!totales) return;
    const filas: (string | number)[][] = [
      [`Pedido de coffee · semana del ${fechaCorta(lunes)} al ${fechaCorta(sumarDias(lunes, 6))}`],
      ["Producto", "Necesitas", "Unidad", "Pedir", "Presentación", "Sobran"],
      ...totales.pedidos.map((p) => [p.nombre, p.total, unidadTexto(p.unidad), pedidoDe(p)?.cuantos ?? "", pedidoDe(p) ? pedidoDe(p)!.envase || "ya hay" : "por completar", pedidoDe(p)?.sobra || ""]),
    ];
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv(filas)], { type: "text/csv;charset=utf-8" }));
    a.download = `coffee-pedido-${lunes}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  function descargar() {
    // La fecha y los datos del evento van una sola vez, en su cabecera.
    const filas: (string | number)[][] = [];
    for (const e of visibles) {
      if (!e.lineas.length) continue;
      const turnos = turnosDe(e.s);
      filas.push([[
        fechaCorta(e.s.fecha),
        `${hora(e.s.hora_inicio)}${e.s.hora_fin ? `–${hora(e.s.hora_fin)}` : ""}`,
        e.nombre, e.s.sala, `${e.s.pax ?? "?"} pax`,
        turnos.length > 1 && `Se sirve a las ${turnos.join(" y ")}`,
      ].filter(Boolean).join(" · ")]);
      const notas = [e.s.notas, e.s.intolerancias && `Intolerancias: ${e.s.intolerancias}`].filter(Boolean).join(" · ");
      if (notas) filas.push([notas]);
      filas.push(["Producto", "Cantidad", "Unidad", "Observaciones"]);
      for (const l of e.lineas) filas.push([l.producto, cantidadEfectiva(l), unidadTexto(l.unidad), l.notas ?? ""]);
      filas.push([]);
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv(filas)], { type: "text/csv;charset=utf-8" }));
    a.download = `coffee-semana-${lunes}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  return (
    <div
      className={`space-y-4 [font-family:Verdana,Geneva,Tahoma,sans-serif] [--ancho-ficha:min(32rem,56vw)] ${abierta ? "md:pr-[var(--ancho-ficha)] print:pr-0" : ""}`}
    >
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{pestana === "totales" ? "Coffee · Totales de la semana" : pestana === "pedidos" ? "Coffee · Pedidos" : pestana === "inventario" ? "Coffee · Inventario" : "Coffee · Hoja de producción"}</h1>
          <p className="text-sm text-stone-500">
            Semana del {fechaCorta(lunes)} al {fechaCorta(sumarDias(lunes, 6))}
            {semana?.hoja && ` · ${semana.hoja.estado === "publicada" ? "Publicada" : "Borrador (la cocina aún no la ve)"}`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <button className={BOTON} onClick={() => poner({ semana: sumarDias(lunes, -7), ficha: null })} aria-label="Semana anterior">‹</button>
          <input
            type="date" value={lunes} aria-label="Ir a la semana de"
            onChange={(e) => e.target.value && poner({ semana: lunesDe(e.target.value), ficha: null })}
            className="min-h-11 rounded-xl border border-stone-300 bg-white px-3 text-sm"
          />
          <button className={BOTON} onClick={() => poner({ semana: sumarDias(lunes, 7), ficha: null })} aria-label="Semana siguiente">›</button>
          <button
            className={`${BOTON} ${tactil ? "!border-stone-900 !bg-stone-900 text-white" : ""}`}
            aria-pressed={tactil}
            onClick={() => {
              localStorage.setItem("coffee.tactil", tactil ? "0" : "1");
              setTactil(!tactil);
            }}
          >
            Modo cocina
          </button>
        </div>
      </div>

      <nav className="flex gap-1 rounded-2xl bg-stone-200 p-1 print:hidden" aria-label="Vista">
        {([["Coffee", "coffee"], ["Totales", "totales"], ...(esAdmin ? [["Pedidos", "pedidos"]] : []), ...(esAdmin && INVENTARIO ? [["Inventario", "inventario"]] : [])]).map(([texto, v]) => (
          <button
            key={v} onClick={() => poner({ vista: v === "coffee" ? null : v, ficha: null }, true)} aria-pressed={pestana === v}
            className={`min-h-12 flex-1 rounded-xl text-xs font-semibold sm:text-sm ${pestana === v ? "bg-white text-stone-900 shadow" : "text-stone-600"}`}
          >
            {texto}
          </button>
        ))}
      </nav>

      {semana && (
        <div className="flex flex-wrap gap-2 print:hidden">
          {esAdmin && (
            <>
              <button className={BOTON} onClick={() => setNuevo((v) => !v)}>+ Añadir evento</button>
              {semana.servicios.length > 0 && (
                <button className={BOTON} disabled={ocupado} onClick={() => hacer(() => sincronizarHoja(lunes, semana, semana.servicios))}>
                  {semana.hoja ? "Actualizar hoja" : "Generar hoja"}
                </button>
              )}
              {semana.hoja && (
                <button
                  className={BOTON} disabled={ocupado}
                  onClick={() => hacer(() => cambiarEstadoHoja(semana.hoja!.id, semana.hoja!.estado === "publicada" ? "borrador" : "publicada"))}
                >
                  {semana.hoja.estado === "publicada" ? "Volver a borrador" : "Publicar para cocina"}
                </button>
              )}
            </>
          )}
          {(semana.lineas.length > 0 || pestana === "inventario") && (
            <>
              <button className={BOTON} onClick={pestana === "totales" ? descargarTotales : pestana === "pedidos" ? descargarPedido : pestana === "inventario" ? descargarInventario : descargar}>Descargar Excel (CSV)</button>
              <button className={BOTON} onClick={() => window.print()}>Imprimir</button>
            </>
          )}
        </div>
      )}

      {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}
      {!semana && !error && <p className="text-stone-500">Cargando…</p>}

      {esAdmin && nuevo && semana && (
        <NuevoEvento
          lunes={lunes} menus={semana.menus} ocupado={ocupado}
          alGuardar={(e) => hacer(async () => {
            await crearEvento(lunes, semana, e);
            setNuevo(false);
          })}
        />
      )}

      {pestana === "totales" && vista && totales && (
        <CoffeeTotales
          dias={totales.dias} grupos={totales.grupos} faltan={sinSumar}
          repetidos={vista.eventos.filter((e) => e.lineas.length && turnosDe(e.s).length > 1).map((e) => `${e.nombre} (${fechaCorta(e.s.fecha)})`)}
        />
      )}
      {pestana === "pedidos" && totales && (
        <CoffeePedidos
          pedidos={totales.pedidos} porConfirmar={totales.porConfirmar} faltan={sinSumar} sinRecuento={INVENTARIO && totales.sinRecuento}
        />
      )}
      {pestana === "inventario" && semana && (
        <CoffeeInventario
          productos={catalogo} formatos={semana.formatos} existencias={semana.existencias}
          alGuardar={(cambio) => void hacer(() => guardarExistencia(cambio))}
        />
      )}
      {enCoffee && vista && vista.dias.length > 1 && (
        <nav className="flex gap-2 overflow-x-auto pb-1 print:hidden" aria-label="Días">
          {["", ...vista.dias].map((d) => (
            <button
              key={d || "todos"} onClick={() => setDia(d)} aria-pressed={dia === d}
              className={`min-h-11 shrink-0 rounded-full border px-4 text-sm font-medium first-letter:uppercase ${dia === d ? "border-stone-900 bg-stone-900 text-white" : "border-stone-300 bg-white"}`}
            >
              {d ? fechaLarga(d) : "Toda la semana"}
            </button>
          ))}
        </nav>
      )}

      {enCoffee && total > 0 && (
        <section className="rounded-2xl border border-stone-200 bg-white p-3 print:hidden">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p>
              Hecho: <b>{hechasTotal}</b> de {total} · <b>{total - hechasTotal}</b> pendientes
            </p>
            {pendientes.length > 0 && (
              <button className={BOTON} aria-expanded={verPendientes} onClick={() => setVerPendientes((v) => !v)}>
                {verPendientes ? "Ocultar pendientes" : "Ver pendientes"}
              </button>
            )}
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-stone-200">
            <div className="h-full bg-emerald-600 transition-all" style={{ width: `${(100 * hechasTotal) / total}%` }} />
          </div>
          {verPendientes && (
            <ul className="mt-3 divide-y divide-stone-200">
              {pendientes.map((p) => (
                <li key={p.linea.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span>
                    {p.linea.receta_id ? (
                      <button className="font-medium text-blue-700 underline" onClick={() => poner({ ficha: p.linea.id })}>{p.linea.producto}</button>
                    ) : (
                      <span className="font-medium">{p.linea.producto}</span>
                    )}
                    <span className="block text-sm text-stone-500">{numero(cantidadEfectiva(p.linea))} {unidadTexto(p.linea.unidad)} · {fechaCorta(p.s.fecha)} · {p.nombre}</span>
                  </span>
                  <span className="flex flex-wrap gap-2">{checks(p.linea, p.quedan, turnosDe(p.s).length > 1)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      {vista && vista.eventos.length === 0 && (
        <p className="rounded-2xl border border-dashed border-stone-300 bg-white p-6 text-center text-stone-500">
          {esAdmin
            ? "No hay coffees esta semana. Sube una ODS o usa «Añadir evento»."
            : "No hay ninguna hoja de coffee publicada para esta semana."}
        </p>
      )}

      {enCoffee && visibles.map(({ s, lineas, nombre, manual }) => (
        <section key={s.id} data-evento={nombre} className="@container overflow-hidden rounded-2xl border border-stone-200 bg-white print:break-inside-avoid">
          <header className="flex flex-wrap items-start justify-between gap-3 border-b border-stone-200 bg-stone-50 px-3 py-3">
            <div>
              <p className="text-sm font-medium text-stone-500 first-letter:uppercase">
                {fechaLarga(s.fecha)} · {hora(s.hora_inicio)}{s.hora_fin ? `–${hora(s.hora_fin)}` : ""}
              </p>
              <h2 className="text-lg font-semibold leading-tight">{nombre}</h2>
              <p className="text-sm text-stone-500">{s.sala ?? "Sin salón"} · {s.pax ?? "?"} pax</p>
              {turnosDe(s).length > 1 && <p className="text-sm font-semibold">Se sirve a las {turnosDe(s).join(" · ")}</p>}
            </div>
            {esAdmin && semana && (
              <div className="flex flex-wrap items-end gap-2 print:hidden">
                <label className="text-xs text-stone-500">
                  Asistentes
                  <input
                    key={`${s.id}-${s.pax}`} type="number" min={1} defaultValue={s.pax ?? ""} disabled={ocupado}
                    onBlur={(e) => {
                      const pax = Math.round(Number(e.target.value));
                      if (pax > 0 && pax !== s.pax) void hacer(() => cambiarServicio(lunes, semana, s, { pax }));
                    }}
                    onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
                    className="mt-1 block min-h-11 w-24 rounded-xl border border-stone-300 bg-white px-3 text-base text-stone-900"
                  />
                </label>
                <label className="text-xs text-stone-500">
                  Menú
                  <select
                    value={s.menu_id ?? ""} disabled={ocupado}
                    onChange={(e) => void hacer(() => cambiarServicio(lunes, semana, s, { menu_id: e.target.value || null }))}
                    className="mt-1 block min-h-11 max-w-64 rounded-xl border border-stone-300 bg-white px-2 text-sm text-stone-900"
                  >
                    <option value="">Elegir menú…</option>
                    {semana.menus.map((m) => <option key={m.id} value={m.id}>{m.nombre}</option>)}
                  </select>
                </label>
                {/* En los eventos de una orden, las horas salen siempre de la orden. */}
                {manual && (
                  <label className="text-xs text-stone-500">
                    Horas de repetición
                    <input
                      key={`${s.id}-${repeticionesDe(s).join()}`} type="text" placeholder="11:30, 13:00" disabled={ocupado}
                      defaultValue={repeticionesDe(s).join(", ")}
                      onBlur={(e) => {
                        const horas = horasEn(e.target.value);
                        if (horas.join() !== repeticionesDe(s).join()) void hacer(() => cambiarServicio(lunes, semana, s, { repeticiones: horas }));
                      }}
                      onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
                      className="mt-1 block min-h-11 w-36 rounded-xl border border-stone-300 bg-white px-3 text-base text-stone-900"
                    />
                  </label>
                )}
                {manual && (
                  <button
                    className={BOTON} disabled={ocupado}
                    onClick={() => confirm(`¿Eliminar el evento "${nombre}" y su checklist?`) && void hacer(() => eliminarEventoManual(s))}
                  >
                    Eliminar
                  </button>
                )}
              </div>
            )}
          </header>

          {(s.notas || s.intolerancias) && (
            <p className="border-b border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
              {[s.notas, s.intolerancias && `Intolerancias: ${s.intolerancias}`].filter(Boolean).join(" · ")}
            </p>
          )}

          {lineas.length === 0 ? (
            <p className="px-3 py-4 text-sm text-stone-500">
              {!s.menu_id ? "Sin menú de coffee asignado." : "Pulsa «Generar hoja» o «Actualizar hoja» para calcular las cantidades."}
              {s.menu_texto ? ` La ODS dice: ${s.menu_texto}.` : ""}
            </p>
          ) : (
            <>
              <div className={`hidden gap-x-2 border-b border-stone-200 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-stone-500 @xl:grid print:grid ${turnosDe(s).length > 1 ? COLUMNAS_VARIAS : COLUMNAS_UNA}`}>
                <span>Producto</span><span className="text-right">Cantidad</span><span>Unidad</span><span className="text-right">Hecho</span>
              </div>
              <ul className="divide-y divide-stone-200">
                {lineas.map((l) => {
                  const receta = semana!.recetas.find((r) => r.id === l.receta_id);
                  const ts = receta ? vista!.tareasDe(l) : [];
                  const h = ts.filter((t) => hechas.has(clave(s.id, t.id))).length;
                  const turnos = turnosDe(s);
                  const varios = turnos.length > 1;
                  const listo = turnos.every((t) => hechas.has(claveProducto(l.id, t)));
                  return (
                    <li
                      key={l.id} data-producto={l.producto}
                      className={`grid min-h-14 grid-cols-[1fr_auto_2rem_auto] items-center gap-x-2 px-3 py-1 ${varios ? COLUMNAS_VARIAS : COLUMNAS_UNA} ${l.id === fichaId ? "bg-blue-50" : listo ? "bg-emerald-50" : ""}`}
                    >
                      <span className="min-w-0">
                        {receta ? (
                          <button
                            onClick={() => poner({ ficha: l.id })}
                            className="flex min-h-12 w-full items-center gap-1 text-left font-semibold text-blue-700 underline underline-offset-4 hover:text-blue-900"
                          >
                            {l.producto} <span aria-hidden>›</span>
                          </button>
                        ) : (
                          <>
                            <span className="block">{l.producto}</span>
                            {l.notas && <span className="block text-xs text-stone-500">{l.notas}</span>}
                          </>
                        )}
                        {ts.length > 0 && (
                          <span className="block text-xs text-stone-500 print:hidden">Receta: {h}/{ts.length} pasos</span>
                        )}
                      </span>
                      <span className="text-right text-2xl font-semibold tabular-nums @xl:text-xl">{numero(cantidadEfectiva(l))}</span>
                      <span className="text-sm text-stone-500">{unidadTexto(l.unidad)}</span>
                      <span className={`flex flex-wrap gap-2 py-1 @xl:col-span-1 @xl:justify-end print:col-span-1 ${varios ? "col-span-full" : "justify-end"}`}>
                        {checks(l, turnos, varios)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </section>
      ))}

      {abierta && (
        <CoffeeFicha
          key={lineaAbierta!.id}
          linea={lineaAbierta!}
          servicio={eventoAbierto!.s}
          evento={eventoAbierto!.nombre}
          receta={recetaAbierta!}
          ingredientes={vista!.fichaDe(lineaAbierta!)!.ingredientes}
          tareas={vista!.tareasDe(lineaAbierta!)}
          avisoOrden={vista!.fichaDe(lineaAbierta!)!.aviso}
          hechas={hechas}
          alMarcar={(t, v) => void marcar(eventoAbierto!.s.id, t, v)}
          alCerrar={cerrarFicha}
        />
      )}
    </div>
  );
}

function NuevoEvento({
  lunes, menus, ocupado, alGuardar,
}: { lunes: string; menus: Semana["menus"]; ocupado: boolean; alGuardar: (e: EventoNuevo) => void }) {
  const hoy = hoyIso();
  const [f, setF] = useState<EventoNuevo>({
    fecha: lunesDe(hoy) === lunes ? hoy : lunes,
    hora_inicio: "10:00", hora_fin: "10:30", nombre: "", sala: "", pax: 15, menu_id: "", notas: "", repeticiones: "",
  });
  const campo = "mt-1 block min-h-11 w-full rounded-xl border border-stone-300 bg-white px-3 text-base text-stone-900";
  const poner = <K extends keyof EventoNuevo>(k: K, v: EventoNuevo[K]) => setF((a) => ({ ...a, [k]: v }));
  const enviar = (e: FormEvent) => {
    e.preventDefault();
    alGuardar(f);
  };
  return (
    <form onSubmit={enviar} className="grid gap-3 rounded-2xl border border-stone-200 bg-white p-4 text-sm text-stone-500 sm:grid-cols-2 lg:grid-cols-4 print:hidden">
      <label>Cliente o evento<input required className={campo} value={f.nombre} onChange={(e) => poner("nombre", e.target.value)} /></label>
      <label>Salón<input className={campo} value={f.sala} onChange={(e) => poner("sala", e.target.value)} /></label>
      <label>Fecha<input required type="date" min={lunes} max={sumarDias(lunes, 6)} className={campo} value={f.fecha} onChange={(e) => poner("fecha", e.target.value)} /></label>
      <label>Asistentes<input required type="number" min={1} className={campo} value={f.pax} onChange={(e) => poner("pax", Number(e.target.value))} /></label>
      <label>Empieza<input type="time" className={campo} value={f.hora_inicio} onChange={(e) => poner("hora_inicio", e.target.value)} /></label>
      <label>Termina<input type="time" className={campo} value={f.hora_fin} onChange={(e) => poner("hora_fin", e.target.value)} /></label>
      <label>Horas de repetición<input className={campo} value={f.repeticiones} onChange={(e) => poner("repeticiones", e.target.value)} placeholder="11:30, 13:00" /></label>
      <label>Menú
        <select required className={campo} value={f.menu_id} onChange={(e) => poner("menu_id", e.target.value)}>
          <option value="">Elegir menú…</option>
          {menus.map((m) => <option key={m.id} value={m.id}>{m.nombre}</option>)}
        </select>
      </label>
      <label>Observaciones<input className={campo} value={f.notas} onChange={(e) => poner("notas", e.target.value)} placeholder="Ej.: Tiene dos repeticiones" /></label>
      <button disabled={ocupado} className="min-h-11 rounded-xl bg-stone-900 px-4 font-medium text-white disabled:opacity-50 sm:col-span-2 lg:col-span-4">
        Guardar evento
      </button>
    </form>
  );
}
