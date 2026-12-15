import { useEffect, useState } from "react";
import { useAuth } from "../auth";
import { supabase } from "../supabase";

const MODULOS = [
  { nombre: "Hojas de producción (Eventos)", fase: "Fase 1", estado: "En curso" },
  { nombre: "Biblioteca de recetas", fase: "Fase 2", estado: "Pendiente" },
  { nombre: "Calendario semanal", fase: "Fase 3", estado: "Pendiente" },
  { nombre: "Pedidos a proveedores", fase: "Fase 4", estado: "Pendiente" },
  { nombre: "Manuales de cortes y cocción", fase: "Fase 5", estado: "Pendiente" },
  { nombre: "Etiquetas", fase: "Fase 6", estado: "Pendiente" },
  { nombre: "Buscador general", fase: "Fase 7", estado: "Pendiente" },
];

const TABLAS = [
  { tabla: "ods", etiqueta: "Órdenes de servicio" },
  { tabla: "servicios", etiqueta: "Servicios" },
  { tabla: "menus", etiqueta: "Fichas de menú" },
  { tabla: "hojas_produccion", etiqueta: "Hojas de producción" },
];

export default function Panel() {
  const { perfil } = useAuth();
  const esAdmin = perfil?.rol === "admin";
  const [conteos, setConteos] = useState<Record<string, number | null>>({});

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

  return (
    <div className="space-y-10">
      <section>
        <h1 className="text-2xl font-semibold tracking-tight">
          Hola, {perfil?.nombre ?? perfil?.email}
        </h1>
        <p className="mt-1 text-stone-500">
          {esAdmin
            ? "Tienes control total de la aplicación."
            : "Aquí podrás consultar las hojas de producción publicadas, recetas y manuales."}
        </p>
      </section>

      {esAdmin && (
        <section>
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-stone-500">
            Estado de la base de datos
          </h2>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {TABLAS.map((t) => (
              <div key={t.tabla} className="rounded-2xl border border-stone-200 bg-white p-4">
                <p className="text-3xl font-semibold tabular-nums">{conteos[t.tabla] ?? "—"}</p>
                <p className="mt-1 text-sm text-stone-500">{t.etiqueta}</p>
              </div>
            ))}
          </div>
          <p className="mt-2 text-xs text-stone-400">
            Los contadores salen directamente de Supabase: si ves números, la conexión funciona.
          </p>
        </section>
      )}

      <section>
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-stone-500">
          Plan de desarrollo
        </h2>
        <ul className="divide-y divide-stone-200 rounded-2xl border border-stone-200 bg-white">
          {MODULOS.map((m) => (
            <li key={m.nombre} className="flex items-center justify-between gap-3 px-4 py-3">
              <div>
                <p className="font-medium">{m.nombre}</p>
                <p className="text-xs text-stone-400">{m.fase}</p>
              </div>
              <span
                className={
                  m.estado === "Siguiente"
                    ? "rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-800"
                    : "rounded-full bg-stone-100 px-2.5 py-0.5 text-xs font-medium text-stone-500"
                }
              >
                {m.estado}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
