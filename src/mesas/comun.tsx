// MESAS: piezas compartidas por todas las secciones.
import { useEffect, useState, type ReactNode } from "react";
import type { Jornada, Seguimiento } from "../mesasDatos";
import type { Estado } from "../mesasCalculo";

export interface PropsPanel {
  j: Jornada;
  esAdmin: boolean;
  usuario: string | null;
  /** Vuelve a leer los datos del día (tras guardar). */
  recargar: () => Promise<void>;
  /** Avisa de un fallo al guardar. */
  fallo: (e: unknown) => void;
}

export const ESTADOS: { valor: Estado; texto: string; clase: string }[] = [
  { valor: "pendiente", texto: "Pendiente", clase: "chip-aviso" },
  { valor: "proceso", texto: "En proceso", clase: "chip-cobre" },
  { valor: "completado", texto: "Completado", clase: "chip-ok" },
];

export function estadoDe(j: Jornada, tipo: Seguimiento["tipo"], ref: string): Estado {
  return j.seguimiento.find((s) => s.tipo === tipo && s.ref === ref)?.estado ?? "pendiente";
}

export function ChipEstado({ estado }: { estado: Estado }) {
  const e = ESTADOS.find((x) => x.valor === estado)!;
  const punto = estado === "completado" ? "✔" : estado === "proceso" ? "◐" : "○";
  return <span className={`chip ${e.clase}`}><span aria-hidden>{punto}</span>{e.texto}</span>;
}

/** Tres botones: Pendiente / En proceso / Completado. Cualquier usuario activo puede cambiarlos. */
export function SelectorEstado({ estado, alCambiar, pequeno }: { estado: Estado; alCambiar: (e: Estado) => void; pequeno?: boolean }) {
  return (
    <div className="inline-flex overflow-hidden rounded-xl border border-stone-300 print:hidden" role="group" aria-label="Estado">
      {ESTADOS.map((e) => (
        <button
          key={e.valor} type="button" onClick={() => e.valor !== estado && alCambiar(e.valor)} aria-pressed={e.valor === estado}
          className={`${pequeno ? "min-h-9 px-2.5 text-xs" : "min-h-11 px-3 text-sm"} font-bold transition-colors ${
            e.valor === estado
              ? e.valor === "completado" ? "bg-emerald-600 text-white" : e.valor === "proceso" ? "bg-cobre-600 text-white" : "bg-amber-400 text-stone-900"
              : "bg-white text-stone-600 hover:bg-stone-100"
          }`}
        >
          {e.texto}
        </button>
      ))}
    </div>
  );
}

export function Barra({ hecho, total }: { hecho: number; total: number }) {
  const pct = total ? Math.round((hecho / total) * 100) : 0;
  return <div className="barra" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}><div style={{ width: `${pct}%` }} /></div>;
}

/** Texto que se guarda al salir del campo (no en cada tecla). */
export function TextoGuardado({ valor, alGuardar, multilinea, placeholder, className = "", disabled, tipo = "text" }: {
  valor: string | number | null; alGuardar: (v: string) => unknown; multilinea?: boolean; placeholder?: string; className?: string; disabled?: boolean; tipo?: "text" | "number" | "time" | "date";
}) {
  const [v, setV] = useState(valor === null ? "" : String(valor));
  useEffect(() => setV(valor === null ? "" : String(valor)), [valor]);
  const fin = () => { if (v !== (valor === null ? "" : String(valor))) void alGuardar(v); };
  const comun = { value: v, placeholder, disabled, onBlur: fin, className: `campo ${className}` };
  return multilinea
    ? <textarea {...comun} rows={3} onChange={(e) => setV(e.target.value)} className={`campo py-2 ${className}`} />
    : <input {...comun} type={tipo} inputMode={tipo === "number" ? "decimal" : undefined} onChange={(e) => setV(e.target.value)} />;
}

export function Campo({ etiqueta, children, className = "" }: { etiqueta: string; children: ReactNode; className?: string }) {
  return <label className={`block ${className}`}><span className="etiqueta">{etiqueta}</span>{children}</label>;
}

export const num = (n: number, dec = 1) => (Math.round(n * 10 ** dec) / 10 ** dec).toLocaleString("es-ES");
export const horaCorta = (h: string | null) => (h ? h.slice(0, 5) : "");
export const fechaEs = (iso: string) => iso.split("-").reverse().join("/");

export function Vacio({ children }: { children: ReactNode }) {
  return <div className="vacio">{children}</div>;
}

export function Imprimir({ texto = "Imprimir" }: { texto?: string }) {
  return <button type="button" className="btn btn-sm print:hidden" onClick={() => window.print()}>{texto}</button>;
}

export function descargar(blob: Blob, nombre: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = nombre;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
