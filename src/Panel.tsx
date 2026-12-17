// Panel de cocina: la semana de un vistazo. Solo lee datos.
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "./auth";
import { supabase } from "./supabase";
import { fechaCorta, fechaLarga, hora, hoyIso, lunesDe, sumarDias, turnosDe, type Servicio } from "./coffeeReglas";
import { Icono, type NombreIcono } from "./ui";

const MODULOS = [
  { nombre: "Hojas de producción (Eventos)", fase: "Fase 1", estado: "En curso" },
  { nombre: "Biblioteca de recetas", fase: "Fase 2", estado: "En curso" },
  { nombre: "Calendario semanal", fase: "Fase 3", estado: "Pendiente" },
  { nombre: "Pedidos a proveedores", fase: "Fase 4", estado: "Pendiente" },
  { nombre: "Manuales de cortes y cocción", fase: "Fase 5", estado: "Pendiente" },
  { nombre: "Etiquetas", fase: "Fase 6", estado: "Pendiente" },
  { nombre: "Buscador general", fase: "Fase 7", estado: "En curso" },
];

const TABLAS = [
  { tabla: "ods", etiqueta: "Órdenes de servicio" },
  { tabla: "servicios", etiqueta: "Servicios" },
  { tabla: "menus", etiqueta: "Fichas de menú" },
  { tabla: "hojas_produccion", etiqueta: "Hojas de producción" },
];

type ServicioPanel = Servicio & { area: string | null; ods: { nombre_reserva: string } | null };
type HojaPanel = { id: string; area: string; estado: string; version: number };
type Alerta = { id: string; severidad: string; mensaje: string };
interface Datos {
  lunes: string;
  servicios: ServicioPanel[];
  hojas: HojaPanel[];
  hecho: number;
  total: number;
  alertas: Alerta[];
}

const ESTADOS: Record<string, string> = {
  borrador: "Borrador", en_revision: "En revisión", aprobada: "Aprobada", publicada: "Publicada", archivada: "Archivada",
};
const AREAS: Record<string, string> = { coffees: "Coffee", eventos: "Eventos", mesas: "Mesas" };
const CAMPOS = "*, ods(nombre_reserva)";

async function cargarPanel(esAdmin: boolean): Promise<Datos> {
  const hoy = hoyIso();
  let lunes = lunesDe(hoy);
  const semana = (desde: string) =>
    supabase.from("servicios").select(CAMPOS).gte("fecha", desde).lte("fecha", sumarDias(desde, 6)).order("fecha").order("hora_inicio");
  let s = await semana(lunes);
  if (s.error) throw s.error;
  // Sin servicios esta semana: se muestra la próxima que tenga (o la última).
  if (!s.data?.length) {
    const despues = await supabase.from("servicios").select("fecha").gte("fecha", hoy).order("fecha").limit(1);
    const antes = despues.data?.length ? despues : await supabase.from("servicios").select("fecha").lte("fecha", hoy).order("fecha", { ascending: false }).limit(1);
    const fecha = (antes.data?.[0] as { fecha: string } | undefined)?.fecha;
    if (fecha) {
      lunes = lunesDe(fecha);
      s = await semana(lunes);
      if (s.error) throw s.error;
    }
  }
  const h = await supabase.from("hojas_produccion").select("id,area,estado,version").eq("semana_inicio", lunes).order("version", { ascending: false });
  const todas = (h.data ?? []) as HojaPanel[];
  const hojas = todas.filter((x, i) => todas.findIndex((y) => y.area === x.area) === i);
  let servicios = (s.data ?? []) as unknown as ServicioPanel[];
  // La cocina solo ve los eventos que ya están en una hoja publicada (igual que en Coffee).
  if (!esAdmin) {
    const ids = todas.filter((x) => x.estado === "publicada").map((x) => x.id);
    const l = ids.length ? await supabase.from("hoja_lineas").select("servicio_id").in("hoja_id", ids) : { data: [] };
    const publicados = new Set(((l.data ?? []) as { servicio_id: string | null }[]).map((x) => x.servicio_id));
    servicios = servicios.filter((x) => publicados.has(x.id));
  }

  // Progreso de la hoja de coffee: un check por producto y por hora de servicio.
  let hecho = 0;
  let total = 0;
  const coffee = hojas.find((x) => x.area === "coffees");
  if (coffee) {
    const l = await supabase.from("hoja_lineas").select("id,servicio_id").eq("hoja_id", coffee.id);
    const lineas = (l.data ?? []) as { id: string; servicio_id: string | null }[];
    if (lineas.length) {
      const m = await supabase.from("produccion_productos").select("hoja_linea_id,turno,hecho").in("hoja_linea_id", lineas.map((x) => x.id));
      const marcas = new Set(((m.data ?? []) as { hoja_linea_id: string; turno: string; hecho: boolean }[]).filter((x) => x.hecho).map((x) => `${x.hoja_linea_id}:${x.turno}`));
      for (const linea of lineas) {
        const servicio = servicios.find((x) => x.id === linea.servicio_id);
        if (!servicio) continue;
        for (const t of turnosDe(servicio)) {
          total++;
          if (marcas.has(`${linea.id}:${t}`)) hecho++;
        }
      }
    }
  }

  let alertas: Alerta[] = [];
  if (esAdmin) {
    const a = await supabase.from("alertas").select("id,severidad,mensaje").eq("resuelta", false).order("created_at", { ascending: false }).limit(50);
    alertas = (a.data ?? []) as Alerta[];
  }
  return { lunes, servicios, hojas, hecho, total, alertas };
}

function Indicador({ icono, valor, etiqueta, detalle }: { icono: NombreIcono; valor: string | number; etiqueta: string; detalle: string }) {
  return (
    <div className="tarjeta p-4">
      <div className="flex items-start justify-between gap-2">
        <p className="sobretitulo">{etiqueta}</p>
        <span className="rounded-lg bg-bosque-50 p-1.5 text-bosque-600"><Icono nombre={icono} className="h-4 w-4" /></span>
      </div>
      <p className="mt-2 font-serif text-4xl font-bold tabular-nums leading-none text-bosque-900">{valor}</p>
      <p className="mt-2 text-xs text-stone-500">{detalle}</p>
    </div>
  );
}

export default function Panel() {
  const { perfil } = useAuth();
  const esAdmin = perfil?.rol === "admin";
  const [datos, setDatos] = useState<Datos | null>(null);
  const [error, setError] = useState("");
  const [conteos, setConteos] = useState<Record<string, number | null>>({});

  useEffect(() => {
    let vivo = true;
    cargarPanel(esAdmin)
      .then((d) => vivo && setDatos(d))
      .catch((e) => vivo && setError((e as { message?: string }).message ?? "Error al cargar"));
    return () => {
      vivo = false;
    };
  }, [esAdmin]);

  useEffect(() => {
    if (!esAdmin) return;
    let vivo = true;
    Promise.all(
      TABLAS.map(async (t) => {
        const { count, error } = await supabase
          .from(t.tabla)
          .select("*", { count: "exact", head: true });
        return [t.tabla, error ? null : (count ?? 0)] as const;
      }),
    ).then((pares) => vivo && setConteos(Object.fromEntries(pares)));
    return () => {
      vivo = false;
    };
  }, [esAdmin]);

  const hoy = hoyIso();
  const h = new Date().getHours();
  const saludo = h < 13 ? "Buenos días" : h < 21 ? "Buenas tardes" : "Buenas noches";
  const lunes = datos?.lunes ?? lunesDe(hoy);
  const esEstaSemana = lunes === lunesDe(hoy);
  const servicios = datos?.servicios ?? [];
  const pax = servicios.reduce((t, s) => t + (s.pax ?? 0), 0);
  const porcentaje = datos?.total ? Math.round((100 * datos.hecho) / datos.total) : 0;
  const proximos = (esEstaSemana ? servicios.filter((s) => s.fecha >= hoy) : servicios).slice(0, 7);
  const coffee = `/coffee?semana=${lunes}`;

  return (
    <div className="space-y-6">
      <section className="relative overflow-hidden rounded-2xl bg-bosque-800 p-5 text-crema sm:p-7">
        <div aria-hidden className="pointer-events-none absolute -right-16 -top-24 h-64 w-64 rounded-full border-[28px] border-white/5" />
        <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-cobre-300">{fechaLarga(hoy)}</p>
        <h1 className="mt-2 text-2xl font-bold text-white sm:text-4xl">
          {saludo}, {perfil?.nombre ?? perfil?.email}
        </h1>
        <p className="mt-2 text-sm text-bosque-200">
          {esAdmin ? "Tu cocina de eventos, de un vistazo." : "Consulta las hojas publicadas y las fichas técnicas."}
        </p>
        <div className="mt-5 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
          <Link to={coffee} className="btn btn-cobre"><Icono nombre="coffee" />Hoja de Coffee</Link>
          <Link to="/fichas" className="btn !border-white/25 !bg-white/10 !text-white hover:!bg-white/20"><Icono nombre="fichas" />Fichas técnicas</Link>
          <Link to={`/hojas?semana=${lunes}`} className="btn !border-white/25 !bg-white/10 !text-white hover:!bg-white/20"><Icono nombre="hojas" />Hojas de eventos</Link>
          {esAdmin && <Link to="/admin/ordenes" className="btn !border-white/25 !bg-white/10 !text-white hover:!bg-white/20"><Icono nombre="subir" />Subir orden</Link>}
        </div>
      </section>

      {error && <p role="alert" className="aviso aviso-error">No se ha podido cargar el panel: {error}</p>}
      {!datos && !error && <p className="text-sm text-stone-500">Cargando…</p>}

      {datos && (
        <>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-xl font-bold text-bosque-900">
              Semana del {fechaCorta(lunes)} al {fechaCorta(sumarDias(lunes, 6))}
            </h2>
            {!esEstaSemana && servicios.length > 0 && (
              <span className="chip chip-aviso">Esta semana no hay servicios: se muestra {lunes > hoy ? "la próxima" : "la última"}</span>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Indicador icono="reloj" etiqueta="Servicios" valor={servicios.length} detalle={`${new Set(servicios.map((s) => s.fecha)).size} días con actividad`} />
            <Indicador icono="usuarios" etiqueta="Comensales" valor={pax} detalle="Suma de asistentes de la semana" />
            <Indicador icono="ok" etiqueta="Coffee hecho" valor={datos.total ? `${porcentaje}%` : "—"} detalle={datos.total ? `${datos.hecho} de ${datos.total} marcados` : "Sin hoja generada"} />
            {esAdmin ? (
              <Indicador icono="alerta" etiqueta="Avisos" valor={datos.alertas.length} detalle="Pendientes de revisar" />
            ) : (
              <Indicador icono="hojas" etiqueta="Hojas publicadas" valor={datos.hojas.filter((x) => x.estado === "publicada").length} detalle="Listas para cocina" />
            )}
          </div>

          <div className="grid grid-cols-7 gap-1 sm:gap-2" aria-label="Actividad por día">
            {Array.from({ length: 7 }, (_, i) => sumarDias(lunes, i)).map((d) => {
              const delDia = servicios.filter((s) => s.fecha === d);
              return (
                <div key={d} className={`rounded-xl border px-1 py-2 text-center ${d === hoy ? "border-cobre-500 bg-cobre-50" : delDia.length ? "border-bosque-200 bg-bosque-50" : "border-stone-200 bg-white"}`}>
                  <p className="text-[10px] font-bold uppercase text-stone-500">{fechaLarga(d).slice(0, 3)}</p>
                  <p className="font-serif text-lg font-bold text-bosque-900">{Number(d.slice(8))}</p>
                  <p className="text-[10px] text-stone-500">{delDia.length ? <><b className="text-bosque-700">{delDia.length}</b><span className="hidden sm:inline"> serv.</span></> : "·"}</p>
                </div>
              );
            })}
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <section className="tarjeta min-w-0 lg:col-span-2">
              <div className="tarjeta-titulo">
                <h2>{esEstaSemana ? "Próximos servicios" : "Servicios de la semana"}</h2>
                <Link to={coffee} className="btn btn-sm">Ver hoja</Link>
              </div>
              {proximos.length === 0 ? (
                <p className="p-5 text-sm text-stone-500">{esAdmin || servicios.length ? "No quedan servicios esta semana." : "Todavía no hay hojas publicadas para esta semana."}</p>
              ) : (
                <ul className="divide-y divide-stone-200">
                  {proximos.map((s) => (
                    <li key={s.id}>
                      <Link
                        to={s.area === "eventos" ? `/hojas?semana=${lunes}` : coffee}
                        className="flex items-center gap-3 px-4 py-3 hover:bg-bosque-50"
                      >
                        <span className="w-16 shrink-0 text-center">
                          <span className="block text-[10px] font-bold uppercase text-cobre-600">{fechaLarga(s.fecha).slice(0, 3)} {Number(s.fecha.slice(8))}</span>
                          <span className="block font-serif text-lg font-bold tabular-nums">{hora(s.hora_inicio) || "—"}</span>
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-bold">{s.ods?.nombre_reserva ?? s.funcion}</span>
                          <span className="block truncate text-xs text-stone-500">{s.sala ?? "Sin salón"} · {s.pax ?? "?"} pax</span>
                        </span>
                        <span className={`chip ${s.area === "eventos" ? "chip-cobre" : s.area === "coffees" ? "chip-ok" : ""}`}>{AREAS[s.area ?? ""] ?? "Sin área"}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <div className="min-w-0 space-y-4">
              <section className="tarjeta">
                <div className="tarjeta-titulo"><h2>Estado de las hojas</h2></div>
                <ul className="divide-y divide-stone-200">
                  {(["coffees", "eventos"] as const).map((area) => {
                    const hoja = datos.hojas.find((x) => x.area === area);
                    return (
                      <li key={area} className="flex items-center justify-between gap-2 px-4 py-3 text-sm">
                        <span className="font-bold">{AREAS[area]}</span>
                        <span className={`chip ${hoja?.estado === "publicada" ? "chip-ok" : hoja ? "chip-aviso" : ""}`}>
                          {hoja ? `${ESTADOS[hoja.estado] ?? hoja.estado} · v${hoja.version}` : "Sin generar"}
                        </span>
                      </li>
                    );
                  })}
                </ul>
                {datos.total > 0 && (
                  <div className="border-t border-stone-200 px-4 py-3">
                    <p className="mb-1.5 text-xs text-stone-500">Producción de coffee</p>
                    <div className="barra"><div style={{ width: `${porcentaje}%` }} /></div>
                  </div>
                )}
              </section>

              {esAdmin && datos.alertas.length > 0 && (
                <section className="tarjeta">
                  <div className="tarjeta-titulo">
                    <h2>Avisos por revisar</h2>
                    <span className="chip chip-aviso">{datos.alertas.length}</span>
                  </div>
                  <ul className="divide-y divide-stone-200">
                    {datos.alertas.slice(0, 4).map((a) => (
                      <li key={a.id} className="flex gap-2 px-4 py-2.5 text-xs leading-relaxed text-stone-600">
                        <Icono nombre="alerta" className={`mt-0.5 h-4 w-4 ${a.severidad === "error" ? "text-red-700" : "text-amber-700"}`} />
                        {a.mensaje}
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </div>
          </div>
        </>
      )}

      {esAdmin && (
        <section className="tarjeta">
          <div className="tarjeta-titulo">
            <h2>Base de datos</h2>
            <span className="text-xs text-stone-500">Si ves números, la conexión funciona.</span>
          </div>
          <dl className="grid grid-cols-2 gap-px bg-stone-200 md:grid-cols-4">
            {TABLAS.map((t) => (
              <div key={t.tabla} className="bg-white px-4 py-3">
                <dt className="text-xs text-stone-500">{t.etiqueta}</dt>
                <dd className="font-serif text-2xl font-bold tabular-nums">{conteos[t.tabla] ?? "—"}</dd>
              </div>
            ))}
          </dl>
          <details className="border-t border-stone-200 px-4 py-3 text-sm">
            <summary className="font-bold text-stone-600">Plan de desarrollo</summary>
            <ul className="mt-2 divide-y divide-stone-200">
              {MODULOS.map((m) => (
                <li key={m.nombre} className="flex items-center justify-between gap-3 py-2">
                  <span>
                    {m.nombre} <span className="text-xs text-stone-400">· {m.fase}</span>
                  </span>
                  <span className={`chip ${m.estado === "En curso" ? "chip-ok" : ""}`}>{m.estado}</span>
                </li>
              ))}
            </ul>
          </details>
        </section>
      )}
    </div>
  );
}
