import { Link, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "./auth";

export default function Layout() {
  const { perfil, session, salir } = useAuth();
  // La hoja de Coffee aprovecha todo el ancho (monitor de cocina, portátil).
  const ancho = useLocation().pathname === "/coffee" ? "max-w-[1600px]" : "max-w-6xl";

  // Usuario sin perfil o desactivado por el administrador.
  if (!perfil || !perfil.activo) {
    return (
      <main className="flex min-h-screen items-center justify-center px-4">
        <div className="w-full max-w-md rounded-2xl border border-stone-200 bg-white p-6 text-center shadow-sm">
          <h1 className="text-lg font-semibold">Cuenta pendiente de activación</h1>
          <p className="mt-2 text-sm text-stone-500">
            {session?.user.email} todavía no tiene acceso. El administrador debe activar tu cuenta.
          </p>
          <button
            onClick={salir}
            className="mt-5 rounded-lg bg-stone-900 px-4 py-2 text-sm font-medium text-white hover:bg-stone-700"
          >
            Cerrar sesión
          </button>
        </div>
      </main>
    );
  }

  const esAdmin = perfil.rol === "admin";

  return (
    <div className="min-h-screen">
      <header className="border-b border-stone-200 bg-white print:hidden">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
          <div className="flex min-w-0 items-center gap-3 sm:gap-6">
            <Link to="/panel" className="flex items-center gap-2 font-semibold tracking-tight">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-stone-900 text-xs text-white">
                PE
              </span>
              <span className="hidden sm:inline">Partida Eventos</span>
            </Link>
            <nav className="flex min-w-0 items-center gap-4 overflow-x-auto whitespace-nowrap py-1 text-sm">
              <Link to="/panel" className="text-stone-600 hover:text-stone-900">
                Panel
              </Link>
              <Link to="/hojas" className="text-stone-600 hover:text-stone-900">
                Hojas de producción
              </Link>
              <Link to="/coffee" className="text-stone-600 hover:text-stone-900">
                Coffee
              </Link>
              {esAdmin && (
                <Link to="/admin/ordenes" className="text-stone-600 hover:text-stone-900">
                  Órdenes de servicio
                </Link>
              )}
              {esAdmin && (
                <Link to="/admin/usuarios" className="text-stone-600 hover:text-stone-900">
                  Usuarios
                </Link>
              )}
            </nav>
          </div>

          <div className="flex items-center gap-3 text-sm">
            <div className="hidden text-right sm:block">
              <p className="font-medium leading-tight">{perfil.nombre ?? perfil.email}</p>
              <p className="text-xs text-stone-500">{esAdmin ? "Administrador" : "Cocinero"}</p>
            </div>
            <button
              onClick={salir}
              className="rounded-lg border border-stone-300 px-3 py-1.5 text-stone-700 hover:bg-stone-100"
            >
              Salir
            </button>
          </div>
        </div>
      </header>

      <main className={`mx-auto ${ancho} px-3 py-5 sm:px-4 sm:py-8 print:p-0`}>
        <Outlet />
      </main>
    </div>
  );
}
