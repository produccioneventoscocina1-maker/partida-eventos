// Lectura sin conexión: cada vez que se lee algo de la base de datos con éxito se guarda una copia
// en el propio dispositivo. Si luego se cae el wifi, se enseña la última copia en vez de un error.
// Solo se lee: los cambios (marcar, guardar…) necesitan conexión.
import { useSyncExternalStore } from "react";

const NOMBRE_COPIAS = "partida-datos-v1";
const CLAVE_ULTIMA = "ultima-actualizacion";
const ESPERA_MAXIMA_MS = 10000; // con wifi malo, tras este tiempo se usa la copia guardada

let sinConexion = typeof navigator !== "undefined" && navigator.onLine === false;
const oyentes = new Set<() => void>();

function fijar(valor: boolean) {
  if (valor === sinConexion) return;
  sinConexion = valor;
  oyentes.forEach((f) => f());
}

if (typeof window !== "undefined") {
  window.addEventListener("offline", () => fijar(true));
  window.addEventListener("online", () => fijar(false));
}

export const haySinConexion = () => sinConexion;

export function useSinConexion(): boolean {
  return useSyncExternalStore(
    (aviso) => {
      oyentes.add(aviso);
      return () => oyentes.delete(aviso);
    },
    () => sinConexion,
  );
}

/** Cuándo se leyó información de la base de datos por última vez con conexión. */
export function ultimaActualizacion(): Date | null {
  try {
    const t = Number(localStorage.getItem(CLAVE_ULTIMA));
    return t ? new Date(t) : null;
  } catch {
    return null;
  }
}

const hayCopias = () => typeof caches !== "undefined";

/** Al cerrar sesión se borran las copias, para que otra persona no vea datos de la anterior. */
export async function borrarCopias(): Promise<void> {
  try {
    localStorage.removeItem(CLAVE_ULTIMA);
    if (hayCopias()) await caches.delete(NOMBRE_COPIAS);
  } catch {
    /* no pasa nada */
  }
}

function direccion(entrada: RequestInfo | URL): string {
  return typeof entrada === "string" ? entrada : entrada instanceof URL ? entrada.href : entrada.url;
}

/** Misma consulta = misma clave (dirección + formato pedido). */
function claveDeCopia(metodo: string, url: string, cabeceras: Headers): string {
  const partes = [metodo, url, cabeceras.get("accept") ?? "", cabeceras.get("range") ?? "", cabeceras.get("prefer") ?? ""];
  return `${location.origin}/__copias/${encodeURIComponent(partes.join("|"))}`;
}

/**
 * Sustituye al `fetch` de Supabase. Las lecturas (GET/HEAD a /rest/v1/) guardan copia y, si no hay red,
 * devuelven la última guardada. Todo lo demás pasa tal cual, solo anotando si hay conexión.
 */
export async function fetchConCopia(entrada: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const metodo = (init?.method ?? (entrada instanceof Request ? entrada.method : "GET")).toUpperCase();
  const url = direccion(entrada);
  const esLectura = (metodo === "GET" || metodo === "HEAD") && url.includes("/rest/v1/");

  if (!esLectura) {
    try {
      const r = await fetch(entrada, init);
      fijar(false);
      return r;
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError")) fijar(true);
      throw e;
    }
  }

  const cabeceras = new Headers(init?.headers ?? (entrada instanceof Request ? entrada.headers : undefined));
  const clave = claveDeCopia(metodo, url, cabeceras);

  const desdeLaRed = async (): Promise<Response> => {
    const r = await fetch(entrada, init);
    fijar(false);
    if (r.ok && hayCopias()) {
      const copia = r.clone();
      void caches.open(NOMBRE_COPIAS).then((c) => c.put(clave, copia)).catch(() => {});
      try {
        localStorage.setItem(CLAVE_ULTIMA, String(Date.now()));
      } catch {
        /* sin sitio: da igual */
      }
    }
    return r;
  };

  const copiaGuardada = hayCopias() ? await caches.open(NOMBRE_COPIAS).then((c) => c.match(clave)).catch(() => undefined) : undefined;

  if (!copiaGuardada) {
    try {
      return await desdeLaRed();
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError")) fijar(true);
      throw e;
    }
  }

  try {
    return await Promise.race([
      desdeLaRed(),
      new Promise<never>((_, no) => window.setTimeout(() => no(new Error("lento")), ESPERA_MAXIMA_MS)),
    ]);
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError") throw e;
    fijar(true);
    return copiaGuardada;
  }
}

/** Sesión guardada en el dispositivo (para poder entrar sin conexión aunque haya caducado el permiso). */
export function sesionGuardada<T>(): T | null {
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && /^sb-.+-auth-token$/.test(k)) {
        const s = JSON.parse(localStorage.getItem(k) ?? "null");
        if (s?.access_token && s?.user?.id) return s as T;
      }
    }
  } catch {
    /* nada */
  }
  return null;
}