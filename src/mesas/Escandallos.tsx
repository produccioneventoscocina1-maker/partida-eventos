// MESAS · Recetas: ingredientes y cantidades en solo lectura, lo que hay que producir hoy (en kg o g) y los pasos.
import { useState } from "react";
import { agrupar, escalarReceta, necesidad, rendimientoReal, type Receta } from "../mesasCalculo";
import { actualizar } from "../mesasDatos";
import { Campo, fechaEs, num, TextoGuardado, Vacio, type PropsPanel } from "./comun";

// ------------------------------------------------------------------ recetas
export default function Recetas({ j, esAdmin, recargar, fallo }: PropsPanel) {
  const [id, setId] = useState<string | null>(j.recetas[0]?.id ?? null);
  const r = j.recetas.find((x) => x.id === id) ?? null;
  return (
    <div className="grid gap-4 lg:grid-cols-[16rem_1fr]">
      <aside className="tarjeta h-fit p-2 print:hidden">
        <ul>
          {j.recetas.map((x) => (
            <li key={x.id}><button onClick={() => setId(x.id)} className={`w-full rounded-lg px-3 py-2 text-left text-sm ${x.id === id ? "bg-bosque-100 font-bold" : "hover:bg-stone-100"}`}>{x.nombre}</button></li>
          ))}
        </ul>
      </aside>
      {r ? <EditorReceta key={r.id} r={r} j={j} esAdmin={esAdmin} recargar={recargar} fallo={fallo} /> : <Vacio>Elige una receta.</Vacio>}
    </div>
  );
}

/** 8820 g → «8,82 kg»; menos de 1 kg → «650 g». */
const masa = (g: number) => (g >= 1000 ? `${num(g / 1000, 2)} kg` : `${num(g, 0)} g`);

function Lista({ esc }: { esc: ReturnType<typeof escalarReceta> }) {
  if (!esc) return null;
  return (
    <ul className="mt-2 text-sm">
      {esc.lineas.map((l) => <li key={l.nombre} className="flex justify-between gap-3 border-b border-bosque-100 py-1"><span>{l.nombre}</span><strong>{l.practico === null ? "al gusto" : l.unidad === "g" ? masa(l.practico) : `${num(l.practico, 0)} ${l.unidad}`}</strong></li>)}
    </ul>
  );
}

function EditorReceta({ r, j, esAdmin, recargar, fallo }: { r: Receta; j: PropsPanel["j"]; esAdmin: boolean; recargar: () => Promise<void>; fallo: (e: unknown) => void }) {
  const ings = j.ingredientes.filter((i) => i.receta_id === r.id).sort((a, b) => a.orden - b.orden);
  const [valorRac, setValorRac] = useState("");
  const [valorKg, setValorKg] = useState("");
  const modo: "raciones" | "g" = r.base_raciones ? "raciones" : "g";
  // Peso de una ración (g), si la receta se sirve por peso (ej.: ensaladilla, 180 g).
  const racionG = j.elaboraciones.find((x) => x.receta_id === r.id && x.racion_unidad === "g" && x.racion)?.racion ?? null;
  const leer = (v: string) => { const n = Number(v.replace(",", ".")); return Number.isFinite(n) && n > 0 ? n : 0; };
  const nRac = leer(valorRac);
  const nKg = leer(valorKg);
  const escRac = nRac > 0 ? (modo === "raciones" ? escalarReceta(r, ings, { por: "raciones", valor: nRac }) : racionG ? escalarReceta(r, ings, { por: "g", valor: nRac * racionG }) : null) : null;
  const escKg = nKg > 0 && modo === "g" ? escalarReceta(r, ings, { por: "g", valor: nKg * 1000 }) : null;
  const gr = (campo: string, v: unknown) => actualizar("mesa_recetas", r.id, { [campo]: v }).then(recargar).catch(fallo);
  const texto = (campo: keyof Receta, etiqueta: string) => (
    <Campo etiqueta={etiqueta}><TextoGuardado multilinea disabled={!esAdmin} valor={r[campo] as string | null} alGuardar={(v) => gr(campo, v.trim() || null)} /></Campo>
  );
  // Lo que se produce hoy con esta receta: raciones con margen de las mesas × ración de la elaboración.
  const hoy = agrupar(j.mesas, j.platos, j.elaboraciones).flatMap((g) => {
    const e = j.elaboraciones.find((x) => x.id === g.elaboracionId);
    if (!e || e.receta_id !== r.id) return [];
    return [{ g, e, nec: necesidad(g, e, r, ings) }];
  });

  return (
    <section className="tarjeta space-y-4 p-4">
      <h2 className="font-serif text-2xl font-bold text-bosque-900">{r.nombre}</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <p className="text-sm"><span className="etiqueta">{modo === "raciones" ? "Receta por" : "Rendimiento de la receta"}</span><br /><strong>{modo === "raciones" ? `${num(r.base_raciones ?? 1, 0)} ${r.base_raciones === 1 ? "ración" : "raciones"}` : masa(rendimientoReal(r, ings))}</strong></p>
      </div>

      {hoy.map(({ g, e, nec }) => (
        <div key={g.clave} className="rounded-xl border-2 border-cobre-400 bg-white p-3">
          <p className="text-xs font-bold uppercase tracking-wider text-stone-500">A producir · {j.nombre || fechaEs(j.fecha)}</p>
          <p className="mt-1 text-lg">
            {e.racion_unidad === "g" && e.racion
              ? <>{g.final} raciones de {num(e.racion, 0)} g = <strong className="text-2xl text-bosque-800">{masa(nec.gramos ?? 0)}</strong></>
              : <><strong className="text-2xl text-bosque-800">{g.final} {g.final === 1 ? "ración" : "raciones"}</strong></>}
          </p>
          <p className="text-xs text-stone-500">{g.filas.map((f) => `${f.mesa.nombre} ${f.margen.final}`).join(" · ")} (con margen de seguridad)</p>
          {nec.escandallo && (
            <ul className="mt-2 grid gap-x-6 text-sm sm:grid-cols-2">
              {nec.escandallo.lineas.map((l) => (
                <li key={l.nombre} className="flex justify-between gap-3 border-b border-stone-200 py-1">
                  <span>{l.nombre}</span>
                  <strong>{l.practico === null ? "al gusto" : l.unidad === "g" ? masa(l.practico) : `${num(l.practico, 0)} ${l.unidad}`}</strong>
                </li>
              ))}
            </ul>
          )}
        </div>
      ))}

      <div className="grid gap-3 lg:grid-cols-2">
        <div className="rounded-xl border border-bosque-200 bg-bosque-50 p-3">
          <label className="block max-w-sm">
            <span className="etiqueta">Calculadora por ración: ¿cuántas raciones?</span>
            <input className="campo" inputMode="decimal" value={valorRac} onChange={(e) => setValorRac(e.target.value)} placeholder="Ej.: 46" />
          </label>
          {modo === "g" && racionG && nRac > 0 && <p className="mt-2 text-sm">{num(nRac, 0)} raciones de {num(racionG, 0)} g = <strong>{masa(nRac * racionG)}</strong></p>}
          {modo === "g" && !racionG && <p className="mt-2 text-xs text-stone-500">Esta receta no tiene peso por ración: usa la calculadora por kg.</p>}
          <Lista esc={escRac} />
        </div>
        <div className="rounded-xl border border-bosque-200 bg-bosque-50 p-3">
          <label className="block max-w-sm">
            <span className="etiqueta">Calculadora por kg: ¿cuántos kg de producto final?</span>
            <input className="campo" inputMode="decimal" value={valorKg} onChange={(e) => setValorKg(e.target.value)} placeholder="Ej.: 8,82" />
          </label>
          {modo === "g" && racionG && nKg > 0 && <p className="mt-2 text-sm">{num(nKg, 2)} kg = unas <strong>{Math.floor((nKg * 1000) / racionG)} raciones</strong> de {num(racionG, 0)} g</p>}
          {modo === "raciones" && <p className="mt-2 text-xs text-stone-500">Esta receta está escrita por raciones y no tiene peso: usa la calculadora por ración.</p>}
          <Lista esc={escKg} />
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        {texto("pasos", "Elaboración (pasos)")}
        {texto("mise", "Mise en place")}
        {texto("material", "Material necesario")}
        {texto("conservacion", "Conservación")}
        {texto("montaje", "Montaje y emplatado")}
        {texto("observaciones", "Observaciones")}
      </div>
    </section>
  );
}

// ------------------------------------------------------------------ catálogo
