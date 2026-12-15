import { useCallback, useEffect, useState, type ChangeEvent } from "react";
import { supabase } from "../supabase";
import { parsearOds, type OdsParseada } from "../lib/ods";
import { lineasDePdf } from "../lib/pdfTexto";
import {
  prepararServicios, type Area, type Equivalencia, type MenuFicha, type Regla, type ServicioPreparado,
} from "../lib/servicios";

type Referencias = { reglas: Regla[]; equivalencias: Equivalencia[]; menus: MenuFicha[] };

type Cargada = {
  id: string;
  archivo: File;
  lineas: string[];
  ods: OdsParseada;
  servicios: ServicioPreparado[];
  incluir: boolean;
  existente: boolean; // ya hay una ODS con el mismo contrato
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
  info: "bg-sky-50 text-sky-800 border-sky-200",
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
          let existente = false;
          if (ods.numeroContrato) {
            const { data } = await supabase.from("ods").select("id").eq("numero_contrato", ods.numeroContrato).maybeSingle();
            existente = !!data;
          }
          nuevas.push({
            id: crypto.randomUUID(), archivo, lineas, ods, servicios,
            incluir: servicios.length > 0, existente, estado: "pendiente", verTexto: false,
          });
        } catch (e) {
          setError(`No se ha podido leer "${archivo.name}": ${(e as Error).message}`);
        }
      }
      setCargadas((c) => [...c, ...nuevas]);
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
      if (c.existente && c.ods.numeroContrato) {
        const { error: e } = await supabase.from("ods").delete().eq("numero_contrato", c.ods.numeroContrato);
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

  async function eliminar(g: Guardada) {
    if (!confirm(`¿Eliminar la ODS "${g.nombre_reserva}" y todos sus servicios?`)) return;
    const { error: e } = await supabase.from("ods").delete().eq("id", g.id);
    if (e) setError("No se ha podido eliminar: " + e.message);
    else cargarGuardadas();
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Órdenes de servicio</h1>
        <p className="mt-1 text-sm text-stone-500">
          Sube una o varias ODS en PDF. La aplicación lee los servicios, los clasifica y te avisa de lo que debes revisar
          antes de guardar. Teléfonos, correos, tarjetas y claves se descartan.
        </p>
      </div>

      {error && <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}

      <label className="flex cursor-pointer flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-stone-300 bg-white px-4 py-8 text-center hover:border-stone-500">
        <span className="text-sm font-medium">{leyendo ? "Leyendo PDF…" : "Pulsa aquí para elegir los PDF de las ODS"}</span>
        <span className="text-xs text-stone-500">Puedes elegir varios a la vez</span>
        <input type="file" accept="application/pdf" multiple className="hidden" onChange={alElegir} disabled={!ref || leyendo} />
      </label>

      {cargadas.map((c) => (
        <section key={c.id} className="space-y-4 rounded-2xl border border-stone-200 bg-white p-4">
          <header className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-semibold">{c.ods.nombreReserva ?? c.archivo.name}</h2>
              <p className="text-xs text-stone-500">
                {c.ods.cliente} · contrato {c.ods.numeroContrato ?? "—"} · {c.ods.estadoReserva ?? "?"} · {c.servicios.length} servicios
              </p>
              {c.existente && (
                <p className="mt-1 text-xs font-medium text-amber-700">Esta reserva ya estaba guardada: se reemplazará por esta versión.</p>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setCargadas((cs) => cs.map((x) => (x.id === c.id ? { ...x, verTexto: !x.verTexto } : x)))}
                className="rounded-lg border border-stone-300 px-3 py-1.5 text-xs hover:bg-stone-100"
              >
                {c.verTexto ? "Ocultar texto leído" : "Ver texto leído"}
              </button>
              <button
                onClick={() => setCargadas((cs) => cs.filter((x) => x.id !== c.id))}
                className="rounded-lg border border-stone-300 px-3 py-1.5 text-xs hover:bg-stone-100"
              >
                Quitar
              </button>
              <button
                onClick={() => guardar(c)}
                disabled={c.estado === "guardando" || c.estado === "guardada" || c.servicios.length === 0}
                className="rounded-lg bg-stone-900 px-4 py-1.5 text-sm font-medium text-white hover:bg-stone-700 disabled:opacity-40"
              >
                {c.estado === "guardando" ? "Guardando…" : c.estado === "guardada" ? "Guardada ✓" : "Guardar"}
              </button>
            </div>
          </header>

          {c.mensaje && (
            <p className={`text-sm ${c.estado === "error" ? "text-red-700" : "text-emerald-700"}`}>{c.mensaje}</p>
          )}
          {c.ods.avisos.map((a, i) => (
            <p key={i} className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">{a}</p>
          ))}

          {c.verTexto && (
            <pre className="max-h-72 overflow-auto rounded-lg bg-stone-100 p-3 text-xs">{c.lineas.join("\n")}</pre>
          )}

          <ul className="space-y-3">
            {c.servicios.map((s) => (
              <li key={s.clave} className="rounded-xl border border-stone-200 p-3">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                  <div className="min-w-[10rem] flex-1">
                    <p className="text-sm font-medium capitalize">{fechaLarga(s.fecha)}</p>
                    <p className="text-xs text-stone-500">
                      {s.horaInicio}–{s.horaFin} · {s.funcion} · {s.sala}
                    </p>
                    {s.menuTexto && <p className="text-xs text-stone-700">Menú: {s.menuTexto}</p>}
                  </div>
                  <label className="text-xs text-stone-500">
                    Área
                    <select
                      value={s.area ?? ""}
                      onChange={(e) => cambiar(c.id, s.clave, { area: (e.target.value || null) as Area | null })}
                      className="mt-0.5 block rounded-lg border border-stone-300 px-2 py-1 text-sm text-stone-900"
                    >
                      {AREAS.map((a) => <option key={a.valor} value={a.valor}>{a.texto}</option>)}
                    </select>
                  </label>
                  <label className="text-xs text-stone-500">
                    PAX
                    <input
                      type="number" min={0} value={s.pax ?? ""}
                      onChange={(e) => cambiar(c.id, s.clave, { pax: e.target.value === "" ? null : Number(e.target.value) })}
                      className="mt-0.5 block w-20 rounded-lg border border-stone-300 px-2 py-1 text-sm text-stone-900"
                    />
                  </label>
                  <label className="text-xs text-stone-500">
                    Ficha de menú
                    <select
                      value={s.menuId ?? ""}
                      onChange={(e) => cambiar(c.id, s.clave, { menuId: e.target.value || null })}
                      className="mt-0.5 block max-w-[14rem] rounded-lg border border-stone-300 px-2 py-1 text-sm text-stone-900"
                    >
                      <option value="">— sin ficha —</option>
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
        <h2 className="mb-3 text-lg font-semibold">ODS guardadas</h2>
        {guardadas.length === 0 ? (
          <p className="text-sm text-stone-500">Todavía no hay ninguna.</p>
        ) : (
          <ul className="divide-y divide-stone-200 rounded-2xl border border-stone-200 bg-white">
            {guardadas.map((g) => (
              <li key={g.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
                <div>
                  <p className="font-medium">{g.nombre_reserva}</p>
                  <p className="text-xs text-stone-500">
                    {g.cliente} · contrato {g.numero_contrato ?? "—"} · {g.fecha_llegada ?? "?"} → {g.fecha_salida ?? "?"} · {g.estado_reserva ?? "?"} · {g.servicios?.[0]?.count ?? 0} servicios
                  </p>
                </div>
                <button onClick={() => eliminar(g)} className="rounded-lg border border-stone-300 px-3 py-1 text-xs text-red-700 hover:bg-red-50">
                  Eliminar
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
