// Pestaña "Totales": una tabla por día y semana, sacada de las hojas. No hay que escribir nada.
import { fechaCorta, numero, unidadTexto } from "./coffeeReglas";
import type { FilaTotal, Grupo } from "./totalesCoffee";

const diaCorto = (iso: string) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString("es-ES", { weekday: "short", day: "numeric" });

interface Props {
  dias: string[];
  grupos: Grupo[];
  pedir: FilaTotal[];
  porConfirmar: string[];
  faltan: string[]; // eventos que todavía no están sumados
  repetidos: string[]; // eventos que se sirven más de una vez
  esAdmin: boolean; // lo de pedir es solo para administradores
}

function Tabla({ dias, grupos }: { dias: string[]; grupos: Grupo[] }) {
  const unDia = dias.length === 1;
  return (
    <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white">
      <table className="w-full border-collapse">
        <thead>
          <tr className="border-b border-stone-300 text-xs uppercase tracking-wide text-stone-500">
            <th scope="col" className="sticky left-0 bg-white px-1.5 py-2 sm:px-3 text-left font-semibold">Producto</th>
            <th scope="col" className="px-1 py-2 sm:px-2 text-left font-semibold">Und</th>
            {!unDia && dias.map((d) => (
              <th key={d} scope="col" title={fechaCorta(d)} className="whitespace-nowrap px-1.5 py-2 sm:px-3 text-right font-semibold">{diaCorto(d)}</th>
            ))}
            <th scope="col" className="bg-stone-100 px-1.5 py-2 sm:px-3 text-right font-semibold text-stone-900 print:bg-white">{unDia ? diaCorto(dias[0]) : "Total"}</th>
          </tr>
        </thead>
        {grupos.map((g) => (
          <tbody key={g.nombre} className="print:break-inside-avoid">
            <tr>
              <th colSpan={dias.length + 3} scope="colgroup" className="border-b border-stone-200 bg-stone-50 px-3 py-1 text-left text-sm font-semibold">
                <span className="sticky left-3">{g.nombre}</span>
              </th>
            </tr>
            {g.filas.map((f) => (
              <tr key={f.nombre + f.unidad} data-total={f.nombre} className="border-b border-stone-200 last:border-0">
                <th scope="row" className="sticky left-0 bg-white px-1.5 py-2 sm:px-3 text-left font-medium">
                  {f.nombre}
                </th>
                <td className="whitespace-nowrap px-1 py-2 sm:px-2 text-sm text-stone-600">{unidadTexto(f.unidad)}</td>
                {!unDia && dias.map((d) => (
                  <td key={d} className="whitespace-nowrap px-1.5 py-2 sm:px-3 text-right text-base tabular-nums sm:text-lg">
                    {f.porDia[d] ? numero(f.porDia[d]) : <span className="text-stone-300">–</span>}
                  </td>
                ))}
                <td className="whitespace-nowrap bg-stone-100 px-1.5 py-2 sm:px-3 text-right text-lg font-semibold tabular-nums sm:text-xl print:bg-white">{numero(f.total)}</td>
              </tr>
            ))}
          </tbody>
        ))}
      </table>
    </div>
  );
}

export default function CoffeeTotales({ dias, grupos, pedir, porConfirmar, faltan, repetidos, esAdmin }: Props) {
  return (
    <div className="space-y-4">
      {faltan.length > 0 && (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
          <b>Faltan por sumar</b> (sin hoja generada): {faltan.join(" · ")}.
        </p>
      )}
      {repetidos.length > 0 && (
        <p className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          Se sirven más de una vez y aquí cuentan <b>una sola</b>: {repetidos.join(" · ")}.
        </p>
      )}
      {!dias.length ? (
        <p className="rounded-2xl border border-dashed border-stone-300 bg-white p-6 text-center text-stone-500">
          Todavía no hay cantidades esta semana.
        </p>
      ) : (
        <>
          <Tabla dias={dias} grupos={grupos} />
          {esAdmin && pedir.length > 0 && (
            <section className="space-y-2">
              <h2 className="text-lg font-semibold">Ingredientes para pedir</h2>
              <p className="text-sm text-stone-500">
                Salen de las recetas. Son cantidades limpias: no incluyen lo que se pierde al pelar o cortar.
                {porConfirmar.length > 0 && ` Receta por confirmar: ${porConfirmar.join(", ")}.`}
              </p>
              <Tabla dias={dias} grupos={[{ nombre: "De las recetas", filas: pedir }]} />
            </section>
          )}
        </>
      )}
    </div>
  );
}
