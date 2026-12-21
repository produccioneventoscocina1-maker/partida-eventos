import { confirmar } from "./confirmar";
// Alérgenos de una receta, con icono. Mientras nadie los confirme se enseñan los que se deducen de los
// ingredientes, avisando siempre de que puede haber más: «sin confirmar» nunca se presenta como completo.
import { useState, type FormEvent } from "react";
import { supabase } from "./supabase";

// Los 14 de declaración obligatoria (Reglamento UE 1169/2011), con su color, su icono y las palabras
// de un ingrediente que lo delatan con seguridad.
const ALERGENOS: { nombre: string; color: string; icono: string; delata?: RegExp }[] = [
  { nombre: "Gluten", color: "#a9741f", delata: /\b(trigo|harina|pan|chapatas?|flautas?|croissants?|cebada|centeno|avena|galletas?|bizcocho|brioche|tostas?|cuscus)\b/,
    icono: "M12 22V8M12 8c-2-1-3-3-3-5 2 0 3 2 3 5zM12 8c2-1 3-3 3-5-2 0-3 2-3 5zM12 13c-3 0-5-2-5-4 3 0 5 1 5 4zM12 13c3 0 5-2 5-4-3 0-5 1-5 4zM12 18c-3 0-5-2-5-4 3 0 5 1 5 4zM12 18c3 0 5-2 5-4-3 0-5 1-5 4z" },
  { nombre: "Crustáceos", color: "#b4453a", delata: /\b(gambas?|langostinos?|cangrejo|bogavante|cigalas?)\b/,
    icono: "M7 14a5 4 0 1 0 10 0a5 4 0 1 0-10 0M8.5 11C6 10 4 8 4 5l2.5 2L8 4c1 2 1 4-.5 6M15.5 11c2.500-1 4.500-3 4.500-6l-2.500 2L16 4c-1 2-1 4 .5 6M7 15l-4 1M7.500 17L5 20M17 15l4 1M16.500 17L19 20" },
  { nombre: "Huevos", color: "#c08a14", delata: /\b(huevos?|mayonesa|clara|yema)\b/,
    icono: "M12 3c-3.500 0-6.500 6-6.500 10.500a6.500 7 0 0 0 13 0C18.500 9 15.500 3 12 3z" },
  { nombre: "Pescado", color: "#2f6f8f", delata: /\b(atun|salmon|anchoas?|bacalao|boquerones|pescado|merluza)\b/,
    icono: "M3 12c3-5 9-6 13-3l5-3v12l-5-3c-4 3-10 2-13-3zM7.500 11h.01" },
  { nombre: "Cacahuetes", color: "#8a5a2b", delata: /\b(cacahuetes?|mani)\b/,
    icono: "M12 3a5 5 0 0 0-2.500 9.300a5.200 5.200 0 1 0 5 0A5 5 0 0 0 12 3zM10.500 7h.01M13.500 8.500h.01M11 16h.01M13.500 18h.01" },
  { nombre: "Soja", color: "#5c7a2e", delata: /\bsoja\b/,
    icono: "M5 19C3 12 9 4 19 4c1 9-6 17-14 15zM8 15a1.500 1.500 0 1 0 3 0a1.500 1.500 0 1 0-3 0M12.500 10.500a1.500 1.500 0 1 0 3 0a1.500 1.500 0 1 0-3 0" },
  { nombre: "Leche", color: "#3d6ea8", delata: /\b(leche(?! de (coco|almendras?|soja|avena|arroz))|yogur|queso|nata|mantequilla|mozzarella|parmesano|burrata)\b/,
    icono: "M9 3h6M10 3v3L8 10v10a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1V10l-2-4V3M8 13h8" },
  { nombre: "Frutos de cáscara", color: "#7a4a35", delata: /\b(nueces|nuez(?! moscada)|almendras?|avellanas?|pistachos?|anacardos?|pecanas?)\b/,
    icono: "M5 10c0-3 3-5 7-5s7 2 7 5zM6.500 10c0 6 3 9.500 5.500 11c2.500-1.500 5.500-5 5.500-11M12 5V2.500" },
  { nombre: "Apio", color: "#3f7d4e", delata: /\bapio\b/,
    icono: "M9 21c-1-5-1-9-3-12M12 21V9M15 21c1-5 1-9 3-12M6 9a2.500 2.500 0 1 1 2.500-3M12 9a3 3 0 1 1 .01 0M18 9a2.500 2.500 0 1 0-2.500-3M9 21h6" },
  { nombre: "Mostaza", color: "#97800f", delata: /\bmostaza\b/,
    icono: "M8 3h8v3H8zM7 9a3 3 0 0 1 2-3h6a3 3 0 0 1 2 3v10a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2zM9.500 11.500h5v5h-5z" },
  { nombre: "Sésamo", color: "#8b6f47", delata: /\b(sesamo|tahini)\b/,
    icono: "M8 4c2 2 3 4 1.500 5.500S6 9 6 7s1-2.500 2-3zM16 7c2 2 3 4 1.500 5.500S14 12 14 10s1-2.500 2-3zM10 13c2 2 3 4 1.500 5.500S8 18 8 16s1-2.500 2-3z" },
  { nombre: "Sulfitos", color: "#7d3f66",
    icono: "M7 3h10l-.5 6a4.500 4.500 0 0 1-9 0zM12 13.500V21M8 21h8M7.300 7h9.400" },
  { nombre: "Altramuces", color: "#b07d1e", delata: /\baltramu/,
    icono: "M4 9a4 4 0 1 0 8 0a4 4 0 1 0-8 0M12 9a4 4 0 1 0 8 0a4 4 0 1 0-8 0M8 16a4 4 0 1 0 8 0a4 4 0 1 0-8 0" },
  { nombre: "Moluscos", color: "#4a6a7a", delata: /\b(mejillon|mejillones|almejas?|pulpo|calamar|calamares|sepia|vieiras?)\b/,
    icono: "M12 21L3 11a9 8 0 0 1 18 0zM12 21V3.500M12 21L7 5M12 21l5-16" },
];

const plano = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Alérgenos que se ven en los nombres de los ingredientes. No sustituye a las etiquetas. */
function deducir(ingredientes: string[]): string[] {
  const textos = ingredientes.map(plano);
  return ALERGENOS.filter((a) => a.delata && textos.some((t) => a.delata!.test(t))).map((a) => a.nombre);
}

function Dibujo({ nombre, grande }: { nombre: string; grande?: boolean }) {
  const a = ALERGENOS.find((x) => x.nombre === nombre);
  if (!a) return null;
  return (
    <span
      aria-hidden className={`flex shrink-0 items-center justify-center rounded-full text-white ${grande ? "h-14 w-14" : "h-8 w-8"}`}
      style={{ background: a.color, printColorAdjust: "exact", WebkitPrintColorAdjust: "exact" }}
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className={grande ? "h-8 w-8" : "h-5 w-5"}>
        <path d={a.icono} />
      </svg>
    </span>
  );
}

function Iconos({ nombres }: { nombres: string[] }) {
  return (
    <ul className="mt-3 flex flex-wrap gap-3">
      {nombres.map((n) => (
        <li key={n} data-alergeno={n} className="flex w-24 flex-col items-center gap-1.5 text-center">
          <Dibujo nombre={n} grande />
          <span className="text-sm font-bold leading-tight">{n}</span>
        </li>
      ))}
    </ul>
  );
}

/** Lo que ve la cocina. `alergenos` son los confirmados (null = todavía nadie). */
export function VistaAlergenos({ alergenos, base, topping }: { alergenos: string[] | null; base: string[]; topping: string[] }) {
  const principales = alergenos ?? deducir(base);
  const delTopping = deducir(topping).filter((a) => !principales.includes(a));
  return (
    <>
      {alergenos && alergenos.length === 0 && <p className="mt-1 text-sm text-stone-600">No contiene ninguno de los 14 alérgenos de declaración obligatoria.</p>}
      {principales.length > 0 && <Iconos nombres={principales} />}
      {!alergenos && (
        <p className="mt-2 text-sm font-bold text-amber-900">
          {principales.length ? "Falta confirmar con las etiquetas: puede haber más." : "Sin revisar: no des por hecho que no lleva."}
        </p>
      )}
      {delTopping.length > 0 && (
        <div className="mt-3 border-t border-stone-300 pt-3">
          <p className="text-sm font-bold">Con el topping, además:</p>
          <Iconos nombres={delTopping} />
        </div>
      )}
    </>
  );
}

export default function Alergenos({ recetaId, nombre, alergenos, base, topping, esAdmin, alGuardar }: {
  recetaId: string; nombre: string; alergenos: string[] | null; base: string[]; topping: string[];
  esAdmin: boolean; alGuardar: (a: string[]) => void;
}) {
  const [marcados, setMarcados] = useState<string[] | null>(null); // null = no se está editando
  const [error, setError] = useState("");
  const [ocupado, setOcupado] = useState(false);

  async function guardar(e: FormEvent) {
    e.preventDefault();
    if (!marcados) return;
    if (!marcados.length && !(await confirmar({
      titulo: `¿"${nombre}" no lleva ningún alérgeno?`,
      texto: "Se guardará como revisada, sin ninguno de los 14 alérgenos.",
      boton: "Sí, no lleva ninguno",
    }))) return;
    const elegidos = ALERGENOS.map((a) => a.nombre).filter((a) => marcados.includes(a));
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

  const confirmado = alergenos != null;

  return (
    <section data-alergenos className={`rounded-xl border p-4 ${confirmado ? "border-stone-200" : "border-amber-300 bg-amber-50"}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-bold">Alérgenos</h3>
        {esAdmin && !marcados && (
          <button onClick={() => setMarcados(alergenos ?? deducir(base))} className="btn btn-sm print:hidden">
            {confirmado ? "Editar" : "Revisar y confirmar"}
          </button>
        )}
      </div>

      {!marcados && <VistaAlergenos alergenos={alergenos} base={base} topping={topping} />}

      {marcados && (
        <form onSubmit={guardar} className="mt-3 space-y-3 print:hidden">
          {!confirmado && <p className="text-sm">Vienen marcados los que se ven en los ingredientes. Mira las etiquetas y añade los que falten.</p>}
          <div className="grid grid-cols-[repeat(auto-fill,minmax(10.5rem,1fr))] gap-2">
            {ALERGENOS.map((a) => (
              <label key={a.nombre} className="flex min-h-12 items-center gap-2 rounded-lg border border-stone-200 bg-white px-2 text-sm">
                <input
                  type="checkbox" className="h-5 w-5 shrink-0 accent-bosque-800" checked={marcados.includes(a.nombre)}
                  onChange={(e) => setMarcados(e.target.checked ? [...marcados, a.nombre] : marcados.filter((x) => x !== a.nombre))}
                />
                <Dibujo nombre={a.nombre} />
                <span className="min-w-0 leading-tight">{a.nombre}</span>
              </label>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <button disabled={ocupado} className="btn btn-primario">{ocupado ? "Guardando…" : "Confirmar y guardar"}</button>
            <button type="button" onClick={() => setMarcados(null)} className="btn">Cancelar</button>
          </div>
        </form>
      )}
      {error && <p role="alert" className="aviso aviso-error mt-3">{error}</p>}
    </section>
  );
}
