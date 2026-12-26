// Pestaña "Totales": una tabla por día y semana, sacada de las hojas. No hay que escribir nada.
import { fechaCorta, numero, unidadTexto } from "./coffeeReglas";
import type { Grupo } from "./totalesCoffee";

const diaCorto = (iso: string) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString("es-ES", { weekday: "short", day: "numeric" });

interface Props {
  dias: string[];
  grupos: Grupo[];
  faltan: string[]; // eventos que todavía no están sumados
  repetidos: string[]; // eventos que se sirven más de una vez
}

function Tabla({ dias, grupos }: { dias: string[]; grupos: Grupo[] }) {
  const unDia = dias.length === 1;
  return (
    <div className="tarjeta overflow-x-auto">
      <table className="tabla">
        <thead>
          <tr>
            <th scope="col" className="sticky left-0 text-left">Producto</th>
            <th scope="col" className="hidden text-left sm:table-cell">Und</th>
            {!unDia && dias.map((d) => (
              <th key={d} scope="col" title={fechaCorta(d)} className="whitespace-nowrap !px-1.5 text-right sm:!px-3">{diaCorto(d)}</th>
            ))}
            <th scope="col" className="!bg-cobre-600 !px-1.5 text-right sm:!px-3 print:!bg-white">{unDia ? diaCorto(dias[0]) : "Total"}</th>
          </tr>
        </thead>
        {grupos.map((g) => (
          <tbody key={g.nombre} className="print:break-inside-avoid">
            <tr>
              <th colSpan={dias.length + 3} scope="colgroup" className="border-b border-stone-200 !bg-bosque-50 px-3 py-1.5 text-left text-sm font-bold text-bosque-900">
                <span className="sticky left-3">{g.nombre}</span>
              </th>
            </tr>
            {g.filas.map((f) => (
              <tr key={f.nombre + f.unidad} data-total={f.nombre} className="border-b border-stone-200 last:border-0">
                <th scope="row" className="sticky left-0 bg-white px-1.5 py-2 sm:px-3 text-left font-medium">
                  {f.nombre}
                  <span className="block text-xs font-normal text-stone-500 sm:hidden print:hidden">{unidadTexto(f.unidad)}</span>
                </th>
                <td className="hidden whitespace-nowrap px-2 py-2 text-sm text-stone-600 sm:table-cell print:table-cell">{unidadTexto(f.unidad)}</td>
                {!unDia && dias.map((d) => (
                  <td key={d} className="whitespace-nowrap px-1.5 py-2 sm:px-3 text-right text-base tabular-nums sm:text-lg">
                    {f.porDia[d] ? numero(f.porDia[d]) : <span className="text-stone-500">–</span>}
                  </td>
                ))}
                <td className="whitespace-nowrap bg-stone-100 px-1.5 py-2 sm:px-3 text-right text-lg font-bold tabular-nums sm:text-xl print:bg-white">{numero(f.total)}</td>
              </tr>
            ))}
          </tbody>
        ))}
      </table>
    </div>
  );
}

export default function CoffeeTotales({ dias, grupos, faltan, repetidos }: Props) {
  return (
    <div className="space-y-4">
      {faltan.length > 0 && (
        <p role="alert" className="aviso aviso-error">
          <b>Faltan por sumar</b> (sin hoja generada): {faltan.join(" · ")}.
        </p>
      )}
      {repetidos.length > 0 && (
        <p className="aviso aviso-alerta">
          Se sirven más de una vez y aquí cuentan <b>todas las veces</b> (cada repetición es un coffee completo): {repetidos.join(" · ")}.
        </p>
      )}
      {!dias.length ? (
        <p className="vacio">
          Todavía no hay cantidades esta semana.
        </p>
      ) : (
        <Tabla dias={dias} grupos={grupos} />
      )}
    </div>
  );
}
