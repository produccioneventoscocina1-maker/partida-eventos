// Enlace del correo «¿Olvidaste tu clave?». Supabase lo abre así:
//   https://…/partida-eventos/#access_token=…&refresh_token=…&type=recovery
// Como la web usa "#/" para sus rutas, lo leemos nosotros nada más arrancar,
// guardamos los datos y dejamos la dirección limpia en "#/nueva-clave".

export type Recuperacion =
  | { tipo: "sesion"; access_token: string; refresh_token: string }
  | { tipo: "error"; motivo: "caducado" | "otro" }
  | null;

const CLAVE = "recuperando-clave";

function capturar(): Recuperacion {
  const h = window.location.hash;
  if (!/^#(access_token|error)=/.test(h)) return null;
  const p = new URLSearchParams(h.slice(1));
  window.history.replaceState(null, "", window.location.pathname + window.location.search + "#/nueva-clave");

  if (p.get("error")) return { tipo: "error", motivo: p.get("error_code") === "otp_expired" ? "caducado" : "otro" };
  const access_token = p.get("access_token");
  const refresh_token = p.get("refresh_token");
  if (p.get("type") !== "recovery" || !access_token || !refresh_token) return null;
  sessionStorage.setItem(CLAVE, "1");
  return { tipo: "sesion", access_token, refresh_token };
}

/** Se calcula una sola vez, al cargar la web (antes de que arranque el enrutador). */
export const recuperacionInicial: Recuperacion = capturar();

export const hayRecuperacion = () => sessionStorage.getItem(CLAVE) === "1";
export const terminarRecuperacion = () => sessionStorage.removeItem(CLAVE);