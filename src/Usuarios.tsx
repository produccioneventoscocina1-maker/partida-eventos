import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useAuth } from "./auth";
import { supabase, type Perfil, type Rol } from "./supabase";
import { Cabecera } from "./ui";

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
    <li className="tarjeta p-4">
      <form onSubmit={guardar} className="grid gap-4 md:grid-cols-12 md:items-end">
        <div className="md:col-span-4">
          <p className="mb-1 flex items-center gap-2 text-xs text-stone-400">
            {u.email}
            {!u.activo && (
              <span className="chip chip-aviso">
                Pendiente
              </span>
            )}
          </p>
          <label className="etiqueta">
            Nombre
            <input
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              className="campo"
            />
          </label>
        </div>

        <label className="etiqueta md:col-span-2">
          Rol
          <select
            value={rol}
            onChange={(e) => setRol(e.target.value as Rol)}
            className="campo"
          >
            <option value="cocinero">Cocinero</option>
            <option value="admin">Administrador</option>
          </select>
        </label>

        <div className="space-y-1 text-sm md:col-span-4">
          <label className="flex min-h-10 items-center gap-2">
            <input
              type="checkbox"
              checked={puede}
              onChange={(e) => setPuede(e.target.checked)}
              className="h-5 w-5 shrink-0"
            />
            Puede introducir cantidades a producir
          </label>
          <label className="flex min-h-10 items-center gap-2">
            <input
              type="checkbox"
              checked={activo}
              onChange={(e) => setActivo(e.target.checked)}
              className="h-5 w-5 shrink-0"
            />
            Cuenta activa
          </label>
        </div>

        <div className="md:col-span-2 md:text-right">
          <button
            disabled={guardando}
            className="btn btn-primario w-full md:w-auto"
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
      <Cabecera sobre="Gestión" titulo="Usuarios">
        Gestiona quién puede entrar y qué puede hacer. Para crear un usuario nuevo, añádelo en
        Supabase (Authentication → Users → Add user). Aparecerá aquí como{" "}
        <strong>Pendiente</strong>: actívalo y guarda para darle acceso.
      </Cabecera>

      {aviso && (
        <p
          role="status"
          className={
            aviso.tipo === "ok" ? "aviso aviso-ok" : "aviso aviso-error"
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
