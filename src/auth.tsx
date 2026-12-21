import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase, type Perfil } from "./supabase";
import { borrarCopias, haySinConexion, sesionGuardada } from "./conexion";

type Estado = {
  cargando: boolean;
  session: Session | null;
  perfil: Perfil | null;
  recargarPerfil: () => Promise<void>;
  salir: () => Promise<void>;
};

const AuthContext = createContext<Estado | null>(null);

async function leerPerfil(userId: string): Promise<Perfil | null> {
  const { data } = await supabase
    .from("profiles")
    .select("id, nombre, email, rol, puede_introducir_cantidades, activo")
    .eq("id", userId)
    .maybeSingle();
  return (data as Perfil | null) ?? null;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [cargando, setCargando] = useState(true);
  const [session, setSession] = useState<Session | null>(null);
  const [perfil, setPerfil] = useState<Perfil | null>(null);

  useEffect(() => {
    let vivo = true;

    // Importante: dentro de este callback no se hacen consultas a Supabase
    // (puede bloquear el cliente); solo se guarda la sesión.
    const { data: sub } = supabase.auth.onAuthStateChange((evento, s) => {
      if (!vivo) return;
      if (evento === "SIGNED_OUT") void borrarCopias();
      // Sin wifi no se puede renovar el permiso: no se echa a nadie de la sesión por eso.
      if (!s && evento !== "SIGNED_OUT" && haySinConexion()) return;
      setSession(s);
    });

    supabase.auth.getSession().then(({ data }) => {
      if (!vivo) return;
      // Sin conexión y con el permiso caducado, se usa el guardado en el dispositivo (solo lectura).
      setSession(data.session ?? (haySinConexion() ? sesionGuardada<Session>() : null));
    });

    return () => {
      vivo = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  // El perfil se lee cada vez que cambia el usuario con sesión.
  const userId = session?.user.id ?? null;
  useEffect(() => {
    let vivo = true;
    if (!userId) {
      setPerfil(null);
      // Sin sesión: ya sabemos que no hay nadie dentro.
      supabase.auth.getSession().then(() => vivo && setCargando(false));
      return () => {
        vivo = false;
      };
    }
    setCargando(true);
    leerPerfil(userId).then((p) => {
      if (!vivo) return;
      setPerfil(p);
      setCargando(false);
    });
    return () => {
      vivo = false;
    };
  }, [userId]);

  const recargarPerfil = useCallback(async () => {
    if (userId) setPerfil(await leerPerfil(userId));
  }, [userId]);

  const salir = useCallback(async () => {
    await supabase.auth.signOut();
  }, []);

  return (
    <AuthContext.Provider value={{ cargando, session, perfil, recargarPerfil, salir }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): Estado {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth debe usarse dentro de AuthProvider");
  return ctx;
}
