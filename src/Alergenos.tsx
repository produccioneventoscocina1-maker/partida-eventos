// Alérgenos de una receta. «Sin revisar» y «no contiene» son cosas distintas: nunca se da nada por hecho.
import { useState, type FormEvent } from "react";
import { supabase } from "./supabase";

// Los 14 de declaración obligatoria (Reglamento UE 1169/2011).
const ALERGENOS = [
  "Gluten", "Crustáceos", "Huevos", "Pescado", "Cacahuetes", "Soja", "Leche", "Frutos de cáscara",
  "Apio", "Mostaza", "Sésamo", "Sulfitos", "Altramuces", "Moluscos",
];

export default function Alergenos({ recetaId, nombre, alergenos, esAdmin, alGuardar }: {
  recetaId: string; nombre: string; alergenos: string[] | null; esAdmin: boolean; alGuardar: (a: string[]) => void;
}) {
  const [marcados, setMarcados] = useState<string[] | null>(null); // null = no se está editando
  const [error, setError] = useState("");
  const [ocupado, setOcupado] = useState(false);

  async function guardar(e: FormEvent) {
    e.preventDefault();
    if (!marcados) return;
    if (!marcados.length && !confirm(`¿Confirmas que "${nombre}" no lleva ninguno de los 14 alérgenos?`)) return;
    const elegidos = ALERGENOS.filter((a) => marcados.includes(a));
    setOcupado(true);
    setError("");
    const r = await supabase.from("recetas").update({ alergenos: elegidos }).eq("id", recetaId);
    setOcupado(false);
    if (r.error) {
      setError("No se ha podido guardar: " + r.error.message);
      return;
    }
    alGuardar(elegidos);
    setMarcados(null);
  }

  const revisado = alergenos != null;

  return (
    <section data-alergenos className={`rounded-xl border p-4 ${revisado ? "border-stone-200" : "border-amber-300 bg-amber-50"}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-bold">Alérgenos</h3>
        {esAdmin && !marcados && (
          <button onClick={() => setMarcados(alergenos ?? [])} className="btn btn-sm print:hidden">
            {revisado ? "Editar" : "Marcar alérgenos"}
          </button>
        )}
      </div>

      {!marcados && !revisado && <p className="mt-1 text-sm font-bold text-amber-900">Sin revisar: no des por hecho que no lleva.</p>}
      {!marcados && revisado && alergenos.length === 0 && <p className="mt-1 text-sm text-stone-600">No contiene ninguno de los 14 alérgenos de declaración obligatoria.</p>}
      {!marcados && revisado && alergenos.length > 0 && (
        <p className="mt-2 flex flex-wrap gap-2">
          {alergenos.map((a) => <span key={a} className="chip chip-aviso !text-sm">{a}</span>)}
        </p>
      )}

      {marcados && (
        <form onSubmit={guardar} className="mt-3 space-y-3 print:hidden">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {ALERGENOS.map((a) => (
              <label key={a} className="flex min-h-11 items-center gap-2 rounded-lg border border-stone-200 bg-white px-3 text-sm">
                <input
                  type="checkbox" className="h-5 w-5 shrink-0 accent-bosque-800" checked={marcados.includes(a)}
                  onChange={(e) => setMarcados(e.target.checked ? [...marcados, a] : marcados.filter((x) => x !== a))}
                />
                {a}
              </label>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <button disabled={ocupado} className="btn btn-primario">{ocupado ? "Guardando…" : "Guardar"}</button>
            <button type="button" onClick={() => setMarcados(null)} className="btn">Cancelar</button>
          </div>
        </form>
      )}
      {error && <p role="alert" className="aviso aviso-error mt-3">{error}</p>}
    </section>
  );
}
