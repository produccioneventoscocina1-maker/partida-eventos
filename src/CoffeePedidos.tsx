// Pestaña "Pedidos" (solo administradores): lo que hace falta en la semana y lo que hay que pedir.
import { numero, unidadTexto } from "./coffeeReglas";
import { pedidoDe, type LineaPedido } from "./totalesCoffee";

interface Props {
  pedidos: LineaPedido[];
  porConfirmar: string[];
  faltan: string[]; // eventos que todavía no están sumados
  sinRecuento: boolean;
}

export default function CoffeePedidos({ pedidos, porConfirmar, faltan, sinRecuento }: Props) {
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
      {sinRecuento && pedidos.length > 0 && (
        <p className="text-sm text-stone-500">Sin recuento en Inventario: el pedido no descuenta lo que ya hay.</p>
      )}
      {!pedidos.length ? (
        <p className="rounded-2xl border border-dashed border-stone-300 bg-white p-6 text-center text-stone-500">
          Todavía no hay nada que pedir esta semana.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white">
          <table className="w-full border-collapse">
            <thead>
              <tr className="border-b border-stone-300 text-xs uppercase tracking-wide text-stone-500">
                <th scope="col" className="px-2 py-2 text-left font-semibold sm:px-3">Producto</th>
                <th scope="col" className="px-2 py-2 text-right font-semibold sm:px-3">Necesitas</th>
                <th scope="col" className="bg-stone-100 px-2 py-2 text-right font-semibold text-stone-900 sm:px-3 print:bg-white">Pedir</th>
              </tr>
            </thead>
            <tbody>
              {pedidos.map((p) => {
                const pedir = pedidoDe(p);
                return (
                  <tr key={p.nombre + p.unidad} data-pedido={p.nombre} className="border-b border-stone-200 last:border-0">
                    <th scope="row" className="px-2 py-2.5 text-left font-medium sm:px-3">{p.nombre}</th>
                    <td className="whitespace-nowrap px-2 py-2.5 text-right tabular-nums sm:px-3">
                      {numero(p.total)} <span className="text-sm text-stone-500">{unidadTexto(p.unidad)}</span>
                    </td>
                    <td className="whitespace-nowrap bg-stone-100 px-2 py-2.5 text-right sm:px-3 print:bg-white">
                      {pedir && !pedir.cuantos ? (
                        <span className="text-sm font-semibold text-emerald-700">ya hay</span>
                      ) : pedir ? (
                        <>
                          <span className="text-xl font-semibold tabular-nums">{pedir.cuantos}</span>{" "}
                          <span className="text-sm text-stone-600">{pedir.envase}</span>
                          {pedir.sobra > 0 && (
                            <span className="block text-xs text-stone-500">sobran {numero(pedir.sobra)} {unidadTexto(p.unidad)}</span>
                          )}
                        </>
                      ) : (
                        <span className="text-sm text-stone-500">por completar</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
