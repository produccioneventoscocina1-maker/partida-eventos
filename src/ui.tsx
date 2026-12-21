// Piezas compartidas por todas las páginas: iconos, marca y cabecera.
import type { ReactNode } from "react";

const TRAZOS = {
  panel: "M4 4h7v9H4zM13 4h7v5h-7zM13 11h7v9h-7zM4 15h7v5H4z",
  coffee: "M5 8h11v6a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4zM16 9h1.5a2.5 2.5 0 0 1 0 5H16M8 2.500v2.5M11 2.500v2.5M4 21h13",
  hojas: "M9 4h6v3H9zM9 5.500H6a1 1 0 0 0-1 1V20a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V6.500a1 1 0 0 0-1-1h-3M8.500 12h7M8.500 16h5",
  mesas: "M3 9.500h18M5 9.500 3.500 19M19 9.500 20.500 19M12 9.500V19M8 5.500h8M12 5.500v4",
  fichas: "M12 6c-2-1.5-4.5-2-8-1.5v14c3.5-.5 6 0 8 1.5 2-1.500 4.500-2 8-1.500v-14c-3.500-.500-6 0-8 1.500zM12 6v14",
  ordenes: "M14 3H7a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1V7zM14 3v4h4M12 18v-6M9.500 14.500 12 12l2.500 2.500",
  usuarios: "M9 11a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7zM2.500 20a6.500 6.500 0 0 1 13 0M16 4.500a3.500 3.500 0 0 1 0 6.500M18 14.500a6.500 6.500 0 0 1 3.500 5.500",
  buscar: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4",
  salir: "M10 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h5M15 8l4 4-4 4M19 12H9",
  mas: "M5 12h.01M12 12h.01M19 12h.01",
  izquierda: "M15 5l-7 7 7 7",
  derecha: "M9 5l7 7-7 7",
  descargar: "M12 4v11M7.500 11 12 15.500 16.500 11M5 20h14",
  imprimir: "M7 9V3h10v6M7 18H4v-7h16v7h-3M7 15h10v6H7z",
  plus: "M12 5v14M5 12h14",
  actualizar: "M20 11a8 8 0 0 0-14-4.500L4 9M4 4v5h5M4 13a8 8 0 0 0 14 4.500L20 15M20 20v-5h-5",
  reloj: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2",
  lugar: "M12 21s7-5.500 7-11a7 7 0 0 0-14 0c0 5.500 7 11 7 11zM12 12.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5z",
  alerta: "M12 3 2.500 20h19zM12 10v4M12 17h.01",
  ok: "M5 12.500 10 17l9-10",
  cerrar: "M6 6l12 12M18 6 6 18",
  cocina: "M8 3v7a2 2 0 0 0 2 2v9M8 3v6M12 3v7a2 2 0 0 1-2 2M17 21V3c-2 1-3 4-3 7 0 2 1 3 3 3",
  subir: "M12 16V5M7.500 9 12 4.500 16.500 9M5 20h14",
  candado: "M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 7 0v3M12 15v2",
} as const;

export type NombreIcono = keyof typeof TRAZOS;

export function Icono({ nombre, className = "h-5 w-5" }: { nombre: NombreIcono; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={nombre === "mas" ? 3 : 1.7} strokeLinecap="round" strokeLinejoin="round" className={`shrink-0 ${className}`} aria-hidden>
      <path d={TRAZOS[nombre]} />
    </svg>
  );
}

/** Marca de la aplicación: gorro de cocina en cobre. */
export function Marca({ className = "h-10 w-10" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={`shrink-0 ${className}`} aria-hidden>
      <rect width="64" height="64" rx="16" fill="#24392b" />
      <rect x="1.500" y="1.500" width="61" height="61" rx="14.500" fill="none" stroke="#c6a04c" strokeOpacity="0.55" strokeWidth="1.500" />
      <path d="M22 39c-6 0-10-4-10-9.500S16.500 20 22 21c1.500-5 5.500-7.500 10-7.500S40.500 16 42 21c5.500-1 10 3 10 8.500S48 39 42 39v7H22z" fill="#f5f0e5" />
      <rect x="22" y="48.500" width="20" height="4" rx="2" fill="#c97f50" />
    </svg>
  );
}

export function Cabecera({ sobre, titulo, children, acciones }: { sobre: string; titulo: string; children?: ReactNode; acciones?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <p className="sobretitulo">{sobre}</p>
        <h1 className="titulo-pagina mt-1">{titulo}</h1>
        {children && <div className="mt-1.5 max-w-3xl text-sm leading-relaxed text-stone-500">{children}</div>}
      </div>
      {acciones && <div className="flex flex-wrap items-center gap-2 print:hidden">{acciones}</div>}
    </header>
  );
}
