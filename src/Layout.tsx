import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "./auth";
import Buscador from "./Buscador";
import { ultimaActualizacion, useSinConexion } from "./conexion";
import { actualizarLecturas } from "./releerOds";
import { Icono, Marca, type NombreIcono } from "./ui";

interface Destino { a: string; texto: string; corto: string; icono: NombreIcono }

const COCINA: Destino[] = [
  { a: "/panel", texto: "Panel", corto: "Panel", icono: "panel" },
  { a: "/coffee", texto: "Coffee", corto: "Coffee", icono: "coffee" },
  { a: "/hojas", texto: "Hojas de producción", corto: "Eventos", icono: "hojas" },
  { a: "/mesas", texto: "Mesas", corto: "Mesas", icono: "mesas" },
  { a: "/fichas", texto: "Fichas técnicas", corto: "Fichas", icono: "fichas" },
];
const GESTION: Destino[] = [
  { a: "/admin/ordenes", texto: "Órdenes de servicio", corto: "Órdenes", icono: "ordenes" },
  { a: "/admin/usuarios", texto: "Usuarios", corto: "Usuarios", icono: "usuarios" },
];

export default function Layout() {
  const { perfil, session, salir } = useAuth();
  const { pathname } = useLocation();
  const [buscando, setBuscando] = useState(false);
  const [masAbierto, setMasAbierto] = useState(false);
  const sinConexion = useSinConexion();
  // La hoja de Coffee aprovecha todo el ancho (monitor de cocina, portátil).
  const ancho = pathname === "/coffee" ? "max-w-[1600px]" : "max-w-6xl";

  useEffect(() => setMasAbierto(false), [pathname]);

  // Cuando el lector de órdenes mejora, el administrador relee solo los PDF ya guardados (sin volver a subirlos).
  const [relectura, setRelectura] = useState<{ texto: string; error: boolean; fin: boolean } | null>(null);
  const esAdminActivo = perfil?.rol === "admin" && !!perfil.activo;
  useEffect(() => {
    if (!esAdminActivo) return;
    let vivo = true;
    actualizarLecturas((hecho, total) => vivo && setRelectura({ texto: `Actualizando la lectura de las órdenes de servicio (${hecho} de ${total})…`, error: false, fin: false }))
      .then((r) => {
        if (!vivo) return;
        if (r.fallos.length) setRelectura({ texto: `No se han podido actualizar algunas órdenes: ${r.fallos.join(" · ")}`, error: true, fin: true });
        else if (r.hechas) {
          setRelectura({ texto: `Órdenes de servicio actualizadas con la última lectura: ${r.hechas}. Si tenías abierta una semana de Coffee, vuelve a entrar para verla al día.`, error: false, fin: true });
          window.setTimeout(() => vivo && setRelectura((x) => (x?.fin && !x.error ? null : x)), 12000);
        } else setRelectura(null);
      })
      .catch(() => vivo && setRelectura(null));
    return () => { vivo = false; };
  }, [esAdminActivo]);

  // Ctrl+K (o Cmd+K) abre el buscador desde cualquier pantalla.
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setBuscando(true);
      }
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, []);

  // Usuario sin perfil o desactivado por el administrador.
  if (!perfil || !perfil.activo) {
    return (
      <main className="flex min-h-screen items-center justify-center px-4">
        <div className="tarjeta w-full max-w-md p-7 text-center">
          <Marca className="mx-auto h-14 w-14" />
          <h1 className="mt-4 text-xl font-bold">Cuenta pendiente de activación</h1>
          <p className="mt-2 text-sm text-stone-500">
            {session?.user.email} todavía no tiene acceso. El administrador debe activar tu cuenta.
          </p>
          <button onClick={salir} className="btn btn-primario mt-5">
            Cerrar sesión
          </button>
        </div>
      </main>
    );
  }

  const esAdmin = perfil.rol === "admin";
  const nombre = perfil.nombre ?? perfil.email ?? "";

  const enlaceLateral = (d: Destino) => (
    <NavLink
      key={d.a} to={d.a}
      className={({ isActive }) =>
        `relative flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm transition-colors ${
          isActive ? "bg-white/10 font-bold text-white before:absolute before:inset-y-2.5 before:left-0 before:w-1 before:rounded-full before:bg-cobre-300" : "text-bosque-200 hover:bg-white/5 hover:text-white"
        }`
      }
    >
      <Icono nombre={d.icono} />
      {d.texto}
    </NavLink>
  );

  const pestana = (d: Destino) => (
    <NavLink
      key={d.a} to={d.a}
      className={({ isActive }) =>
        `flex min-h-16 flex-1 flex-col items-center justify-center gap-1 text-xs ${isActive ? "font-bold text-bosque-800 [&>span]:bg-bosque-100" : "text-stone-500"}`
      }
    >
      <span className="rounded-full px-3.5 py-1"><Icono nombre={d.icono} /></span>
      {d.corto}
    </NavLink>
  );

  return (
    <div className="min-h-screen xl:flex">
      {/* Escritorio: barra lateral */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col bg-bosque-900 p-4 text-crema xl:flex print:!hidden">
        <Link to="/panel" className="flex items-center gap-3 px-1">
          <Marca />
          <span>
            <span className="block font-serif text-lg font-bold leading-tight">Partida Eventos</span>
            <span className="block text-xs uppercase tracking-[0.16em] text-cobre-300">Cocina profesional</span>
          </span>
        </Link>

        <button
          onClick={() => setBuscando(true)}
          className="mt-6 flex min-h-11 items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-3 text-left text-sm text-bosque-200 hover:bg-white/10"
        >
          <Icono nombre="buscar" className="h-4 w-4" />
          <span className="flex-1">Buscar…</span>
          <kbd className="rounded border border-white/20 px-1.5 text-xs">Ctrl K</kbd>
        </button>

        <nav className="mt-5 flex-1 space-y-1 overflow-y-auto" aria-label="Principal">
          <p className="px-3 pb-1 text-xs font-bold uppercase tracking-[0.16em] text-bosque-400">Cocina</p>
          {COCINA.map(enlaceLateral)}
          {esAdmin && (
            <>
              <p className="px-3 pb-1 pt-5 text-xs font-bold uppercase tracking-[0.16em] text-bosque-400">Gestión</p>
              {GESTION.map(enlaceLateral)}
            </>
          )}
        </nav>

        <div className="flex items-center gap-3 border-t border-white/10 pt-4">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-cobre-600 font-serif text-lg text-white">
            {nombre.charAt(0).toUpperCase()}
          </span>
          <Link to="/cuenta" className="min-w-0 flex-1 rounded-lg hover:bg-white/5" title="Mi cuenta y cambiar mi clave">
            <span className="block truncate text-sm font-bold">{nombre}</span>
            <span className="block text-xs text-bosque-300">{esAdmin ? "Administrador" : "Cocinero"} · Mi cuenta</span>
          </Link>
          <button onClick={salir} className="rounded-lg p-2 text-bosque-200 hover:bg-white/10 hover:text-white" aria-label="Salir" title="Salir">
            <Icono nombre="salir" />
          </button>
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        {/* Tablet y móvil: cabecera */}
        <header className="flex items-center gap-3 bg-bosque-900 px-3 py-2.5 text-crema xl:hidden print:hidden">
          <Link to="/panel" className="flex min-w-0 flex-1 items-center gap-2.5">
            <Marca className="h-9 w-9" />
            <span className="truncate font-serif text-base font-bold">Partida Eventos</span>
          </Link>
          <button onClick={() => setBuscando(true)} className="flex min-h-11 items-center gap-2 rounded-xl border border-white/20 px-3 text-xs" aria-label="Buscar">
            <Icono nombre="buscar" />
            <span className="hidden sm:inline">Buscar receta o evento</span>
          </button>
          <Link to="/cuenta" className="flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-white/20" aria-label="Mi cuenta y cambiar mi clave" title="Mi cuenta">
            <Icono nombre="candado" />
          </Link>
          <button onClick={salir} className="flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-white/20" aria-label="Salir" title="Salir">
            <Icono nombre="salir" />
          </button>
        </header>

        {sinConexion && <AvisoSinConexion />}
        {relectura && (
          <p role="status" className={`mx-auto mt-3 max-w-6xl rounded-xl border px-4 py-2 text-sm print:hidden ${relectura.error ? "border-red-200 bg-red-50 text-red-800" : "border-bosque-200 bg-bosque-50 text-bosque-800"}`}>
            {relectura.texto}
            {relectura.fin && <button onClick={() => setRelectura(null)} className="ml-3 font-bold underline">Cerrar</button>}
          </p>
        )}

        <main className={`mx-auto ${ancho} px-3 py-5 pb-28 sm:px-6 sm:py-7 sm:pb-28 xl:px-8 xl:pb-10 print:p-0`}>
          <Outlet />
        </main>
      </div>

      {/* Tablet y móvil: pestañas grandes abajo, al alcance del pulgar */}
      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-stone-200 bg-white pb-[env(safe-area-inset-bottom)] xl:hidden print:hidden" aria-label="Principal">
        {masAbierto && (
          <div className="border-b border-stone-200 bg-white p-2">
            {GESTION.map((d) => (
              <NavLink key={d.a} to={d.a} className="flex min-h-12 items-center gap-3 rounded-xl px-3 text-sm font-bold text-stone-700 hover:bg-bosque-50">
                <Icono nombre={d.icono} />
                {d.texto}
              </NavLink>
            ))}
          </div>
        )}
        <div className="mx-auto flex max-w-3xl">
          {COCINA.map(pestana)}
          {esAdmin && (
            <button
              onClick={() => setMasAbierto((v) => !v)} aria-expanded={masAbierto}
              className={`flex min-h-16 flex-1 flex-col items-center justify-center gap-1 text-xs ${masAbierto || pathname.startsWith("/admin") ? "font-bold text-bosque-800" : "text-stone-500"}`}
            >
              <span className="rounded-full px-3.5 py-1"><Icono nombre="mas" /></span>
              Más
            </button>
          )}
        </div>
      </nav>

      {buscando && <Buscador esAdmin={esAdmin} alCerrar={() => setBuscando(false)} />}
    </div>
  );
}

function AvisoSinConexion() {
  const ultima = ultimaActualizacion();
  const cuando = ultima
    ? ultima.toLocaleString("es-ES", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })
    : null;
  return (
    <div role="status" className="sticky top-0 z-20 flex items-start gap-3 border-b border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-900 print:hidden">
      <Icono nombre="alerta" className="mt-0.5 h-5 w-5" />
      <p>
        <strong>Sin conexión.</strong> Estás viendo lo último que se guardó{cuando ? ` (${cuando})` : ""}. No se pueden guardar cambios hasta que vuelva el wifi.
      </p>
    </div>
  );
}