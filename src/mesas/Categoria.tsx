// MESAS 3-6 · Cócteles, entrantes, platos principales y postres: qué lleva cada mesa y cuánto hay que hacer.
import { Link } from "react-router-dom";
import { agrupar, CATEGORIAS, necesidad, totalMesa, type Categoria as Cat } from "../mesasCalculo";
import { Imprimir, num, Vacio, type PropsPanel } from "./comun";

export default function Categoria({ j, categoria }: PropsPanel & { categoria: Cat }) {
  const info = CATEGORIAS.find((c) => c.valor === categoria)!;
  const grupos = agrupar(j.mesas, j.platos.filter((p) => p.categoria === categoria), j.elaboraciones);
  const total = grupos.reduce((s, g) => s + g.final, 0);
  const original = grupos.reduce((s, g) => s + g.original, 0);

  if (!grupos.length) return <Vacio>No hay {info.plural.toLowerCase()} en las mesas de este día.</Vacio>;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-stone-600">
          {categoria === "coctel"
            ? <><strong>{info.plural}:</strong> cada mesa lleva un solo cóctel con sus referencias ({grupos.length} referencias distintas en el día). Las cantidades de cada referencia llevan el margen.</>
            : <><strong>{info.plural}:</strong> {original} sin margen → <strong>{total}</strong> con margen ({grupos.length} elaboraciones).</>}
        </p>
        <Imprimir />
      </div>

      {grupos.map((g) => {
        const e = j.elaboraciones.find((x) => x.id === g.elaboracionId);
        const receta = j.recetas.find((r) => r.id === e?.receta_id);
        const nec = necesidad(g, e, receta, j.ingredientes.filter((i) => i.receta_id === receta?.id));
        return (
          <section key={g.clave} className="tarjeta overflow-x-auto print:break-inside-avoid">
            <div className="tarjeta-titulo">
              <h2>{g.nombre}</h2>
              <div className="flex flex-wrap items-center gap-2">
                {!e && <span className="chip chip-aviso">sin vincular al catálogo</span>}
                {e?.tipo_plato && <span className="chip">{e.tipo_plato}{e.temperatura === "frio" ? " frío" : e.temperatura === "caliente" ? " caliente" : ""}</span>}
                <span className="chip chip-ok">Total con margen: {g.final}</span>
              </div>
            </div>
            <table className="tabla min-w-[40rem] text-sm">
              <thead><tr><th className="pl-3 text-left">Mesa</th><th>Comensales</th><th>Pedido</th><th>% seguridad</th><th>Extra</th><th>Final</th></tr></thead>
              <tbody>
                {g.filas.map((f) => (
                  <tr key={f.plato.id} className="border-b border-stone-200 text-center">
                    <td className="py-1.5 pl-3 text-left"><Link to={`/mesas/ordenes?mesa=${f.mesa.id}`} className="font-bold hover:underline">{f.mesa.nombre}</Link>
                      {f.plato.texto !== g.nombre && <span className="block text-xs text-stone-500">{f.plato.texto}</span>}</td>
                    <td>{totalMesa(f.mesa)}</td><td>{f.margen.original}{f.plato.cantidad === null ? "" : " (elegidos)"}</td>
                    <td>{f.margen.pct} %</td><td>+{f.margen.extra}</td><td className="font-bold">{f.margen.final}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot><tr className="bg-stone-100 text-center font-bold"><td className="py-2 pl-3 text-left">Total</td><td /><td>{g.original}</td><td /><td>+{g.extra}</td><td className="text-bosque-800">{g.final}</td></tr></tfoot>
            </table>

            {(nec.componentes.length > 0 || nec.escandallo) && (
              <div className="border-t border-stone-200 p-4 text-sm">
                <p className="text-xs font-bold uppercase tracking-wider text-stone-500">Para producir</p>
                {nec.componentes.length > 0 && (
                  <ul className="mt-1 grid gap-x-6 sm:grid-cols-2">
                    {nec.componentes.map((c) => (
                      <li key={c.nombre} className="flex justify-between gap-3 border-b border-stone-100 py-1">
                        <span>{c.nombre} <span className="text-xs text-stone-500">({num(c.porPersona, 2)} {c.unidad}/pers.)</span></span>
                        <strong>{num(c.total, 0)} {c.unidad}</strong>
                      </li>
                    ))}
                  </ul>
                )}
                {nec.gramos !== null && <p className="mt-2">Ración {e?.racion} g × {nec.equivalentes} = <strong>{num(nec.gramos, 0)} g</strong> de {g.nombre.toLowerCase()}. <Link to="/mesas/recetas" className="font-bold text-bosque-700 underline print:hidden">Ver receta</Link></p>}
                {nec.escandallo && (
                  <div className="mt-3">
                    <p className="text-sm">Receta «{receta?.nombre}»: <strong>{nec.escandallo.objetivo}</strong> ({nec.equivalentes} raciones con margen).</p>
                    <ul className="mt-1 grid gap-x-6 sm:grid-cols-2">
                      {nec.escandallo.lineas.map((l) => (
                        <li key={l.nombre} className="flex justify-between gap-3 border-b border-stone-100 py-1">
                          <span>{l.nombre}{l.nota && <span className="text-xs text-stone-500"> ({l.nota})</span>}</span>
                          <strong>{l.practico === null ? "al gusto" : `${num(l.practico, 0)} ${l.unidad}`}</strong>
                        </li>
                      ))}
                    </ul>
                    <Link to="/mesas/recetas" className="mt-1 inline-block text-xs font-bold text-bosque-700 underline print:hidden">Ver receta completa</Link>
                  </div>
                )}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
