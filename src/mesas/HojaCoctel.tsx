// MESAS 7 · Hoja de producción del cóctel de bienvenida, con el mismo formato que las hojas
// «Menú de Navidad 2026 I / II / III» del proyecto: referencias en filas, columnas GRS y UND,
// un bloque PAX / TOTAL por mesa (hasta 4 por hoja) y TOTAL general. Se imprime y se baja a Excel.
import { menusCoctel, type Mesa } from "../mesasCalculo";
import { guardarEstado } from "../mesasDatos";
import { libroXlsxEstilado } from "../mesasExcel";
import { filasDeHoja, hojasExcelCoctel, POR_HOJA, redondea, trocear, type FilaHoja } from "../mesasHojaCoctel";
import { descargar, estadoDe, fechaEs, Imprimir, SelectorEstado, Vacio, type PropsPanel } from "./comun";

const fmt = (n: number | null) => (n === null ? "" : redondea(n).toLocaleString("es-ES"));
export default function HojaCoctel({ j, usuario, recargar, fallo }: PropsPanel) {
  const menus = menusCoctel(j.mesas, j.platos, j.elaboraciones);
  if (!menus.length) return <Vacio>Ninguna mesa de este día lleva cóctel de bienvenida.</Vacio>;
  const fechaTxt = fechaEs(j.fecha);
  const exportar = async () => descargar(await libroXlsxEstilado(hojasExcelCoctel(menus, fechaTxt)), `Cóctel de bienvenida mesas ${fechaTxt.replaceAll("/", "-")}.xlsx`);

  return (
    <section className="space-y-4" aria-label="Hoja de producción del cóctel de bienvenida">
      <div className="flex flex-wrap items-end justify-between gap-2 print:hidden">
        <div>
          <p className="sobretitulo">Cóctel de bienvenida · {fechaTxt}</p>
          <h2 className="font-serif text-2xl font-bold text-bosque-900">Hoja de producción del cóctel</h2>
          <p className="text-sm text-stone-600">Mismo formato que las hojas «Menú de Navidad». Los PAX llevan el margen de seguridad; los totales se calculan solos.</p>
        </div>
        <div className="flex gap-2"><button className="btn" onClick={exportar}>Descargar Excel del cóctel</button><Imprimir /></div>
      </div>
      {menus.map((menu) => {
        const estado = estadoDe(j, "hoja", menu.clave);
        return trocear(menu.mesas).map((mesas, pagina) => {
          const filas = filasDeHoja(menu, mesas);
          const usados = mesas.length;
          const grupos: { titulo: string; filas: FilaHoja[] }[] = [];
          for (const f of filas) { const g = grupos.find((x) => x.titulo === f.grupo); if (g) g.filas.push(f); else grupos.push({ titulo: f.grupo, filas: [f] }); }
          return (
            <article key={`${menu.clave}-${pagina}`} className="tarjeta break-after-page overflow-hidden print:break-inside-avoid print:border-0 print:shadow-none">
              <header className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 bg-bosque-50 p-3 print:bg-white">
                <div>
                  <p className="sobretitulo">{menu.menu ?? "Cóctel de bienvenida"}{menu.mesas.length > POR_HOJA ? ` · hoja ${pagina + 1}` : ""}</p>
                  <p className="text-sm text-stone-600">{mesas.map((m) => m.nombre).join(" · ")}</p>
                </div>
                {pagina === 0 && <SelectorEstado estado={estado} alCambiar={(s) => guardarEstado(j.fecha, "hoja", menu.clave, s, usuario).then(recargar).catch(fallo)} />}
              </header>
              <div className="overflow-x-auto p-3">
                <table className="w-full min-w-[640px] border-collapse border border-stone-700 text-sm">
                  <thead>
                    <tr className="bg-white">
                      <th colSpan={4} className="border border-stone-500 px-2 py-1 text-center font-bold">SEMANA</th>
                      {mesas.map((m) => <th key={m.id} colSpan={2} className="border border-stone-500 px-1 py-1 text-center text-xs font-bold">{fechaTxt}</th>)}
                      <th rowSpan={3} className="border border-stone-500 px-2 text-center text-lg font-normal">TOTAL</th>
                    </tr>
                    <tr>
                      <th colSpan={4} className="border border-stone-500 px-2 py-1 text-center font-bold">Evento</th>
                      {mesas.map((m) => <th key={m.id} colSpan={2} className="border border-stone-500 px-1 text-center text-[11px] font-bold leading-tight">{m.nombre}</th>)}
                    </tr>
                    <tr>
                      <th colSpan={2} className="border border-stone-500 px-2 py-1 text-center font-bold">Cóctel de bienvenida</th>
                      <th className="w-16 border border-stone-500 px-1 text-center font-bold">GRS</th>
                      <th className="w-16 border border-stone-500 px-1 text-center font-bold">UND</th>
                      {mesas.map((m) => <PaxTotal key={m.id} />)}
                    </tr>
                  </thead>
                  <tbody>
                    {grupos.map((g) => g.filas.map((f, i) => {
                      const cant = f.gr ?? f.ud ?? 0;
                      const unico = g.filas.length === 1;
                      return (
                        <tr key={`${g.titulo}-${i}`}>
                          {unico
                            ? <td colSpan={2} className="border border-stone-500 px-2 py-1 font-bold">{f.nombre}{f.nota && <span className="block text-xs font-normal text-amber-800">{f.nota}</span>}</td>
                            : <>
                              {i === 0 && <th rowSpan={g.filas.length} className="w-24 border border-stone-500 px-1 text-center align-middle text-xs font-bold">{g.titulo}</th>}
                              <td className="border border-stone-500 px-2 py-1">{f.nombre}{f.nota && <span className="block text-xs text-amber-800">{f.nota}</span>}</td>
                            </>}
                          <td className="border border-stone-500 px-1 text-center">{fmt(f.gr)}</td>
                          <td className="border border-stone-500 px-1 text-center">{fmt(f.ud)}</td>
                          {mesas.map((m, k) => (
                            <PaxTotalCeldas key={m.id} pax={f.pax[k]} total={(f.pax[k] ?? 0) * cant} />
                          ))}
                          <td className="border border-stone-500 px-1 text-center font-bold">{fmt(f.pax.reduce<number>((s, p) => s + (p ?? 0) * cant, 0))}</td>
                        </tr>
                      );
                    }))}
                  </tbody>
                  <tfoot className="text-xs">
                    {([
                      ["Comensales originales (pedido del cóctel)", (m: Mesa) => String(menu.referencias.find((r) => r.pax.has(m.id))?.pax.get(m.id)?.original ?? "")],
                      ["% de seguridad", (m: Mesa) => `${menu.referencias.find((r) => r.pax.has(m.id))?.pax.get(m.id)?.pct ?? ""} %`],
                      ["Extra por seguridad", (m: Mesa) => `+${menu.referencias.find((r) => r.pax.has(m.id))?.pax.get(m.id)?.extra ?? ""}`],
                      ["PAX final (con margen)", (m: Mesa) => String(menu.referencias.find((r) => r.pax.has(m.id))?.pax.get(m.id)?.final ?? "")],
                    ] as [string, (m: Mesa) => string][]).map(([t, v], i) => (
                      <tr key={t} className={i === 3 ? "font-bold" : ""}>
                        <td colSpan={4} className="border border-stone-500 px-2 py-1">{t}</td>
                        {mesas.map((m) => <td key={m.id} colSpan={2} className="border border-stone-500 px-1 text-center">{v(m)}</td>)}
                        <td className="border border-stone-500" />
                      </tr>
                    ))}
                  </tfoot>
                </table>
                {usados < POR_HOJA && <p className="mt-1 text-xs text-stone-500 print:hidden">En el Excel quedan libres {POR_HOJA - usados} bloques PAX / TOTAL por si hay que añadir otra mesa.</p>}
              </div>
            </article>
          );
        });
      })}
    </section>
  );
}

function PaxTotal() {
  return <><th className="w-12 border border-stone-500 px-1 text-center font-bold">PAX</th><th className="w-16 border border-stone-500 px-1 text-center font-bold">TOTAL</th></>;
}
function PaxTotalCeldas({ pax, total }: { pax: number | null; total: number }) {
  return <><td className="border border-stone-500 px-1 text-center">{fmt(pax)}</td><td className="border border-stone-500 px-1 text-center">{fmt(total)}</td></>;
}
