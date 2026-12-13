import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useAuth } from "../auth";
import { supabase, type Perfil, type Rol } from "../supabase";

type Aviso = { tipo: "ok" | "error"; texto: string } | null;

function FilaUsuario({
  u,
  esYo,
  alGuardar,
}: {
  u: Perfil;
  esYo: boolean;
  alGuardar: (aviso: Aviso) => void;
}) {
  const [nombre, setNombre] = useState(u.nombre ?? "");
  const [rol, setRol] = useState<Rol>(u.rol);
  const [puede, setPuede] = useState(u.puede_introducir_cantidades);
  const [activo, setActivo] = useState(u.activo);
  const [guardando, setGuardando] = useState(false);

  async function guardar(e: FormEvent) {
    e.preventDefault();

    // Evita que el administrador se quite el acceso a sí mismo por error.
    if (esYo && (rol !== "admin" || !activo)) {
      alGuardar({
        tipo: "error",
        texto: "No puedes quitarte a ti mismo el rol de administrador ni desactivar tu propia cuenta.",
      });
      return;
    }

    setGuardando(true);
    // La base de datos solo permite esta operación a administradores (RLS).
    const { data, error } = await supabase
      .from("profiles")
      .update({
        nombre: nombre.trim() || null,
        rol,
        puede_introducir_cantidades: puede,
        activo,
      })
      .eq("id", u.id)
      .select("id");
    setGuardando(false);

    if (error || !data || data.length === 0) {
      alGuardar({ tipo: "error", texto: "No se han podido guardar los cambios." });
    } else {
      alGuardar({ tipo: "ok", texto: `Cambios guardados (${u.email}).` });
    }
  }

  return (
    <li className="rounded-2xl border border-stone-200 bg-white p-4">
      <form onSubmit={guardar} className="grid gap-4 md:grid-cols-12 md:items-end">
        <div className="md:col-span-4">
          <p className="mb-1 flex items-center gap-2 text-xs text-stone-400">
            {u.email}
            {!u.activo && (
              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                Pendiente
              </span>
            )}
          </p>
          <label className="block text-sm font-medium">
            Nombre
            <input
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-base outline-none focus:border-stone-900 focus:ring-2 focus:ring-stone-900/10"
            />
          </label>
        </div>

        <label className="block text-sm font-medium md:col-span-2">
          Rol
          <select
            value={rol}
            onChange={(e) => setRol(e.target.value as Rol)}
            className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-base outline-none focus:border-stone-900"
          >
            <option value="cocinero">Cocinero</option>
            <option value="admin">Administrador</option>
          </select>
        </label>

        <div className="space-y-1 text-sm md:col-span-4">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={puede}
              onChange={(e) => setPuede(e.target.checked)}
              className="h-4 w-4"
            />
            Puede introducir cantidades a producir
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={activo}
              onChange={(e) => setActivo(e.target.checked)}
              className="h-4 w-4"
            />
            Cuenta activa
          </label>
        </div>

        <div className="md:col-span-2 md:text-right">
          <button
            disabled={guardando}
            className="w-full rounded-lg bg-stone-900 px-4 py-2 text-sm font-medium text-white hover:bg-stone-700 disabled:opacity-60 md:w-auto"
          >
            {guardando ? "Guardando…" : "Guardar"}
          </button>
        </div>
      </form>
    </li>
  );
}

export default function Usuarios() {
  const { session, recargarPerfil } = useAuth();
  const [usuarios, setUsuarios] = useState<Perfil[] | null>(null);
  const [aviso, setAviso] = useState<Aviso>(null);

  const cargar = useCallback(async () => {
    const { data, error } = await supabase
      .from("profiles")
      .select("id, nombre, email, rol, puede_introducir_cantidades, activo")
      .order("created_at", { ascending: true });
    if (error) {
      setAviso({ tipo: "error", texto: "No se ha podido cargar la lista de usuarios." });
      setUsuarios([]);
    } else {
      setUsuarios((data ?? []) as Perfil[]);
    }
  }, []);

  useEffect(() => {
    cargar();
  }, [cargar]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Usuarios</h1>
        <p className="mt-1 text-sm text-stone-500">
          Gestiona quién puede entrar y qué puede hacer. Para crear un usuario nuevo, añádelo en
          Supabase (Authentication → Users → Add user). Aparecerá aquí como{" "}
          <strong>Pendiente</strong>: actívalo y guarda para darle acceso.
        </p>
      </div>

      {aviso && (
        <p
          role="status"
          className={
            aviso.tipo === "ok"
              ? "rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-800"
              : "rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
          }
        >
          {aviso.texto}
        </p>
      )}

      {usuarios === null ? (
        <p className="text-sm text-stone-500">Cargando usuarios…</p>
      ) : (
        <ul className="space-y-3">
          {usuarios.map((u) => (
            <FilaUsuario
              key={`${u.id}-${u.rol}-${u.activo}-${u.puede_introducir_cantidades}`}
              u={u}
              esYo={u.id === session?.user.id}
              alGuardar={async (a) => {
                setAviso(a);
                if (a?.tipo === "ok") {
                  await cargar();
                  await recargarPerfil();
                }
              }}
            />
          ))}
        </ul>
      )}
    </div>
  );
}
