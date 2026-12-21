import { createClient } from "@supabase/supabase-js";
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "./config";
import { fetchConCopia } from "./conexion";

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  // detectSessionInUrl desactivado: la web usa "#/" para sus rutas y el enlace del correo
  // de «¿Olvidaste tu clave?» lo lee recuperacion.ts.
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
  // Guarda copia de lo que se lee para poder verlo si se cae el wifi (ver conexion.ts).
  global: { fetch: fetchConCopia },
});

export type Rol = "admin" | "cocinero";

export type Perfil = {
  id: string;
  nombre: string | null;
  email: string | null;
  rol: Rol;
  puede_introducir_cantidades: boolean;
  activo: boolean;
};
