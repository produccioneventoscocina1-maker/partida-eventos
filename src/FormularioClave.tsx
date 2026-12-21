import { useState, type FormEvent } from "react";
import { supabase } from "./supabase";

export const MIN_CLAVE = 8;

/** Traduce los errores de Supabase a algo que se entienda. */
export function mensajeClave(msg: string): string {
  const m = msg.toLowerCase();
  if (m.includes("different from the old")) return "La clave nueva debe ser distinta de la actual.";
  if (m.includes("at least")) return `La clave debe tener al menos ${MIN_CLAVE} caracteres.`;
  if (m.includes("weak") || m.includes("pwned") || m.includes("compromised")) return "Esa clave es demasiado fácil de adivinar. Elige otra.";
  if (m.includes("rate") || m.includes("seconds")) return "Has probado demasiadas veces. Espera un minuto e inténtalo de nuevo.";
  if (m.includes("session") || m.includes("jwt")) return "La sesión ha caducado. Vuelve a entrar con tu clave.";
  return "No se ha podido cambiar la clave. Inténtalo de nuevo.";
}

/**
 * Formulario para elegir una clave nueva.
 * - `pedirActual`: en «Mi cuenta» se pide también la clave de ahora (por si dejan la tablet abierta).
 * - sin `pedirActual`: viene del enlace del correo, que ya demuestra que eres tú.
 */
export default function FormularioClave({ pedirActual, email, alTerminar, textoBoton = "Guardar la clave nueva" }: {
  pedirActual: boolean;
  email?: string | null;
  alTerminar: () => void;
  textoBoton?: string;
}) {
  const [actual, setActual] = useState("");
  const [nueva, setNueva] = useState("");
  const [repetida, setRepetida] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function guardar(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (nueva.length < MIN_CLAVE) return setError(`La clave debe tener al menos ${MIN_CLAVE} caracteres.`);
    if (nueva !== repetida) return setError("Las dos claves nuevas no coinciden.");
    if (pedirActual && nueva === actual) return setError("La clave nueva debe ser distinta de la actual.");
    setEnviando(true);
    if (pedirActual) {
      const { error: eAct } = await supabase.auth.signInWithPassword({ email: email ?? "", password: actual });
      if (eAct) {
        setEnviando(false);
        return setError("La clave actual no es correcta.");
      }
    }
    const { error: eNueva } = await supabase.auth.updateUser({ password: nueva });
    setEnviando(false);
    if (eNueva) return setError(mensajeClave(eNueva.message));
    alTerminar();
  }

  return (
    <form onSubmit={guardar} className="space-y-4">
      {error && <p role="alert" className="aviso aviso-error">{error}</p>}
      {pedirActual && (
        <label className="etiqueta">
          Clave actual
          <input type="password" autoComplete="current-password" required value={actual} onChange={(e) => setActual(e.target.value)} className="campo" />
        </label>
      )}
      <label className="etiqueta">
        Clave nueva
        <input type="password" autoComplete="new-password" required minLength={MIN_CLAVE} value={nueva} onChange={(e) => setNueva(e.target.value)} className="campo" />
        <span className="mt-1 block text-xs font-normal text-stone-500">Mínimo {MIN_CLAVE} caracteres.</span>
      </label>
      <label className="etiqueta">
        Repite la clave nueva
        <input type="password" autoComplete="new-password" required value={repetida} onChange={(e) => setRepetida(e.target.value)} className="campo" />
      </label>
      <button type="submit" disabled={enviando} className="btn btn-primario w-full sm:w-auto">
        {enviando ? "Guardando…" : textoBoton}
      </button>
    </form>
  );
}