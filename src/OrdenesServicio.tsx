import { confirmar } from "./confirmar";
import { useCallback, useEffect, useState, type ChangeEvent } from "react";
import { Link } from "react-router-dom";
import { fechaCorta, lunesDe } from "./coffeeReglas";
import { supabase } from "./supabase";
import { parsearOds, VERSION_LECTURA, type OdsParseada } from "./ods";
import { releerOds } from "./releerOds";
import { esCoffeePropio } from "./coffeeModificado";
import { lineasDePdf } from "./pdfTexto";
import {
  prepararServicios, type Area, type Equivalencia, type MenuFicha, type Regla, type ServicioPreparado,
} from "./servicios";
import { Cabecera, Icono } from "./ui";

type Referencias = { reglas: Regla[]; equivalencias: Equivalencia[]; menus: MenuFicha[] };

type Cargada = {
  id: string;
  archivo: File;
  lineas: string[];
  ods: OdsParseada;
  servicios: ServicioPreparado[];
  incluir: boolean;
  existenteId: string | null; // la ODS ya guardada de esta misma reserva, si la hay
  estado: "pendiente" | "guardando" | "guardada" | "error";
  mensaje?: string;
  verTexto: boolean;
};

type Guardada = {
  id: string; numero_contrato: string | null; nombre_reserva: string; cliente: string | null;
  fecha_llegada: string | null; fecha_salida: string | null; estado_reserva: string | null;
  servicios: { count: number }[];
};

const AREAS: { valor: Area | ""; texto: string }[] = [
  { valor: "", texto: "Sin clasificar" },
  { valor: "coffees", texto: "Coffees" },
  { valor: "eventos", texto: "Eventos" },
  { valor: "mesas", texto: "Mesas" },
];

const COLOR_ALERTA = {
  info: "bg-bosque-50 text-bosque-800 border-bosque-200",
  aviso: "bg-amber-50 text-amber-900 border-amber-200",
  error: "bg-red-50 text-red-800 border-red-200",
} as const;

function fechaLarga(iso: string) {
  const [a, m, d] = iso.split("-").map(Number);
  return new Date(a, m - 1, d).toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
}

export default function OrdenesServicio() {
  const [ref, setRef] = useState<Referencias | null>(null);
  const [cargadas, setCargadas] = useState<Cargada[]>([]);
  const [guardadas, setGuardadas] = useState<Guardada[]>([]);
  const [leyendo, setLeyendo] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [releyendo, setReleyendo] = useState<string | null>(null);
  const [avisoRelectura, setAvisoRelectura] = useState<string | null>(null);

  const cargarGuardadas = useCallback(async () => {
    const { data } = await supabase
      .from("ods")
      .select("id,numero_contrato,nombre_reserva,cliente,fecha_llegada,fecha_salida,estado_reserva,servicios(count)")
      .order("created_at", { ascending: false })
      .limit(60);
    setGuardadas((data as unknown as Guardada[]) ?? []);
  }, []);

  useEffect(() => {
    (async () => {
      const [r, e, m] = await Promise.all([
        supabase.from("reglas_clasificacion").select("patron,area,prioridad").eq("activa", true),
        supabase.from("equivalencias_menu").select("texto_ods,menu_id,area"),
        supabase.from("menus").select("id,nombre,area").eq("activo", true),
      ]);
      if (r.error || e.error || m.error) {
        setError("No se han podido cargar las reglas y los menús. Comprueba que has ejecutado los SQL 01 y 03.");
        return;
      }
      setRef({
        reglas: (r.data ?? []) as Regla[],
        equivalencias: (e.data ?? []) as Equivalencia[],
        menus: (m.data ?? []) as MenuFicha[],
      });
    })();
    cargarGuardadas();
  }, [cargarGuardadas]);

  async function alElegir(ev: ChangeEvent<HTMLInputElement>) {
    const archivos = Array.from(ev.target.files ?? []);
    ev.target.value = "";
    if (!archivos.length || !ref) return;
    setLeyendo(true);
    setError(null);
    try {
      // pdf.js se carga solo cuando hace falta
      const pdfjs = await import("pdfjs-dist");
      const worker = (await import("pdfjs-dist/build/pdf.worker.min.mjs?url")).default;
      pdfjs.GlobalWorkerOptions.workerSrc = worker;

      const nuevas: Cargada[] = [];
      for (const archivo of archivos) {
        try {
          const pdf = await pdfjs.getDocument({ data: new Uint8Array(await archivo.arrayBuffer()) }).promise;
          const lineas = await lineasDePdf(pdf);
          const ods = parsearOds(lineas);
          const servicios = prepararServicios(ods, ref.reglas, ref.equivalencias, ref.menus);
          // La misma reserva: por número de contrato; si una guardada antes no lo tenía, por nombre y fecha de llegada.
          let existenteId: string | null = null;
          if (ods.numeroContrato) {
            const { data } = await supabase.from("ods").select("id").eq("numero_contrato", ods.numeroContrato).limit(1);
            existenteId = data?.[0]?.id ?? null;
          }
          if (!existenteId && ods.nombreReserva && ods.fechaLlegada) {
            const { data } = await supabase.from("ods").select("id").eq("nombre_reserva", ods.nombreReserva)
              .eq("fecha_llegada", ods.fechaLlegada).not("documento_id", "is", null).limit(1);
            existenteId = data?.[0]?.id ?? null;
          }
          nuevas.push({
            id: crypto.randomUUID(), archivo, lineas, ods, servicios,
            incluir: servicios.length > 0, existenteId, estado: "pendiente", verTexto: false,
          });
        } catch (e) {
          setError(`No se ha podido leer "${archivo.name}": ${(e as Error).message}`);
        }
      }
      // Lo último que se carga va arriba, también dentro de una misma tanda (la última leída, primera).
      setCargadas((c) => [...nuevas.reverse(), ...c]);
    } finally {
      setLeyendo(false);
    }
  }

  function cambiar(idOds: string, clave: string, cambios: Partial<ServicioPreparado>) {
    setCargadas((cs) =>
      cs.map((c) =>
        c.id !== idOds ? c : { ...c, servicios: c.servicios.map((s) => (s.clave === clave ? { ...s, ...cambios } : s)) },
      ),
    );
  }

  async function guardar(c: Cargada) {
    const marcar = (estado: Cargada["estado"], mensaje?: string) =>
      setCargadas((cs) => cs.map((x) => (x.id === c.id ? { ...x, estado, mensaje } : x)));
    marcar("guardando");
    try {
      // 1. si ya existía esa reserva, se reemplaza
      if (c.existenteId) {
        const { error: e } = await supabase.from("ods").delete().eq("id", c.existenteId);
        if (e) throw e;
      }
      // 2. el PDF original, en el almacén privado
      const ruta = `ods/${crypto.randomUUID()}.pdf`;
      const sub = await supabase.storage.from("documentos").upload(ruta, c.archivo, { contentType: "application/pdf" });
      if (sub.error) throw sub.error;
      const doc = await supabase
        .from("documentos")
        .insert({ tipo: "ods", nombre_archivo: c.archivo.name, storage_path: ruta, estado: "procesado" })
        .select("id")
        .single();
      if (doc.error) throw doc.error;
      // 3. la ODS
      const o = await supabase
        .from("ods")
        .insert({
          documento_id: doc.data.id,
          numero_contrato: c.ods.numeroContrato,
          nombre_reserva: c.ods.nombreReserva ?? c.archivo.name,
          cliente: c.ods.cliente,
          estado_reserva: c.ods.estadoReserva === "DEF" || c.ods.estadoReserva === "TEN" ? c.ods.estadoReserva : null,
          fecha_llegada: c.ods.fechaLlegada,
          fecha_salida: c.ods.fechaSalida,
          notas_generales: c.ods.intolerancias,
          lectura_version: VERSION_LECTURA,
        })
        .select("id")
        .single();
      if (o.error) throw o.error;
      // 4. los servicios
      const sv = await supabase
        .from("servicios")
        .insert(
          c.servicios.map((s) => ({
            ods_id: o.data.id, fecha: s.fecha, hora_inicio: s.horaInicio, hora_fin: s.horaFin,
            funcion: s.funcion, sala: s.sala || null, pax: s.pax, estado: s.estado, area: s.area,
            area_confirmada: false, menu_texto: s.menuTexto, menu_id: s.menuId,
            intolerancias: s.intolerancias, notas: s.notas,
          })),
        )
        .select("id");
      if (sv.error) throw sv.error;
      const ids = sv.data.map((x) => x.id as string);
      // 5. platos y alertas
      const lineas = c.servicios.flatMap((s, i) => s.platos.map((d, n) => ({ servicio_id: ids[i], orden: n, descripcion: d })));
      if (lineas.length) {
        const l = await supabase.from("servicio_lineas").insert(lineas);
        if (l.error) throw l.error;
      }
      const alertas = [
        ...c.ods.avisos.map((m) => ({ ods_id: o.data.id, servicio_id: null, severidad: "aviso", codigo: "lectura", mensaje: m })),
        ...c.servicios.flatMap((s, i) =>
          s.alertas.map((a) => ({ ods_id: o.data.id, servicio_id: ids[i], severidad: a.severidad, codigo: a.codigo, mensaje: a.mensaje })),
        ),
      ];
      if (alertas.length) {
        const a = await supabase.from("alertas").insert(alertas);
        if (a.error) throw a.error;
      }
      marcar("guardada", `Guardada: ${c.servicios.length} servicios.`);
      cargarGuardadas();
    } catch (e) {
      marcar("error", (e as { message?: string }).message ?? "Error al guardar");
    }
  }

  // Vuelve a leer el PDF que se guardó (sin subirlo otra vez) y actualiza sus servicios en su sitio.
  async function releer(g: Guardada) {
    if (!ref) return;
    setReleyendo(g.id);
    setError(null);
    setAvisoRelectura(null);
    try {
      const r = await releerOds(g.id, ref);
      setAvisoRelectura(
        r.sinCambios
          ? `«${g.nombre_reserva}»: la lectura nueva no encontró servicios de comida; no se ha tocado nada.`
          : `«${g.nombre_reserva}» actualizada: ${r.servicios} servicios` +
            (r.nuevos ? `, ${r.nuevos} nuevo(s)` : "") + (r.quitados ? `, ${r.quitados} quitado(s)` : "") + ".",
      );
      cargarGuardadas();
    } catch (e) {
      setError(`No se ha podido releer «${g.nombre_reserva}»: ${(e as Error).message}`);
    } finally {
      setReleyendo(null);
    }
  }

  async function eliminar(g: Guardada) {
    if (!(await confirmar({
      titulo: "¿Eliminar esta orden de servicio?",
      texto: `${g.nombre_reserva ?? "Sin nombre"}. Se borrarán también todos sus servicios.`,
      boton: "Eliminar", peligro: true,
    }))) return;
    const { error: e } = await supabase.from("ods").delete().eq("id", g.id);
    if (e) setError("No se ha podido eliminar: " + e.message);
    else cargarGuardadas();
  }

  return (
    <div className="space-y-6">
      <Cabecera sobre="Gestión" titulo="Órdenes de servicio">
        Sube una o varias ODS en PDF. La aplicación lee los servicios, los clasifica y te avisa de lo que debes revisar
        antes de guardar. Teléfonos, correos, tarjetas y claves se descartan.
      </Cabecera>

      {error && <p role="alert" className="aviso aviso-error">{error}</p>}
      {avisoRelectura && <p role="status" className="aviso">{avisoRelectura}</p>}

      <label className="flex cursor-pointer flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-bosque-200 bg-bosque-50 px-4 py-9 text-center hover:border-bosque-500">
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-bosque-700 text-white"><Icono nombre="subir" /></span>
        <span className="text-sm font-bold text-bosque-900">{leyendo ? "Leyendo PDF…" : "Pulsa aquí para elegir los PDF de las ODS"}</span>
        <span className="text-xs text-stone-500">Puedes elegir varios a la vez</span>
        <input type="file" accept="application/pdf" multiple className="hidden" onChange={alElegir} disabled={!ref || leyendo} />
      </label>

      {cargadas.map((c) => (
        <section key={c.id} className="tarjeta space-y-4 border-l-4 !border-l-cobre-500 p-4">
          <header className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold">{c.ods.nombreReserva ?? c.archivo.name}</h2>
              <p className="text-xs text-stone-500">
                {c.ods.cliente} · contrato {c.ods.numeroContrato ?? "—"} · {c.ods.estadoReserva ?? "?"} · {c.servicios.length} servicios
              </p>
              {c.existenteId && (
                <p className="mt-1 text-xs font-medium text-amber-700">Esta reserva ya estaba guardada: se reemplazará por esta versión.</p>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setCargadas((cs) => cs.map((x) => (x.id === c.id ? { ...x, verTexto: !x.verTexto } : x)))}
                className="btn btn-sm"
              >
                {c.verTexto ? "Ocultar texto leído" : "Ver texto leído"}
              </button>
              <button
                onClick={() => setCargadas((cs) => cs.filter((x) => x.id !== c.id))}
                className="btn btn-sm"
              >
                Quitar
              </button>
              <button
                onClick={() => guardar(c)}
                disabled={c.estado === "guardando" || c.estado === "guardada" || c.servicios.length === 0}
                className="btn btn-sm btn-primario"
              >
                {c.estado === "guardando" ? "Guardando…" : c.estado === "guardada" ? "Guardada ✓" : "Guardar"}
              </button>
            </div>
          </header>

          {c.mensaje && (
            <p className={`text-sm ${c.estado === "error" ? "text-red-700" : "text-emerald-700"}`}>{c.mensaje}</p>
          )}
          {c.estado === "guardada" && (
            <p className="flex flex-wrap gap-2">
              {[...new Set(c.servicios.filter((s) => s.area === "coffees").map((s) => lunesDe(s.fecha)))].map((l) => (
                <Link key={l} to={`/coffee?semana=${l}`} className="btn btn-primario">Ver sus coffees · semana del {fechaCorta(l)}</Link>
              ))}
            </p>
          )}
          {c.ods.avisos.map((a, i) => (
            <p key={i} className="aviso aviso-alerta">{a}</p>
          ))}

          {c.verTexto && (
            <pre className="max-h-72 overflow-auto rounded-lg bg-stone-100 p-3 text-xs">{c.lineas.join("\n")}</pre>
          )}

          <ul className="space-y-3">
            {c.servicios.map((s) => (
              <li key={s.clave} className="rounded-xl border border-stone-200 p-3">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                  <div className="min-w-[10rem] flex-1">
                    <p className="text-sm font-bold first-letter:uppercase">{fechaLarga(s.fecha)}</p>
                    <p className="text-xs text-stone-500">
                      {s.horaInicio}–{s.horaFin} · {s.funcion} · {s.sala}
                    </p>
                    {s.menuTexto && <p className="text-xs text-stone-700">Menú: {s.menuTexto}</p>}
                  </div>
                  <label className="etiqueta">
                    Área
                    <select
                      value={s.area ?? ""}
                      onChange={(e) => cambiar(c.id, s.clave, { area: (e.target.value || null) as Area | null })}
                      className="campo !w-auto !text-sm"
                    >
                      {AREAS.map((a) => <option key={a.valor} value={a.valor}>{a.texto}</option>)}
                    </select>
                  </label>
                  <label className="etiqueta">
                    PAX
                    <input
                      type="number" min={0} value={s.pax ?? ""}
                      onChange={(e) => cambiar(c.id, s.clave, { pax: e.target.value === "" ? null : Number(e.target.value) })}
                      className="campo !w-20 !text-sm"
                    />
                  </label>
                  <label className="etiqueta">
                    Ficha de menú
                    <select
                      value={s.menuId ?? ""}
                      onChange={(e) => cambiar(c.id, s.clave, { menuId: e.target.value || null })}
                      className="campo max-w-[16rem] !text-sm"
                    >
                      <option value="">
                        {s.area === "coffees" && s.menuTexto && esCoffeePropio(s.menuTexto)
                          ? "Coffee modificado · ficha automática"
                          : "— sin ficha —"}
                      </option>
                      {ref?.menus.map((m) => <option key={m.id} value={m.id}>{m.nombre}</option>)}
                    </select>
                  </label>
                </div>
                {s.alertas.length > 0 && (
                  <ul className="mt-2 space-y-1">
                    {s.alertas.map((a, i) => (
                      <li key={i} className={`rounded-md border px-2 py-1 text-xs ${COLOR_ALERTA[a.severidad]}`}>{a.mensaje}</li>
                    ))}
                  </ul>
                )}
                {s.platos.length > 0 && (
                  <details className="mt-2 text-xs text-stone-600">
                    <summary className="cursor-pointer">Platos de la ODS ({s.platos.length})</summary>
                    <ul className="mt-1 list-disc pl-5">{s.platos.map((p, i) => <li key={i}>{p}</li>)}</ul>
                  </details>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}

      <section>
        <h2 className="mb-3 text-xl font-bold text-bosque-900">ODS guardadas</h2>
        {guardadas.length === 0 ? (
          <p className="vacio">Todavía no hay ninguna.</p>
        ) : (
          <ul className="tarjeta divide-y divide-stone-200">
            {guardadas.map((g) => (
              <li key={g.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
                <div>
                  <p className="font-bold">{g.nombre_reserva}</p>
                  <p className="text-xs text-stone-500">
                    {g.cliente} · contrato {g.numero_contrato ?? "—"} · {g.fecha_llegada ?? "?"} → {g.fecha_salida ?? "?"} · {g.estado_reserva ?? "?"} · {g.servicios?.[0]?.count ?? 0} servicios
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button onClick={() => releer(g)} disabled={releyendo === g.id} className="btn btn-sm" title="Vuelve a leer el PDF guardado con el lector actual">
                    {releyendo === g.id ? "Leyendo…" : "Releer"}
                  </button>
                  <button onClick={() => eliminar(g)} className="btn btn-sm btn-peligro">
                    Eliminar
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
