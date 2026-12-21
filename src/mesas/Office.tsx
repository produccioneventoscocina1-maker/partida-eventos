// MESAS 11 · Office y vajilla: platos que hay que sacar por mesa y por tipo, con margen.
import { useState } from "react";
import { totalesVajilla, vajilla, VAJILLA, type ClaveVajilla, type FilaVajilla } from "../mesasCalculo";
import { guardarEstado, type Jornada } from "../mesasDatos";
import { libroXlsx, type Celda } from "../mesasExcel";
import { descargar, estadoDe, fechaEs, Imprimir, SelectorEstado, Vacio, type PropsPanel } from "./comun";

/** Una tarea por mesa y tipo de plato: «mesaId|clave». */
export function clavesOffice(j: Jornada): string[] {
  const t = new Set<string>();
  for (const f of vajilla(j.mesas, j.platos, j.elaboraciones)) if (f.platos > 0) t.add(`${f.mesa.id}|${f.clave}`);
  return [...t];
}

const TEXTO: Record<ClaveVajilla, string> = {
  "trinchero-frio": "Trinchero frío", "trinchero-caliente": "Trinchero caliente", "sombrero-caliente": "Sombrero caliente", triangular: "Triangular (postres)", "sin-asignar": "Sin asignar",
};

export default function Office({ j, usuario, recargar, fallo }: PropsPanel) {
  const [simple, setSimple] = useState(false);
  const filas = vajilla(j.mesas, j.platos, j.elaboraciones);
  if (!filas.length) return <Vacio>No hay entrantes, principales ni postres en las mesas de este día.</Vacio>;
  const tot = totalesVajilla(filas);
  const porMesa = j.mesas.map((m) => ({ m, filas: filas.filter((f) => f.mesa.id === m.id) })).filter((x) => x.filas.length);
  const suma = (fs: FilaVajilla[], c: ClaveVajilla) => fs.filter((f) => f.clave === c).reduce((s, f) => s + f.platos, 0);
  const claves = [...VAJILLA.map((v) => v.clave), ...(tot["sin-asignar"] ? (["sin-asignar"] as ClaveVajilla[]) : [])];
  const estado = (ref: string, s: "pendiente" | "proceso" | "completado") => guardarEstado(j.fecha, "vajilla", ref, s, usuario).then(recargar).catch(fallo);

  const exportar = async () => {
    const cab: Celda[] = ["Mesa", "Elaboración", "Tipo de plato", "Platos con margen"];
    const detalle: Celda[][] = [cab, ...filas.map((f): Celda[] => [f.mesa.nombre, f.nombre, TEXTO[f.clave], f.platos])];
    const resumen: Celda[][] = [["Mesa", ...claves.map((c) => TEXTO[c]), "Total"],
      ...porMesa.map(({ m, filas: fs }): Celda[] => [m.nombre, ...claves.map((c) => suma(fs, c)), fs.reduce((s, f) => s + f.platos, 0)]),
      ["TOTAL", ...claves.map((c) => tot[c]), tot.total]];
    descargar(await libroXlsx([{ nombre: "Totales por mesa", filas: resumen, anchos: [34, 18, 20, 20, 22, 14, 10] }, { nombre: "Detalle", filas: detalle, anchos: [34, 56, 22, 18] }]), `Office vajilla mesas ${fechaEs(j.fecha).replaceAll("/", "-")}.xlsx`);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <p className="text-sm text-stone-600">Platos con margen de seguridad. Cóctel y menú infantil no entran en esta tabla de vajilla.</p>
        <div className="flex gap-2">
          <button className="btn" onClick={() => setSimple((v) => !v)}>{simple ? "Ver cálculo completo" : "Vista sencilla para office"}</button>
          <button className="btn" onClick={exportar}>Exportar a Excel</button>
          <Imprimir />
        </div>
      </div>

      {tot["sin-asignar"] > 0 && <p className="aviso aviso-alerta">{tot["sin-asignar"]} platos no tienen tipo de plato asignado: avísame para asignarlo.</p>}

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {VAJILLA.map((v) => (
          <div key={v.clave} className="tarjeta p-4"><p className="text-xs font-bold uppercase tracking-wider text-stone-500">{v.texto}</p><p className="font-serif text-3xl font-bold text-bosque-800">{tot[v.clave]}</p></div>
        ))}
        <div className="tarjeta border-bosque-400 bg-bosque-50 p-4"><p className="text-xs font-bold uppercase tracking-wider text-stone-500">Total de platos</p><p className="font-serif text-3xl font-bold text-bosque-800">{tot.total}</p></div>
      </section>

      {simple ? (
        <section className="space-y-3">
          {porMesa.map(({ m, filas: fs }) => (
            <div key={m.id} className="tarjeta p-4 print:break-inside-avoid">
              <h2 className="text-lg font-bold">{m.nombre}</h2>
              <ul className="mt-2 divide-y divide-stone-200">
                {claves.map((c) => {
                  const n = suma(fs, c);
                  if (!n) return null;
                  const ref = `${m.id}|${c}`;
                  return (
                    <li key={c} className="flex flex-wrap items-center justify-between gap-2 py-2">
                      <span className="text-base"><strong className="text-2xl">{n}</strong> platos {TEXTO[c].toLowerCase()}</span>
                      <SelectorEstado estado={estadoDe(j, "vajilla", ref)} alCambiar={(s) => estado(ref, s)} />
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </section>
      ) : (
        <>
          <section className="tarjeta overflow-x-auto print:break-inside-avoid">
            <div className="tarjeta-titulo"><h2>Totales por mesa</h2></div>
            <table className="tabla min-w-[40rem] text-sm">
              <thead><tr><th className="pl-3 text-left">Mesa</th>{claves.map((c) => <th key={c}>{TEXTO[c]}</th>)}<th>Total</th></tr></thead>
              <tbody>
                {porMesa.map(({ m, filas: fs }) => (
                  <tr key={m.id} className="border-b border-stone-200 text-center"><td className="py-2 pl-3 text-left font-bold">{m.nombre}</td>{claves.map((c) => <td key={c}>{suma(fs, c) || "—"}</td>)}<td className="font-bold">{fs.reduce((s, f) => s + f.platos, 0)}</td></tr>
                ))}
              </tbody>
              <tfoot><tr className="bg-bosque-50 text-center font-bold"><td className="py-2 pl-3 text-left">TOTAL</td>{claves.map((c) => <td key={c}>{tot[c]}</td>)}<td className="text-bosque-800">{tot.total}</td></tr></tfoot>
            </table>
          </section>
          {porMesa.map(({ m, filas: fs }) => (
            <section key={m.id} className="tarjeta overflow-x-auto print:break-inside-avoid">
              <div className="tarjeta-titulo"><h2>{m.nombre}</h2></div>
              <table className="tabla min-w-[32rem] text-sm">
                <thead><tr><th className="pl-3 text-left">Elaboración</th><th>Tipo de plato</th><th>Platos con margen</th></tr></thead>
                <tbody>{fs.map((f, i) => <tr key={i} className="border-b border-stone-200 text-center"><td className="py-1.5 pl-3 text-left">{f.nombre}</td><td>{TEXTO[f.clave]}</td><td className="font-bold">{f.platos}</td></tr>)}</tbody>
              </table>
            </section>
          ))}
        </>
      )}
    </div>
  );
}
