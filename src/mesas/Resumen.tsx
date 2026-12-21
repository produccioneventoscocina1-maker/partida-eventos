// MESAS 1 · Resumen general del día.
import { Link } from "react-router-dom";
import { agrupar, CATEGORIAS, comprobar, conMargen, refsHojas, totalMesa, totalesVajilla, vajilla } from "../mesasCalculo";
import { Barra, ChipEstado, estadoDe, fechaEs, horaCorta, num, Vacio, type PropsPanel } from "./comun";
import { clavesOffice } from "./Office";

export default function Resumen({ j }: PropsPanel) {
  if (!j.mesas.length) return <Vacio>No hay mesas este día.</Vacio>;
  const comensales = j.mesas.reduce((s, m) => s + totalMesa(m), 0);
  const adultos = j.mesas.reduce((s, m) => s + m.adultos, 0);
  const ninos = j.mesas.reduce((s, m) => s + m.ninos, 0);
  const grupos = agrupar(j.mesas, j.platos, j.elaboraciones);
  const porCategoria = CATEGORIAS.map((c) => {
    const g = grupos.filter((x) => x.categoria === c.valor);
    // El cóctel es uno solo por mesa (con varias referencias): se cuentan sus raciones, no la suma de referencias.
    if (c.valor === "coctel") {
      const conCoctel = j.mesas.filter((m) => j.platos.some((p) => p.mesa_id === m.id && p.categoria === "coctel"));
      return { ...c, original: conCoctel.reduce((s, m) => s + m.adultos, 0), final: conCoctel.reduce((s, m) => s + conMargen(m.adultos, totalMesa(m), "coctel").final, 0) };
    }
    return { ...c, original: g.reduce((s, x) => s + x.original, 0), final: g.reduce((s, x) => s + x.final, 0) };
  }).filter((c) => c.final > 0);
  const totalOriginal = porCategoria.reduce((s, c) => s + c.original, 0);
  const totalFinal = porCategoria.reduce((s, c) => s + c.final, 0);

  const hojas = refsHojas(j.mesas, j.platos, j.elaboraciones);
  const hojasHechas = hojas.filter((r) => estadoDe(j, "hoja", r) === "completado").length;
  const hojasProceso = hojas.filter((r) => estadoDe(j, "hoja", r) === "proceso").length;
  const logHechas = j.mesas.filter((m) => estadoDe(j, "logistica", m.id) === "completado").length;
  const logProceso = j.mesas.filter((m) => estadoDe(j, "logistica", m.id) === "proceso").length;
  const tareas = clavesOffice(j);
  const vajHechas = tareas.filter((t) => estadoDe(j, "vajilla", t) === "completado").length;
  const vajProceso = tareas.filter((t) => estadoDe(j, "vajilla", t) === "proceso").length;
  const tv = totalesVajilla(vajilla(j.mesas, j.platos, j.elaboraciones));
  const avisos = comprobar(j.mesas, j.platos, j.elaboraciones, j.recetas).filter((a) => a.gravedad !== "info");
  const pendientesManual = j.pendientes.filter((p) => !p.resuelto).length;

  const estado = (hechas: number, proceso: number, total: number) =>
    !total ? "pendiente" : hechas === total ? "completado" : hechas + proceso > 0 ? "proceso" : "pendiente";

  return (
    <div className="space-y-5">
      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Dato titulo="Mesas" valor={String(j.mesas.length)} detalle={`${fechaEs(j.fecha)}`} />
        <Dato titulo="Comensales" valor={String(comensales)} detalle={`${adultos} adultos${ninos ? ` · ${ninos} niños` : ""}`} />
        <Dato titulo="Producción prevista" valor={String(totalFinal)} detalle={`${totalOriginal} sin margen · +${totalFinal - totalOriginal} de margen`} />
        <Dato titulo="Margen aplicado" valor="50 / 20 / 15 / 10 / 5 %" detalle="Platos: hasta 10 → 50 % · 11-50 → 20 % · 51-100 → 15 % · 101-199 → 10 % · 200 o más → 5 %. Cóctel: 15 % hasta 50 · 10 % de 51 a 199 · 5 % desde 200" />
      </section>

      <section className="grid gap-3 md:grid-cols-3">
        <Estado titulo="Producción" enlace="/mesas/cocteles" hechas={hojasHechas} proceso={hojasProceso} total={hojas.length} unidad="hojas" estado={estado(hojasHechas, hojasProceso, hojas.length)} />
        <Estado titulo="Logística" enlace="/mesas/logistica" hechas={logHechas} proceso={logProceso} total={j.mesas.length} unidad="mesas" estado={estado(logHechas, logProceso, j.mesas.length)} />
        <Estado titulo="Vajilla" enlace="/mesas/office" hechas={vajHechas} proceso={vajProceso} total={tareas.length} unidad="tareas" estado={estado(vajHechas, vajProceso, tareas.length)}
          extra={`${tv.total} platos en total`} />
      </section>

      <section className="tarjeta overflow-x-auto">
        <div className="tarjeta-titulo"><h2>Mesas y margen</h2><Link to="/mesas/ordenes" className="btn btn-sm print:hidden">Ver órdenes</Link></div>
        <table className="tabla min-w-[44rem] text-sm">
          <thead><tr><th className="text-left pl-3">Mesa</th><th>Hora</th><th>Adultos</th><th>Niños</th><th>Total</th><th>Margen</th><th>Adultos con margen</th><th>Niños con margen</th><th>Total con margen</th></tr></thead>
          <tbody>
            {j.mesas.map((m) => {
              const t = totalMesa(m);
              const mg = conMargen(m.adultos, t);
              const mn = conMargen(m.ninos, t);
              const mc = conMargen(m.adultos, t, "coctel");
              return (
                <tr key={m.id} className="border-b border-stone-200 text-center">
                  <td className="py-2 pl-3 text-left font-bold"><Link to={`/mesas/ordenes?mesa=${m.id}`} className="hover:underline">{m.nombre}</Link>{m.sala && <span className="block text-xs font-normal text-stone-500">{m.sala}</span>}</td>
                  <td>{horaCorta(m.hora_inicio)}{m.hora_fin ? `–${horaCorta(m.hora_fin)}` : ""}</td>
                  <td>{m.adultos}</td><td>{m.ninos}</td><td className="font-bold">{t}</td>
                  <td><span className="chip chip-cobre">+{mg.pct} %</span>{mc.pct !== mg.pct && <span className="block text-xs text-stone-500">cóctel +{mc.pct} %</span>}</td>
                  <td>{mg.final} <span className="text-xs text-stone-500">({m.adultos} + {mg.extra})</span></td>
                  <td>{m.ninos ? <>{mn.final} <span className="text-xs text-stone-500">({m.ninos} + {mn.extra})</span></> : "—"}</td>
                  <td className="font-bold">{mg.final + mn.final} <span className="text-xs font-normal text-stone-500">(+{mg.extra + mn.extra})</span></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      <section className="tarjeta">
        <div className="tarjeta-titulo"><h2>Producción total por tipo</h2></div>
        <div className="grid gap-px bg-stone-200 sm:grid-cols-2 xl:grid-cols-4">
          {porCategoria.map((c) => (
            <div key={c.valor} className="bg-white p-4">
              <p className="text-xs font-bold uppercase tracking-wider text-stone-500">{c.plural}</p>
              <p className="mt-1 text-2xl font-bold text-bosque-800">{c.final}</p>
              <p className="text-xs text-stone-500">{c.original} + {c.final - c.original} de margen</p>
            </div>
          ))}
        </div>
      </section>

      <section className={`aviso ${avisos.length || pendientesManual ? "aviso-alerta" : "aviso-ok"}`}>
        {avisos.length || pendientesManual ? (
          <>
            <strong>{avisos.length + pendientesManual} puntos por confirmar.</strong>{" "}
            <Link to="/mesas/pendientes" className="font-bold underline">Ver pendientes y comprobaciones</Link>
          </>
        ) : "Todo comprobado: no hay pendientes."}
      </section>
      <p className="text-xs text-stone-500">Total de platos de vajilla: {num(tv.total, 0)}. Las cantidades con margen se redondean hacia arriba por mesa.</p>
    </div>
  );
}

function Dato({ titulo, valor, detalle }: { titulo: string; valor: string; detalle: string }) {
  return (
    <div className="tarjeta p-4">
      <p className="text-xs font-bold uppercase tracking-wider text-stone-500">{titulo}</p>
      <p className="mt-1 font-serif text-3xl font-bold text-bosque-800">{valor}</p>
      <p className="mt-0.5 text-xs text-stone-500">{detalle}</p>
    </div>
  );
}

function Estado({ titulo, enlace, hechas, proceso, total, unidad, estado, extra }: {
  titulo: string; enlace: string; hechas: number; proceso: number; total: number; unidad: string; estado: "pendiente" | "proceso" | "completado"; extra?: string;
}) {
  return (
    <Link to={enlace} className="tarjeta block p-4 hover:border-bosque-400">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-bold">{titulo}</h2>
        <ChipEstado estado={estado} />
      </div>
      <div className="mt-3"><Barra hecho={hechas} total={total} /></div>
      <p className="mt-2 text-sm text-stone-600">{hechas} de {total} {unidad} completadas{proceso ? ` · ${proceso} en proceso` : ""}</p>
      {extra && <p className="text-xs text-stone-500">{extra}</p>}
    </Link>
  );
}
