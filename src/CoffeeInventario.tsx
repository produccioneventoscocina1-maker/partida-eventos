// Pestaña "Inventario" (solo administradores): lo que hay en el almacén, en la misma unidad en que se pide.
import { unidadTexto, type Unidad } from "./coffeeReglas";
import { claveStock, recuentoReciente, type Existencia, type Formato, type ProductoPedido } from "./totalesCoffee";

interface Props {
  productos: ProductoPedido[];
  formatos: Formato[];
  existencias: Existencia[];
  alGuardar: (cambio: Partial<Existencia> & { producto: string; unidad: Unidad }) => void;
}

const redondear = (n: number) => Math.round(n * 100) / 100;

export default function CoffeeInventario({ productos, formatos, existencias, alGuardar }: Props) {
  const stock = new Map(existencias.map((e) => [claveStock(e.producto, e.unidad), e]));

  return (
    <div className="space-y-3">
      <p className="text-sm text-stone-500">
        Anota lo que hay antes de pedir: Pedidos lo descuenta durante 7 días. «Mínimo» es lo que quieres tener siempre.
      </p>
      <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white">
        <table className="w-full border-collapse">
          <thead>
            <tr className="border-b border-stone-300 text-xs uppercase tracking-wide text-stone-500">
              <th scope="col" className="px-2 py-2 text-left font-semibold sm:px-3">Producto</th>
              <th scope="col" className="px-1 py-2 text-right font-semibold sm:px-3">Hay</th>
              <th scope="col" className="px-2 py-2 text-right font-semibold sm:px-3">Mínimo</th>
            </tr>
          </thead>
          <tbody>
            {productos.map((p) => {
              const e = stock.get(claveStock(p.nombre, p.unidad));
              const formato = formatos.find((f) => f.producto === p.nombre.toLowerCase());
              const factor = formato ? Number(formato.rinde) : 1;
              const en = formato ? `${formato.presentacion}s` : unidadTexto(p.unidad);
              const texto = (v: number | null | undefined) => (v == null ? "" : String(redondear(Number(v) / factor)).replace(".", ","));
              const fresco = recuentoReciente(e);
              const clave = { producto: p.nombre.toLowerCase(), unidad: p.unidad };

              // Casilla: se guarda al salir; vacía = sin dato.
              const casilla = (etiqueta: string, actual: number | null, guardar: (v: number | null) => void) => (
                <input
                  key={texto(actual)} type="text" inputMode="decimal" defaultValue={texto(actual)} placeholder="—"
                  aria-label={`${etiqueta} de ${p.nombre} en ${en}`}
                  onKeyDown={(ev) => ev.key === "Enter" && ev.currentTarget.blur()}
                  onBlur={(ev) => {
                    const t = ev.target.value.trim().replace(",", ".");
                    if (t === texto(actual).replace(",", ".")) return;
                    const n = Number(t);
                    if (t !== "" && !(n >= 0)) { ev.target.value = texto(actual); return; }
                    guardar(t === "" ? null : n * factor);
                  }}
                  className="min-h-11 w-16 rounded-lg border border-stone-300 bg-white px-2 text-right tabular-nums sm:w-20"
                />
              );

              return (
                <tr key={claveStock(p.nombre, p.unidad)} data-inventario={p.nombre} className="border-b border-stone-200 last:border-0">
                  <th scope="row" className="px-2 py-2 text-left font-medium sm:px-3">
                    {p.nombre}
                    <span className="block text-xs font-normal text-stone-500">
                      en {en}
                      {!fresco && e?.hay != null && ` · antes ${texto(e.hay)}`}
                    </span>
                  </th>
                  <td className="px-1 py-2 text-right sm:px-3">
                    {casilla("Hay", fresco ? Number(e!.hay) : null, (hay) =>
                      alGuardar({ ...clave, hay, contado_at: hay == null ? null : new Date().toISOString() }))}
                  </td>
                  <td className="px-2 py-2 text-right sm:px-3">
                    {casilla("Mínimo", e?.minimo == null ? null : Number(e.minimo), (minimo) => alGuardar({ ...clave, minimo }))}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
