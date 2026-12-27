// Campo de contraseña con un botón (ojo) para ver lo que se escribe.
import { useState, type InputHTMLAttributes } from "react";

export default function CampoClave(props: Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "className">) {
  const [visible, setVisible] = useState(false);
  return (
    <span className="relative block">
      <input {...props} type={visible ? "text" : "password"} autoCapitalize="none" autoCorrect="off" spellCheck={false} className="campo !pr-14" />
      <button
        type="button" onClick={() => setVisible(!visible)} aria-pressed={visible}
        aria-label={visible ? "Ocultar la clave" : "Ver la clave"}
        className="absolute bottom-0 right-0 flex h-12 w-14 items-center justify-center text-bosque-700"
      >
        <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
          <circle cx="12" cy="12" r="3" />
          {visible && <path d="M3 3l18 18" />}
        </svg>
      </button>
    </span>
  );
}
