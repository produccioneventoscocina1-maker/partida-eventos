// Pestaña "Pedidos" (solo administradores): lo que hace falta en la semana y cuántas cajas pedir.
import { numero, unidadTexto } from "./coffeeReglas";
import { cajasDe, type Formato, type LineaPedido } from "./totalesCoffee";

interface Props {
  pedidos: LineaPedido[];
  porConfirmar: string[];
  faltan: string[]; // eventos que todavía no están sumados
  alGuardar: (producto: string, rinde: number | null, anterior?: Formato) => void;
}

export default function CoffeePedidos({ pedidos, porConfirmar, faltan, alGuardar }: Props) {
  return (
    <div className="space-y-3">
      {faltan.length > 0 && (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
          <b>Faltan por sumar</b> (sin hoja generada): {faltan.join(" · ")}.
        </p>
      )}
      {porConfirmar.length > 0 && (
        <p className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          Receta por confirmar: {porConfirmar.join(", ")}.
        </p>
      )}
      {!pedidos.length ? (
        <p className="rounded-2xl border border-dashed border-stone-300 bg-white p-6 text-center text-stone-500">
          Todavía no hay nada que pedir esta semana.
        </p>
      ) : (
        <>
          <p className="text-sm text-stone-500">
            Pedido de toda la semana. En «Por caja» puedes escribir o cambiar cuánto te rinde cada caja.
          </p>
          <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white">
            <table className="w-full border-collapse">
              <thead>
                <tr className="border-b border-stone-300 text-xs uppercase tracking-wide text-stone-500">
                  <th scope="col" className="px-1 py-2 text-left font-semibold sm:px-3">Producto</th>
                  <th scope="col" className="px-1 py-2 text-right font-semibold sm:px-3">Necesitas</th>
                  <th scope="col" className="px-1 py-2 text-right font-semibold sm:px-3">Por caja</th>
                  <th scope="col" className="bg-stone-100 px-1 py-2 text-right font-semibold text-stone-900 sm:px-3 print:bg-white">Pedir</th>
                </tr>
              </thead>
              <tbody>
                {pedidos.map((p) => {
                  const c = cajasDe(p);
                  return (
                    <tr key={p.nombre + p.unidad} data-pedido={p.nombre} className="border-b border-stone-200 last:border-0">
                      <th scope="row" className="px-1 py-2 text-left text-sm font-medium sm:px-3 sm:text-base">
                        {p.nombre}
                        {p.formato?.trae && <span className="hidden text-xs font-normal text-stone-500 sm:block print:block">La caja trae {p.formato.trae}</span>}
                      </th>
                      <td className="whitespace-nowrap px-1 py-2 text-right text-sm tabular-nums sm:px-3 sm:text-base">
                        {numero(p.total)} <span className="text-sm text-stone-500">{unidadTexto(p.unidad)}</span>
                      </td>
                      <td className="px-1 py-2 text-right sm:px-3">
                        <input
                          key={p.formato?.rinde ?? ""} type="number" min={1} inputMode="numeric"
                          aria-label={`Cuánto sale por caja de ${p.nombre}`}
                          defaultValue={p.formato ? Number(p.formato.rinde) : ""} placeholder="—"
                          onBlur={(e) => {
                            const v = Number(e.target.value) > 0 ? Number(e.target.value) : null;
                            if (v !== (p.formato ? Number(p.formato.rinde) : null)) alGuardar(p.nombre, v, p.formato);
                          }}
                          onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
                          className="min-h-11 w-14 rounded-lg border border-stone-300 bg-white px-1 sm:w-20 sm:px-2 text-right tabular-nums print:border-0"
                        />
                      </td>
                      <td className="whitespace-nowrap bg-stone-100 px-1 py-2 text-right sm:px-3 print:bg-white">
                        {c ? (
                          <>
                            <span className="text-xl font-semibold tabular-nums">{c.cajas}</span>{" "}
                            <span className="text-sm text-stone-600">{c.cajas === 1 ? "caja" : "cajas"}</span>
                            {c.sobra > 0 && (
                              <span className="block text-xs text-stone-500">sobran {numero(c.sobra)} {unidadTexto(p.unidad)}</span>
                            )}
                          </>
                        ) : (
                          <span className="text-sm text-stone-500">sin caja</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
