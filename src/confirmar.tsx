// Cuadro de confirmación con el estilo de la aplicación (sustituye al gris del navegador).
// Uso:  if (!(await confirmar({ titulo: "¿Eliminar…?", boton: "Eliminar", peligro: true }))) return;
import { useEffect, useRef, useState } from "react";

interface Opciones {
  titulo: string;
  texto?: string;
  /** Texto del botón que confirma (por defecto «Aceptar»). */
  boton?: string;
  /** Botón rojo, para borrar cosas. */
  peligro?: boolean;
}
interface Peticion extends Opciones {
  resolver: (acepta: boolean) => void;
}

let mostrar: ((p: Peticion) => void) | null = null;

export function confirmar(opciones: Opciones): Promise<boolean> {
  return new Promise((resolver) => {
    if (mostrar) mostrar({ ...opciones, resolver });
    else resolver(window.confirm(opciones.titulo)); // por si aún no ha arrancado la pantalla
  });
}

/** Se coloca una sola vez, al final de la aplicación. */
export function ConfirmarHost() {
  const [cola, setCola] = useState<Peticion[]>([]);
  const cancelar = useRef<HTMLButtonElement>(null);
  const aceptar = useRef<HTMLButtonElement>(null);
  const actual = cola[0];

  useEffect(() => {
    mostrar = (p) => setCola((c) => [...c, p]);
    return () => {
      mostrar = null;
    };
  }, []);

  // Al abrir, el foco va a «Cancelar» (lo más seguro) y al cerrar vuelve a donde estaba.
  useEffect(() => {
    if (!actual) return;
    const antes = document.activeElement as HTMLElement | null;
    cancelar.current?.focus();
    return () => antes?.focus?.();
  }, [actual]);

  if (!actual) return null;

  const responder = (acepta: boolean) => {
    actual.resolver(acepta);
    setCola((c) => c.slice(1));
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-stone-900/50 p-3 sm:items-center"
      onMouseDown={(e) => e.target === e.currentTarget && responder(false)}
    >
      <div
        role="alertdialog" aria-modal="true" aria-labelledby="confirmar-titulo" aria-describedby={actual.texto ? "confirmar-texto" : undefined}
        className="tarjeta w-full max-w-md p-6"
        onKeyDown={(e) => {
          if (e.key === "Escape") responder(false);
          if (e.key === "Tab") {
            // El foco se queda dentro del cuadro: solo hay dos botones.
            e.preventDefault();
            (document.activeElement === cancelar.current ? aceptar.current : cancelar.current)?.focus();
          }
        }}
      >
        <h2 id="confirmar-titulo" className="text-xl font-bold leading-snug text-stone-900">{actual.titulo}</h2>
        {actual.texto && <p id="confirmar-texto" className="mt-2 text-base leading-relaxed text-stone-700">{actual.texto}</p>}
        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <button ref={cancelar} type="button" onClick={() => responder(false)} className="btn min-h-12 px-6 text-base">
            Cancelar
          </button>
          <button
            ref={aceptar} type="button" onClick={() => responder(true)}
            className={`btn min-h-12 px-6 text-base ${actual.peligro ? "border-red-700 bg-red-700 text-white hover:border-red-800 hover:bg-red-800" : "btn-primario"}`}
          >
            {actual.boton ?? "Aceptar"}
          </button>
        </div>
      </div>
    </div>
  );
}