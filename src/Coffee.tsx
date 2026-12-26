import { confirmar } from "./confirmar";
// Hoja de producción semanal de Coffee. Los productos con receta salen en azul y abren su ficha.
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { useAuth } from "./auth";
import CoffeeFicha from "./CoffeeFicha";
import CoffeeTotales from "./CoffeeTotales";
import CoffeePedidos from "./CoffeePedidos";
import CoffeeInventario from "./CoffeeInventario";
import { libroCoffee, type EventoExcel } from "./excelCoffee";
import { catalogoPedido, claveStock, pedidoDe, recuentoReciente, totalesDeSemana } from "./totalesCoffee";
import {
  cantidadEfectiva, csv, fechaCorta, fechaLarga, hora, horasEn, hoyIso, lunesDe, numero, repeticionesDe, segunOrden, sumarDias, turnosDe, unidadTexto,
  type HojaLinea, type Marca, type Servicio, type Tarea,
} from "./coffeeReglas";
import {
  cambiarEstadoHoja, cambiarServicio, cargarMarcas, cargarMarcasProducto, cargarSemanaAlDia, crearEvento, eliminarEventoManual,
  escucharCambios, semanasConCoffee, guardarExistencia, guardarMarca, guardarMarcaProducto, sincronizarHoja, type EventoNuevo, type MarcaProducto, type Semana,
} from "./coffeeDatos";
import { Cabecera, Icono } from "./ui";

const clave = (servicio: string, tarea: string) => `${servicio}:${tarea}`;
const claveProducto = (linea: string, turno: string) => `p:${linea}:${turno}`;
// Columnas de la hoja: con repeticiones, la de «Hecho» necesita sitio para varias horas.
const COLUMNAS_UNA = "@xl:grid-cols-[1fr_5.5rem_3rem_3.5rem] print:grid-cols-[1fr_5.5rem_3rem_3.5rem]";
const COLUMNAS_VARIAS = "@xl:grid-cols-[1fr_5.5rem_3rem_12rem] print:grid-cols-[1fr_5.5rem_3rem_12rem]";
const BOTON = "btn";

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
  const [corrigiendo, setCorrigiendo] = useState("");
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
      const s = await cargarSemanaAlDia(lunes, esAdmin);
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
          className={`flex min-h-12 min-w-14 flex-col items-center justify-center rounded-xl border-2 px-1 text-sm font-bold leading-tight tabular-nums transition-colors print:border-stone-500 ${ok ? "border-emerald-600 bg-emerald-600 text-white" : "border-stone-300 bg-white text-stone-500 hover:border-emerald-600"}`}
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
  const sinSumar = vista?.eventos.filter((e) => !e.lineas.length).map((e) => `${e.nombre} (${fechaCorta(e.s.fecha)}, ${hora(e.s.hora_inicio)})`) ?? [];

  // Los Excel salen con el mismo diseño que la plantilla "Coffes".
  const totalesExcel = () => ({
    dias: Array.from({ length: 7 }, (_, i) => sumarDias(lunes, i)),
    filas: totales?.grupos.flatMap((g) => g.filas) ?? [],
  });
  function bajarExcel(nombre: string, datos: Uint8Array<ArrayBuffer>) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([datos], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
    a.download = `${nombre} ${fechaCorta(lunes).replace(/\//g, "-")}.xlsx`;
    a.click();
    URL.revokeObjectURL(a.href);
  }
  function descargarTotales() {
    if (totales) bajarExcel("Coffes totales semana", libroCoffee([], totalesExcel()));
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
    const eventos: EventoExcel[] = visibles.filter((e) => e.lineas.length).map((e) => ({
      fecha: e.s.fecha, nombre: e.nombre, sala: e.s.sala ?? "", pax: e.s.pax,
      inicio: hora(e.s.hora_inicio), fin: hora(e.s.hora_fin), turnos: turnosDe(e.s),
      notas: [e.s.notas, e.s.intolerancias && `Intolerancias: ${e.s.intolerancias}`].filter(Boolean).join(" · "),
      filas: e.lineas.map((l) => ({ producto: l.producto, cantidad: cantidadEfectiva(l), unidad: unidadTexto(l.unidad) })),
    }));
    if (eventos.length) bajarExcel("Coffes semana", libroCoffee(eventos, totalesExcel()));
  }

  const titulo = pestana === "totales" ? "Totales de la semana" : pestana === "pedidos" ? "Pedidos" : pestana === "inventario" ? "Inventario" : "Hoja de producción";
  const publicada = semana?.hoja?.estado === "publicada";

  return (
    <div className={`space-y-4 [--ancho-ficha:min(32rem,56vw)] ${abierta ? "md:pr-[var(--ancho-ficha)] print:pr-0" : ""}`}>
      <Cabecera
        sobre="Coffee break"
        titulo={titulo}
        acciones={
          <>
            <div className="flex items-center rounded-xl border border-stone-300 bg-white">
              <button className="flex min-h-11 min-w-11 items-center justify-center rounded-l-xl hover:bg-bosque-50" onClick={() => poner({ semana: sumarDias(lunes, -7), ficha: null })} aria-label="Semana anterior">
                <Icono nombre="izquierda" className="h-4 w-4" />
              </button>
              <input
                type="date" value={lunes} aria-label="Ir a la semana de"
                onChange={(e) => e.target.value && poner({ semana: lunesDe(e.target.value), ficha: null })}
                className="min-h-11 border-x border-stone-200 bg-transparent px-2 text-sm"
              />
              <button className="flex min-h-11 min-w-11 items-center justify-center rounded-r-xl hover:bg-bosque-50" onClick={() => poner({ semana: sumarDias(lunes, 7), ficha: null })} aria-label="Semana siguiente">
                <Icono nombre="derecha" className="h-4 w-4" />
              </button>
            </div>
            <button
              className={`${BOTON} ${tactil ? "btn-primario" : ""}`}
              aria-pressed={tactil}
              onClick={() => {
                localStorage.setItem("coffee.tactil", tactil ? "0" : "1");
                setTactil(!tactil);
              }}
            >
              <Icono nombre="cocina" className="h-4 w-4" />
              <span className="sr-only sm:not-sr-only">Modo cocina</span>
            </button>
          </>
        }
      >
        <span className="mr-2">Semana del {fechaCorta(lunes)} al {fechaCorta(sumarDias(lunes, 6))}</span>
        {semana?.hoja && (
          <span className={`chip ${publicada ? "chip-ok" : "chip-aviso"} !whitespace-normal`}>{publicada ? "Publicada" : "Borrador (la cocina aún no la ve)"}</span>
        )}
      </Cabecera>

      <div className="flex flex-wrap items-center gap-3 print:hidden">
        <nav className="flex min-w-0 flex-1 basis-72 gap-1 rounded-2xl bg-stone-200 p-1" aria-label="Vista">
          {([["Coffee", "coffee"], ["Totales", "totales"], ...(esAdmin ? [["Pedidos", "pedidos"]] : []), ...(esAdmin && INVENTARIO ? [["Inventario", "inventario"]] : [])]).map(([texto, v]) => (
            <button
              key={v} onClick={() => poner({ vista: v === "coffee" ? null : v, ficha: null }, true)} aria-pressed={pestana === v}
              className={`min-h-11 flex-1 rounded-xl text-xs font-bold sm:text-sm ${pestana === v ? "bg-bosque-700 text-white shadow" : "text-stone-600 hover:bg-white/60"}`}
            >
              {texto}
            </button>
          ))}
        </nav>

        {semana && (
          <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap">
            {esAdmin && (
              <>
                <button className={BOTON} aria-expanded={nuevo} onClick={() => setNuevo((v) => !v)}>+ Evento sin orden</button>
                {semana.servicios.length > 0 && (
                  <button className={`${BOTON} ${semana.hoja ? "" : "btn-primario"}`} disabled={ocupado} onClick={() => hacer(() => sincronizarHoja(lunes, semana, semana.servicios))}>
                    <Icono nombre="actualizar" className="h-4 w-4" />
                    {semana.hoja ? "Actualizar hoja" : "Generar hoja"}
                  </button>
                )}
                {semana.hoja && (
                  <button
                    className={`${BOTON} ${publicada ? "" : "btn-primario"}`} disabled={ocupado}
                    onClick={() => hacer(() => cambiarEstadoHoja(semana.hoja!.id, semana.hoja!.estado === "publicada" ? "borrador" : "publicada"))}
                  >
                    {semana.hoja.estado === "publicada" ? "Volver a borrador" : "Publicar para cocina"}
                  </button>
                )}
              </>
            )}
            {(semana.lineas.length > 0 || pestana === "inventario") && (
              <>
                <button className={`${BOTON} btn-cobre`} onClick={pestana === "totales" ? descargarTotales : pestana === "pedidos" ? descargarPedido : pestana === "inventario" ? descargarInventario : descargar}>
                  <Icono nombre="descargar" className="h-4 w-4" />
                  {pestana === "coffee" || pestana === "totales" ? "Descargar Excel" : "Descargar Excel (CSV)"}
                </button>
                <button className={BOTON} onClick={() => window.print()}><Icono nombre="imprimir" className="h-4 w-4" />Imprimir</button>
              </>
            )}
          </div>
        )}
      </div>

      {error && <p role="alert" className="aviso aviso-error">{error}</p>}
      {!semana && !error && <p className="text-sm text-stone-500">Cargando…</p>}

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
              className={`min-h-11 shrink-0 rounded-full border px-4 text-sm font-bold first-letter:uppercase ${dia === d ? "border-bosque-700 bg-bosque-700 text-white" : "border-stone-300 bg-white text-stone-700 hover:border-bosque-400"}`}
            >
              {d ? fechaLarga(d) : "Toda la semana"}
            </button>
          ))}
        </nav>
      )}

      {enCoffee && total > 0 && (
        <section className="tarjeta p-4 print:hidden">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="text-2xl font-bold tabular-nums text-bosque-700">{Math.round((100 * hechasTotal) / total)}%</span>
              <p className="text-sm">
                Hecho: <b>{hechasTotal}</b> de {total} · <b>{total - hechasTotal}</b> pendientes
              </p>
            </div>
            {pendientes.length > 0 && (
              <button className={`${BOTON} btn-sm`} aria-expanded={verPendientes} onClick={() => setVerPendientes((v) => !v)}>
                {verPendientes ? "Ocultar pendientes" : "Ver pendientes"}
              </button>
            )}
          </div>
          <div className="barra mt-3"><div style={{ width: `${(100 * hechasTotal) / total}%` }} /></div>
          {verPendientes && (
            <ul className="mt-3 divide-y divide-stone-200">
              {pendientes.map((p) => (
                <li key={p.linea.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span>
                    {p.linea.receta_id ? (
                      <button className="text-sm font-bold text-blue-800 underline underline-offset-4" onClick={() => poner({ ficha: p.linea.id })}>{p.linea.producto}</button>
                    ) : (
                      <span className="text-sm font-bold">{p.linea.producto}</span>
                    )}
                    <span className="block text-xs text-stone-500">{numero(cantidadEfectiva(p.linea))} {unidadTexto(p.linea.unidad)} · {fechaCorta(p.s.fecha)} · {p.nombre}</span>
                  </span>
                  <span className="flex flex-wrap gap-2">{checks(p.linea, p.quedan, turnosDe(p.s).length > 1)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      {vista && vista.eventos.length === 0 && (
        esAdmin
          ? <SemanaVacia lunes={lunes} alElegir={(l) => poner({ semana: l, ficha: null })} />
          : <p className="vacio">No hay ninguna hoja de coffee publicada para esta semana.</p>
      )}

      {enCoffee && visibles.map(({ s, lineas, nombre, manual }) => (
        <section key={s.id} data-evento={nombre} className="tarjeta @container overflow-hidden print:break-inside-avoid">
          <header className="border-b border-stone-200 border-l-4 border-l-cobre-500 px-4 py-3">
            <p className="sobretitulo first-letter:uppercase">
              {fechaLarga(s.fecha)} · {hora(s.hora_inicio)}{s.hora_fin ? `–${hora(s.hora_fin)}` : ""}
            </p>
            <h2 className="mt-1 text-xl font-bold leading-tight text-bosque-900">{nombre}</h2>
            <p className="mt-2 flex flex-wrap items-center gap-2">
              <span className="chip"><Icono nombre="lugar" className="h-3.5 w-3.5" />{s.sala ?? "Sin salón"}</span>
              <span className="chip"><Icono nombre="usuarios" className="h-3.5 w-3.5" />{s.pax ?? "?"} pax</span>
              {turnosDe(s).length > 1 && (
                <span className="chip chip-cobre !whitespace-normal"><Icono nombre="reloj" className="h-3.5 w-3.5" />Se sirve {turnosDe(s).length} veces: {turnosDe(s).join(" · ")} (las cantidades son para cada vez)</span>
              )}
              {semana?.menus.filter((m) => m.id === s.menu_id).map((m) => <span key={m.id} className="chip chip-ok !whitespace-normal">{m.nombre}</span>)}
              {esAdmin && s.menu_id && (
                <button
                  onClick={() => setCorrigiendo((v) => (v === s.id ? "" : s.id))} aria-expanded={corrigiendo === s.id}
                  className="btn btn-sm ml-auto print:hidden"
                >
                  {corrigiendo === s.id ? "Cerrar" : "Corregir"}
                </button>
              )}
            </p>
          </header>

          {esAdmin && semana && (!s.menu_id || corrigiendo === s.id) && (
            <div className="flex flex-wrap items-end gap-3 border-b border-stone-200 bg-stone-50 px-4 py-2.5 print:hidden">
              <label className="etiqueta">
                Asistentes
                <input
                  key={`${s.id}-${s.pax}`} type="number" min={1} defaultValue={s.pax ?? ""} disabled={ocupado}
                  onBlur={(e) => {
                    const pax = Math.round(Number(e.target.value));
                    if (pax > 0 && pax !== s.pax) void hacer(() => cambiarServicio(lunes, semana, s, { pax }));
                  }}
                  onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
                  className="campo !w-24"
                />
              </label>
              <label className="etiqueta min-w-0">
                Menú
                <select
                  value={s.menu_id ?? ""} disabled={ocupado}
                  onChange={(e) => void hacer(() => cambiarServicio(lunes, semana, s, { menu_id: e.target.value || null }))}
                  className="campo max-w-72 !text-sm"
                >
                  <option value="">Elegir menú…</option>
                  {semana.menus.map((m) => <option key={m.id} value={m.id}>{m.nombre}</option>)}
                </select>
              </label>
              {/* En los eventos de una orden, las horas salen siempre de la orden. */}
              {manual && (
                <label className="etiqueta">
                  Horas de repetición
                  <input
                    key={`${s.id}-${repeticionesDe(s).join()}`} type="text" placeholder="11:30, 13:00" disabled={ocupado}
                    defaultValue={repeticionesDe(s).join(", ")}
                    onBlur={(e) => {
                      const horas = horasEn(e.target.value);
                      if (horas.join() !== repeticionesDe(s).join()) void hacer(() => cambiarServicio(lunes, semana, s, { repeticiones: horas }));
                    }}
                    onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
                    className="campo !w-36"
                  />
                </label>
              )}
              {manual && (
                <button
                  className={`${BOTON} btn-peligro ml-auto`} disabled={ocupado}
                  onClick={async () => {
                    if (await confirmar({ titulo: "¿Eliminar este evento?", texto: `${nombre}. Se borrará también su checklist.`, boton: "Eliminar", peligro: true })) void hacer(() => eliminarEventoManual(s));
                  }}
                >
                  Eliminar
                </button>
              )}
            </div>
          )}

          {(s.notas || s.intolerancias) && (
            <p className="flex gap-2 border-b border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-900">
              <Icono nombre="alerta" className="mt-0.5 h-4 w-4" />
              {[s.notas, s.intolerancias && `Intolerancias: ${s.intolerancias}`].filter(Boolean).join(" · ")}
            </p>
          )}

          {esAdmin && semana?.menus.some((m) => m.id === s.menu_id && m.descripcion?.startsWith("Creada desde la orden")) && (
            <p className="flex gap-2 border-b border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-900 print:hidden">
              <Icono nombre="alerta" className="mt-0.5 h-4 w-4" />
              Coffee modificado: la ficha se montó con los platos de la orden. Revisa las cantidades antes de producir.
              {semana.menus.find((m) => m.id === s.menu_id)?.descripcion?.replace("Creada desde la orden de servicio.", "")}
            </p>
          )}

          {lineas.length === 0 ? (
            <p className="px-4 py-5 text-sm text-stone-500">
              {!s.menu_id ? "Sin menú de coffee asignado." : "Pulsa «Generar hoja» o «Actualizar hoja» para calcular las cantidades."}
              {s.menu_texto ? ` La ODS dice: ${s.menu_texto}.` : ""}
            </p>
          ) : (
            <>
              <div className={`hidden gap-x-2 border-b border-stone-200 bg-bosque-50 px-4 py-2 text-xs font-bold uppercase tracking-wide text-bosque-800 @xl:grid print:grid ${turnosDe(s).length > 1 ? COLUMNAS_VARIAS : COLUMNAS_UNA}`}>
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
                      className={`grid min-h-16 grid-cols-[1fr_auto_2rem_auto] items-center gap-x-2 px-4 py-1.5 transition-colors ${varios ? COLUMNAS_VARIAS : COLUMNAS_UNA} ${l.id === fichaId ? "bg-cobre-50" : listo ? "bg-emerald-50" : ""}`}
                    >
                      <span className="min-w-0">
                        {receta ? (
                          <button
                            onClick={() => poner({ ficha: l.id })}
                            className="flex min-h-12 w-full items-center gap-2 text-left text-sm font-bold text-blue-800 underline underline-offset-4 hover:text-blue-900"
                          >
                            <Icono nombre="fichas" className="h-4 w-4 print:hidden" />
                            {l.producto} <span aria-hidden>›</span>
                          </button>
                        ) : (
                          <>
                            <span className="block text-sm">{l.producto}</span>
                            {l.notas && <span className="block text-xs text-stone-500">{l.notas}</span>}
                          </>
                        )}
                        {ts.length > 0 && (
                          <span className="block text-xs text-stone-500 print:hidden">Receta: {h}/{ts.length} pasos</span>
                        )}
                      </span>
                      <span className="text-right text-2xl font-bold tabular-nums @xl:text-xl">{numero(cantidadEfectiva(l))}</span>
                      <span className="text-xs text-stone-500">{unidadTexto(l.unidad)}</span>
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

function SemanaVacia({ lunes, alElegir }: { lunes: string; alElegir: (lunes: string) => void }) {
  const [semanas, setSemanas] = useState<{ lunes: string; cuantos: number }[]>([]);
  useEffect(() => {
    semanasConCoffee().then((s) => setSemanas(s.filter((x) => x.lunes !== lunes).slice(0, 6))).catch(() => {});
  }, [lunes]);
  return (
    <div className="vacio space-y-3 print:hidden">
      <p>Esta semana no hay coffees. Los de las órdenes de servicio que subas aparecen aquí solos.</p>
      {semanas.length > 0 && (
        <>
          <p className="font-bold text-stone-700">Tienes coffees en:</p>
          <div className="flex flex-wrap justify-center gap-2">
            {semanas.map((s) => (
              <button key={s.lunes} onClick={() => alElegir(s.lunes)} className="btn">
                {fechaCorta(s.lunes)} al {fechaCorta(sumarDias(s.lunes, 6))} · {s.cuantos}
              </button>
            ))}
          </div>
        </>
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
  const poner = <K extends keyof EventoNuevo>(k: K, v: EventoNuevo[K]) => setF((a) => ({ ...a, [k]: v }));
  const enviar = (e: FormEvent) => {
    e.preventDefault();
    alGuardar(f);
  };
  return (
    <form onSubmit={enviar} className="tarjeta print:hidden">
      <div className="tarjeta-titulo"><h2>Evento sin orden de servicio</h2></div>
      <div className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
        <label className="etiqueta">Cliente o evento<input required className="campo" value={f.nombre} onChange={(e) => poner("nombre", e.target.value)} /></label>
        <label className="etiqueta">Salón<input className="campo" value={f.sala} onChange={(e) => poner("sala", e.target.value)} /></label>
        <label className="etiqueta">Fecha<input required type="date" min={lunes} max={sumarDias(lunes, 6)} className="campo" value={f.fecha} onChange={(e) => poner("fecha", e.target.value)} /></label>
        <label className="etiqueta">Asistentes<input required type="number" min={1} className="campo" value={f.pax} onChange={(e) => poner("pax", Number(e.target.value))} /></label>
        <label className="etiqueta">Empieza<input type="time" className="campo" value={f.hora_inicio} onChange={(e) => poner("hora_inicio", e.target.value)} /></label>
        <label className="etiqueta">Termina<input type="time" className="campo" value={f.hora_fin} onChange={(e) => poner("hora_fin", e.target.value)} /></label>
        <label className="etiqueta">Horas de repetición<input className="campo" value={f.repeticiones} onChange={(e) => poner("repeticiones", e.target.value)} placeholder="11:30, 13:00" /></label>
        <label className="etiqueta">Menú
          <select required className="campo" value={f.menu_id} onChange={(e) => poner("menu_id", e.target.value)}>
            <option value="">Elegir menú…</option>
            {menus.map((m) => <option key={m.id} value={m.id}>{m.nombre}</option>)}
          </select>
        </label>
        <label className="etiqueta sm:col-span-2 lg:col-span-4">Observaciones<input className="campo" value={f.notas} onChange={(e) => poner("notas", e.target.value)} placeholder="Ej.: Tiene dos repeticiones" /></label>
        <button disabled={ocupado} className="btn btn-primario sm:col-span-2 lg:col-span-4">Guardar evento</button>
      </div>
    </form>
  );
}
