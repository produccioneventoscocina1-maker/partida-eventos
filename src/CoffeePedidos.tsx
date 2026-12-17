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
        <p role="alert" className="aviso aviso-error">
          <b>Faltan por sumar</b> (sin hoja generada): {faltan.join(" · ")}.
        </p>
      )}
      {porConfirmar.length > 0 && (
        <p className="aviso aviso-alerta">
          Receta por confirmar: {porConfirmar.join(", ")}.
        </p>
      )}
      {sinRecuento && pedidos.length > 0 && (
        <p className="text-sm text-stone-500">Sin recuento en Inventario: el pedido no descuenta lo que ya hay.</p>
      )}
      {!pedidos.length ? (
        <p className="vacio">
          Todavía no hay nada que pedir esta semana.
        </p>
      ) : (
        <div className="tarjeta overflow-x-auto">
          <table className="tabla">
            <thead>
              <tr>
                <th scope="col" className="text-left">Producto</th>
                <th scope="col" className="text-right">Necesitas</th>
                <th scope="col" className="!bg-cobre-600 text-right print:!bg-white">Pedir</th>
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
