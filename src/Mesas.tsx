// MESAS: producción y logística de las mesas de un día (cóctel, entrante, principal y postre por mesa).
// Lee las órdenes de servicio que ya están en la aplicación y calcula cantidades con margen de seguridad.
import { useCallback, useEffect, useRef, useState } from "react";
import { NavLink, Navigate, useParams } from "react-router-dom";
import { useAuth } from "./auth";
import { hoyIso } from "./coffeeReglas";
import { Cabecera } from "./ui";
import { cargarDatosIniciales, cargarJornada, escuchar, fechasConMesas, guardarJornada, type Jornada } from "./mesasDatos";
import { fechaEs, TextoGuardado, type PropsPanel } from "./mesas/comun";
import Resumen from "./mesas/Resumen";
import Ordenes from "./mesas/Ordenes";
import Categoria from "./mesas/Categoria";
import HojaCoctel from "./mesas/HojaCoctel";
import Recetas from "./mesas/Escandallos";
import Logistica from "./mesas/Logistica";
import Carros from "./mesas/Carros";
import Office from "./mesas/Office";
import Pendientes from "./mesas/Pendientes";

const SECCIONES: { id: string; texto: string; corto: string; ver: (p: PropsPanel) => React.ReactNode }[] = [
  { id: "resumen", texto: "Resumen general", corto: "Resumen", ver: (p) => <Resumen {...p} /> },
  { id: "ordenes", texto: "Órdenes de producción", corto: "Órdenes", ver: (p) => <Ordenes {...p} /> },
  { id: "cocteles", texto: "Cóctel de bienvenida (hoja de producción)", corto: "Cóctel", ver: (p) => <HojaCoctel {...p} /> },
  { id: "entrantes", texto: "Entrantes", corto: "Entrantes", ver: (p) => <Categoria {...p} categoria="entrante" /> },
  { id: "principales", texto: "Platos principales", corto: "Principales", ver: (p) => <Categoria {...p} categoria="principal" /> },
  { id: "postres", texto: "Postres", corto: "Postres", ver: (p) => <Categoria {...p} categoria="postre" /> },
  { id: "recetas", texto: "Recetas", corto: "Recetas", ver: (p) => <Recetas {...p} /> },
  { id: "logistica", texto: "Logística de mesas", corto: "Logística", ver: (p) => <Logistica {...p} /> },
  { id: "carros", texto: "Carros de producción", corto: "Carros", ver: (p) => <Carros {...p} /> },
  { id: "office", texto: "Office y vajilla", corto: "Office", ver: (p) => <Office {...p} /> },
  { id: "pendientes", texto: "Pendientes y comprobaciones", corto: "Pendientes", ver: (p) => <Pendientes {...p} /> },
];

const CLAVE_DIA = "mesas-dia";

export default function Mesas() {
  const { seccion } = useParams();
  const { perfil, session } = useAuth();
  const esAdmin = perfil?.rol === "admin";
  const [fecha, setFecha] = useState(() => localStorage.getItem(CLAVE_DIA) || "");
  const [dias, setDias] = useState<string[] | null>(null);
  const [j, setJ] = useState<Jornada | null>(null);
  const [error, setError] = useState("");
  const [aviso, setAviso] = useState("");
  const cola = useRef<Promise<unknown>>(Promise.resolve());

  // Los días que ya tienen mesas; por defecto, el próximo (o el último).
  const leerDias = useCallback(async () => {
    try {
      const d = await fechasConMesas();
      setDias(d);
      setFecha((actual) => {
        if (actual) return actual;
        const hoy = hoyIso();
        return [...d].reverse().find((x) => x >= hoy) ?? d[0] ?? hoy;
      });
    } catch (e) {
      setError(mensaje(e));
      setDias([]);
    }
  }, []);
  useEffect(() => void leerDias(), [leerDias]);

  const cargar = useCallback(async () => {
    if (!fecha) return;
    // De una en una: dos cargas a la vez podrían pisarse.
    const turno = cola.current.then(async () => {
      try {
        setJ(await cargarJornada(fecha));
        setError("");
      } catch (e) {
        setError(mensaje(e));
      }
    });
    cola.current = turno;
    await turno;
  }, [fecha]);

  useEffect(() => {
    if (!fecha) return;
    localStorage.setItem(CLAVE_DIA, fecha);
    setJ(null);
    void cargar();
    return escuchar(() => void cargar());
  }, [fecha, cargar]);

  if (!seccion) return <Navigate to="/mesas/resumen" replace />;
  const actual = SECCIONES.find((s) => s.id === seccion);
  if (!actual) return <Navigate to="/mesas/resumen" replace />;

  const panel: PropsPanel | null = j && {
    j, esAdmin, usuario: session?.user.id ?? null,
    recargar: async () => { await cargar(); void leerDias(); },
    fallo: (e) => setError(mensaje(e)),
  };
  const vacio = j && !j.mesas.length;

  return (
    <div className="space-y-5">
      <Cabecera
        sobre="Mesas" titulo={j?.nombre || (fecha ? `Mesas del ${fechaEs(fecha)}` : "Mesas")}
        acciones={
          <div className="flex flex-wrap items-end gap-2 print:hidden">
            <label className="block">
              <span className="etiqueta">Día</span>
              <select className="campo mt-1 min-w-44" value={fecha} onChange={(e) => setFecha(e.target.value)} aria-label="Día de mesas">
                {fecha && !dias?.includes(fecha) && <option value={fecha}>{fechaEs(fecha)}</option>}
                {dias?.map((d) => <option key={d} value={d}>{fechaEs(d)}</option>)}
              </select>
            </label>
            {esAdmin && (
              <label className="block">
                <span className="etiqueta">Otro día</span>
                <input type="date" className="campo mt-1" value="" onChange={(e) => e.target.value && setFecha(e.target.value)} aria-label="Abrir otro día" />
              </label>
            )}
          </div>
        }
      >
        Producción y logística de las mesas. Las cantidades llevan el margen de seguridad (platos: hasta 10 comensales +50 %, de 11 a 50 +20 %, de 51 a 100 +15 %, de 101 a 199 +10 %, desde 200 +5 %) aplicado una sola vez, mesa a mesa.
      </Cabecera>

      <nav className="-mx-3 flex gap-1.5 overflow-x-auto px-3 pb-1 sm:mx-0 sm:flex-wrap sm:px-0 print:hidden" aria-label="Secciones de mesas">
        {SECCIONES.map((s, i) => (
          <NavLink
            key={s.id} to={`/mesas/${s.id}`} title={s.texto}
            className={({ isActive }) =>
              `flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border px-3 text-sm ${isActive ? "border-bosque-700 bg-bosque-700 font-bold text-white" : "border-stone-300 bg-white text-stone-700 hover:bg-bosque-50"}`
            }
          >
            <span className="text-xs opacity-70">{i + 1}</span>{s.corto}
          </NavLink>
        ))}
      </nav>

      {error && <p role="alert" className="aviso aviso-error">{error}</p>}
      {aviso && <p role="status" className="aviso aviso-ok">{aviso}</p>}

      {!panel || !dias ? (
        <p className="vacio">Cargando mesas…</p>
      ) : (
        <>
          {esAdmin && seccion === "resumen" && (
            <div className="tarjeta p-4 print:hidden">
              <label className="block">
                <span className="etiqueta">Nombre del evento o jornada</span>
                <TextoGuardado
                  valor={panel.j.nombre} placeholder="Ej.: Nochebuena 24-12-2026"
                  alGuardar={async (v) => { try { await guardarJornada(fecha, v.trim()); await panel.recargar(); } catch (e) { setError(mensaje(e)); } }}
                />
              </label>
            </div>
          )}
          {vacio && esAdmin && (
            <div className="tarjeta p-4 text-sm print:hidden">
              <p>
                Este día todavía no tiene mesas. Mesas se alimenta de las órdenes de servicio: súbelas en <NavLink to="/admin/ordenes" className="font-bold text-bosque-700 underline">Gestión → Órdenes de servicio</NavLink> y
                luego tráelas desde <NavLink to="/mesas/ordenes" className="font-bold text-bosque-700 underline">Órdenes</NavLink>.
                {panel.j.sinOrden > 0 && ` Hay ${panel.j.sinOrden} ${panel.j.sinOrden === 1 ? "mesa guardada" : "mesas guardadas"} de este día que se ${panel.j.sinOrden === 1 ? "verá" : "verán"} en cuanto subas su orden de servicio.`}
              </p>
              {!panel.j.elaboraciones.length && (
                <button
                  className="btn btn-cobre mt-3"
                  onClick={async () => {
                    try { setAviso(await cargarDatosIniciales()); await cargar(); } catch (e) { setError(mensaje(e)); }
                  }}
                >
                  Cargar el catálogo de elaboraciones y las 4 recetas facilitadas
                </button>
              )}
            </div>
          )}
          {actual.ver(panel)}
        </>
      )}
    </div>
  );
}

function mensaje(e: unknown): string {
  const m = e instanceof Error ? e.message : String(e);
  return /relation .* does not exist|schema cache/i.test(m)
    ? "Faltan las tablas de MESAS en la base de datos. Hay que ejecutar el archivo 1_estructura.sql en Supabase."
    : /row-level security|permission denied/i.test(m) ? "Tu usuario no tiene permiso para guardar este cambio." : m;
}
