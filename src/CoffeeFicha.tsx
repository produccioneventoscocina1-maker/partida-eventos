// Ficha de producción de un producto de un evento concreto, con su checklist.
import { useEffect, useState } from "react";
import {
  cantidadEfectiva, cantidadIngrediente, fechaCorta, numero, turnosDe, unidadTexto,
  type HojaLinea, type Ingrediente, type Receta, type Seccion, type Servicio, type Tarea,
} from "./coffeeReglas";
import { Icono } from "./ui";
import { VistaAlergenos } from "./Alergenos";

const TITULOS: Record<Seccion, string> = { base: "A. Elaboración base", acabado: "B. Decoración y acabado" };

interface Props {
  linea: HojaLinea;
  servicio: Servicio;
  evento: string;
  receta: Receta;
  ingredientes: Ingrediente[];
  tareas: Tarea[];
  avisoOrden: string | null; // qué dice la orden sobre la decoración, si hace falta contarlo
  hechas: Set<string>; // claves "servicio:tarea"
  alMarcar: (tarea: Tarea, hecha: boolean) => void;
  alCerrar: () => void;
}

export default function CoffeeFicha({
  linea, servicio, evento, receta, ingredientes, tareas, avisoOrden, hechas, alMarcar, alCerrar,
}: Props) {
  const [soloPendientes, setSoloPendientes] = useState(false);
  const cantidad = cantidadEfectiva(linea);
  const estaHecha = (t: Tarea) => hechas.has(`${servicio.id}:${t.id}`);
  const hechasTotal = tareas.filter(estaHecha).length;
  const pasos = (receta.instrucciones ?? "").split("\n").filter((p) => p && !p.startsWith("## "));
  const turnos = turnosDe(servicio);
  const notas = [linea.notas, turnos.length > 1 && `Se sirve ${turnos.length} veces (${turnos.join(" · ")}): las cantidades son para cada vez`, servicio.notas, servicio.intolerancias && `Intolerancias: ${servicio.intolerancias}`]
    .filter(Boolean) as string[];

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && alCerrar();
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [alCerrar]);

  return (
    <aside
      role="dialog"
      aria-label={`Ficha de producción: ${receta.nombre}`}
      className="fixed inset-0 z-40 overflow-y-auto bg-white md:left-auto md:w-[var(--ancho-ficha)] md:border-l md:border-stone-300 md:shadow-2xl print:hidden"
    >
      <header className="sticky top-0 z-10 border-b-4 border-cobre-500 bg-bosque-800 px-4 pb-3 pt-3 text-crema">
        <div className="flex items-start gap-3">
          <button
            onClick={alCerrar}
            className="flex min-h-12 min-w-12 shrink-0 items-center justify-center rounded-xl border border-white/25 bg-white/10 hover:bg-white/20"
            aria-label="Volver a la hoja"
          >
            <Icono nombre="izquierda" />
          </button>
          <div className="min-w-0 flex-1">
            <h2 className="text-xl font-bold leading-tight text-white">{receta.nombre}</h2>
            <p className="text-sm text-bosque-200">{evento}</p>
            <p className="text-xs text-bosque-200">
              {fechaCorta(servicio.fecha)} · {servicio.pax ?? "?"} asistentes{servicio.sala ? ` · ${servicio.sala}` : ""}
            </p>
          </div>
          <div className="shrink-0 text-right">
            <p className="text-3xl font-bold tabular-nums leading-none text-white">{numero(cantidad)}</p>
            <p className="text-xs text-bosque-200">{unidadTexto(linea.unidad)} a producir</p>
          </div>
        </div>
        {tareas.length > 0 && (
          <div className="mt-3">
            <div className="flex items-center justify-between gap-2 text-sm">
              <p aria-live="polite">
                <b>{hechasTotal}</b> de {tareas.length} hechas · <b>{tareas.length - hechasTotal}</b> pendientes
              </p>
              <button
                onClick={() => setSoloPendientes((v) => !v)}
                aria-pressed={soloPendientes}
                className={`min-h-10 rounded-lg border px-3 text-xs font-bold ${soloPendientes ? "border-cobre-300 bg-cobre-600 text-white" : "border-white/30"}`}
              >
                Solo pendientes
              </button>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/15">
              <div className="h-full bg-emerald-300 transition-all" style={{ width: `${(100 * hechasTotal) / tareas.length}%` }} />
            </div>
          </div>
        )}
      </header>

      <div className="space-y-6 px-4 py-4 pb-16">
        <section data-alergenos className={`rounded-xl border px-3 py-3 ${receta.alergenos ? "border-stone-200" : "border-amber-300 bg-amber-50"}`}>
          <h3 className="text-base font-bold">Alérgenos</h3>
          <VistaAlergenos
            alergenos={receta.alergenos ?? null}
            base={ingredientes.filter((i) => i.seccion === "base").map((i) => i.nombre)}
            topping={ingredientes.filter((i) => i.seccion === "acabado").map((i) => i.nombre)}
          />
        </section>
        {receta.aviso && (
          <p className="aviso aviso-alerta">
            <b>Por confirmar.</b> {receta.aviso}
          </p>
        )}
        {notas.length > 0 && (
          <section className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2">
            <h3 className="text-sm font-semibold text-amber-900">Observaciones del evento</h3>
            <ul className="mt-1 list-disc pl-5 text-amber-900">
              {notas.map((n) => <li key={n}>{n}</li>)}
            </ul>
          </section>
        )}

        {avisoOrden && <p className="rounded-xl bg-stone-100 px-3 py-2 text-sm text-stone-600">{avisoOrden}</p>}

        {(["base", "acabado"] as Seccion[]).map((seccion) => {
          const ings = ingredientes.filter((i) => i.seccion === seccion);
          const lista = tareas.filter((t) => t.seccion === seccion);
          if (!ings.length && !lista.length) return null;
          const visibles = soloPendientes ? lista.filter((t) => !estaHecha(t)) : lista;
          return (
            <section key={seccion} data-seccion={seccion} className="space-y-3">
              <h3 className="border-b-2 border-bosque-800 pb-1 text-lg font-bold text-bosque-900">{TITULOS[seccion]}</h3>
              {seccion === "base" && linea.unidad === "ud" && receta.porcion != null && ings.some((i) => i.por === "lote") && (
                <p className="flex items-baseline justify-between gap-3 rounded-xl bg-stone-100 px-3 py-2">
                  <span>
                    Cantidad a producir
                    <span className="block text-xs text-stone-500">{numero(Number(receta.porcion))} g por unidad</span>
                  </span>
                  <span className="shrink-0 text-2xl font-semibold tabular-nums">
                    {numero(cantidad * Number(receta.porcion))} <span className="text-sm font-normal text-stone-500">g</span>
                  </span>
                </p>
              )}
              {ings.length > 0 && (
                <ul className="divide-y divide-stone-200">
                  {ings.map((i) => {
                    const q = cantidadIngrediente(i, receta, cantidad, linea.unidad);
                    return (
                      <li key={i.id} className="flex items-baseline justify-between gap-3 py-2">
                        <span>
                          {i.nombre}
                          {i.nota && <span className="block text-xs text-stone-500">{i.nota}</span>}
                        </span>
                        <span className="shrink-0 text-lg font-semibold tabular-nums">
                          {q == null ? <span className="text-sm font-normal text-stone-500">al gusto</span> : <>{numero(q)} <span className="text-sm font-normal text-stone-500">{unidadTexto(i.unidad)}</span></>}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
              {lista.length > 0 && (
                <div className="space-y-2">
                  <h4 className="sobretitulo">Checklist</h4>
                  {visibles.length === 0 && <p className="text-sm text-emerald-700">Todo hecho en este apartado.</p>}
                  {visibles.map((t) => {
                    const hecha = estaHecha(t);
                    return (
                      <label
                        key={t.id}
                        className={`flex min-h-14 cursor-pointer items-center gap-3 rounded-xl border px-3 py-2 select-none ${hecha ? "border-emerald-300 bg-emerald-50" : "border-stone-300"}`}
                      >
                        <input
                          type="checkbox"
                          checked={hecha}
                          onChange={(e) => alMarcar(t, e.target.checked)}
                          className="h-7 w-7 shrink-0 accent-emerald-600"
                        />
                        <span className={hecha ? "text-stone-500 line-through" : ""}>{t.texto}</span>
                        {t.provisional && (
                          <span className="ml-auto shrink-0 rounded-full bg-stone-100 px-2 py-0.5 text-xs text-stone-500">provisional</span>
                        )}
                      </label>
                    );
                  })}
                </div>
              )}
            </section>
          );
        })}

        {pasos.length > 0 && (
          <section>
            <h3 className="mb-2 text-lg font-semibold">Elaboración</h3>
            <ol className="list-decimal space-y-1 pl-5">
              {pasos.map((p) => <li key={p}>{p}</li>)}
            </ol>
          </section>
        )}
        {receta.observaciones && (
          <section>
            <h3 className="mb-1 text-lg font-semibold">Observaciones de la receta</h3>
            <p className="whitespace-pre-line text-stone-700">{receta.observaciones.replace(/^## /gm, "")}</p>
          </section>
        )}
        {receta.fuente && (
          <p className="break-words text-xs text-stone-500">
            Fuente:{" "}
            {receta.fuente.startsWith("https://") ? (
              <a href={receta.fuente} target="_blank" rel="noreferrer" className="underline">{receta.fuente}</a>
            ) : receta.fuente}
          </p>
        )}
      </div>
    </aside>
  );
}
