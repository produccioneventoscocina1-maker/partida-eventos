// MESAS 2 · Órdenes de producción: lista de mesas y ficha individual de cada una.
import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { confirmar } from "../confirmar";
import { CATEGORIAS, conMargen, margenCoctelPct, pedidoPlato, resumenCategoria, totalMesa, tramoMargen, type Categoria, type Mesa, type Plato } from "../mesasCalculo";
import { actualizar, borrar, crearMesaDeOrden, insertar, ordenesDelDia, type CandidatoOrden } from "../mesasDatos";
import { buscarElaboracion } from "../mesasInterpretar";
import { Campo, horaCorta, Imprimir, TextoGuardado, Vacio, type PropsPanel } from "./comun";

export default function Ordenes(p: PropsPanel) {
  const [q, setQ] = useSearchParams();
  const id = q.get("mesa");
  const mesa = p.j.mesas.find((m) => m.id === id);
  if (mesa) return <Ficha {...p} mesa={mesa} volver={() => setQ({})} />;
  return <Lista {...p} abrir={(m) => setQ({ mesa: m })} />;
}

function Lista({ j, esAdmin, recargar, fallo, abrir }: PropsPanel & { abrir: (id: string) => void }) {
  const [candidatos, setCandidatos] = useState<CandidatoOrden[] | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const buscar = async () => {
    try { setCandidatos(await ordenesDelDia(j.fecha, new Set(j.mesas.map((m) => m.servicio_id).filter(Boolean) as string[]))); } catch (e) { fallo(e); }
  };
  const traer = async (c: CandidatoOrden) => {
    setOcupado(true);
    try { await crearMesaDeOrden(j.fecha, c, j.elaboraciones); setCandidatos((x) => x && x.filter((y) => y.clave !== c.clave)); await recargar(); } catch (e) { fallo(e); }
    setOcupado(false);
  };
  const nueva = async () => {
    try {
      const [m] = await insertar<Mesa>("mesas", { fecha: j.fecha, nombre: `Mesa ${j.mesas.length + 1}`, adultos: 0, ninos: 0 });
      await recargar();
      abrir(m.id);
    } catch (e) { fallo(e); }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <p className="text-sm text-stone-600">Cada mesa tiene su ficha con cóctel, entrantes, principales, postres y observaciones.</p>
        <div className="flex flex-wrap gap-2">
          {esAdmin && <button className="btn" onClick={buscar}>Traer de las órdenes de servicio</button>}
          {esAdmin && <button className="btn btn-primario" onClick={nueva}>+ Nueva mesa</button>}
          <Imprimir />
        </div>
      </div>

      {candidatos && (
        <section className="tarjeta p-4 print:hidden">
          <h2 className="text-lg font-bold">Órdenes de servicio del día que aún no son mesa</h2>
          {!candidatos.length ? (
            <p className="mt-2 text-sm text-stone-500">No hay más servicios este día en la aplicación (los coffees no se incluyen). Si la orden es un PDF escaneado como imagen, la aplicación no puede leerla: crea la mesa a mano con «Nueva mesa».</p>
          ) : (
            <ul className="mt-3 divide-y divide-stone-200">
              {candidatos.map((c) => (
                <li key={c.clave} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span className="text-sm"><strong>{c.nombre}</strong> · {c.sala ?? "sin sala"} · {horaCorta(c.horaInicio)} · {c.adultos} adultos{c.ninos ? ` + ${c.ninos} niños` : ""}</span>
                  <button className="btn btn-sm btn-primario" disabled={ocupado} onClick={() => traer(c)}>Añadir como mesa</button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {!j.mesas.length ? <Vacio>Este día no tiene mesas.</Vacio> : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {j.mesas.map((m) => {
            const t = totalMesa(m);
            const mg = conMargen(t, t);
            const sin = j.platos.filter((x) => x.mesa_id === m.id && !x.elaboracion_id).length;
            return (
              <button key={m.id} onClick={() => abrir(m.id)} className="tarjeta p-4 text-left hover:border-bosque-400 print:break-inside-avoid">
                <div className="flex items-start justify-between gap-2">
                  <h2 className="text-lg font-bold leading-snug">{m.nombre}</h2>
                  <span className="chip chip-cobre">+{mg.pct} %</span>
                </div>
                <p className="text-sm text-stone-500">{[m.sala, horaCorta(m.hora_inicio) && `${horaCorta(m.hora_inicio)}${m.hora_fin ? `–${horaCorta(m.hora_fin)}` : ""}`].filter(Boolean).join(" · ")}</p>
                <p className="mt-2 text-2xl font-bold text-bosque-800">{t} <span className="text-sm font-normal text-stone-500">comensales ({m.adultos} + {m.ninos} niños)</span></p>
                <div className="mt-2 flex flex-wrap gap-1.5 text-xs">
                  {CATEGORIAS.map((c) => {
                    const n = j.platos.filter((x) => x.mesa_id === m.id && x.categoria === c.valor).length;
                    return n ? <span key={c.valor} className="chip">{resumenCategoria(c.valor, n)}</span> : null;
                  })}
                  {sin > 0 && <span className="chip chip-aviso">{sin} sin vincular</span>}
                </div>
                {m.intolerancias && <p className="mt-2 text-xs text-red-800">⚠ Alergias o dietas: {m.intolerancias.slice(0, 90)}{m.intolerancias.length > 90 ? "…" : ""}</p>}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

function Ficha({ j, esAdmin, recargar, fallo, mesa, volver }: PropsPanel & { mesa: Mesa; volver: () => void }) {
  const total = totalMesa(mesa);
  const mg = conMargen(total, total);
  const guardar = (campo: string, v: unknown) => actualizar("mesas", mesa.id, { [campo]: v }).then(recargar).catch(fallo);
  const entero = (v: string) => Math.max(0, Math.floor(Number(v.replace(",", ".")) || 0));
  const anadir = async (categoria: Categoria) => {
    try {
      const orden = Math.max(-1, ...j.platos.filter((x) => x.mesa_id === mesa.id).map((x) => x.orden)) + 1;
      await insertar("mesa_platos", { mesa_id: mesa.id, categoria, texto: "Nuevo plato", cantidad: null, orden });
      await recargar();
    } catch (e) { fallo(e); }
  };
  const eliminar = async () => {
    if (!(await confirmar({ titulo: `¿Eliminar la mesa «${mesa.nombre}»?`, texto: "Se borran también sus platos y su logística. No se puede deshacer.", boton: "Eliminar", peligro: true }))) return;
    try { await borrar("mesas", mesa.id); volver(); await recargar(); } catch (e) { fallo(e); }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <button className="btn btn-sm" onClick={volver}>← Todas las mesas</button>
        <div className="flex gap-2">
          <Imprimir texto="Imprimir resumen de la mesa" />
          {esAdmin && <button className="btn btn-sm btn-peligro" onClick={eliminar}>Eliminar mesa</button>}
        </div>
      </div>

      <section className="tarjeta p-4">
        <h2 className="font-serif text-2xl font-bold text-bosque-900">{mesa.nombre}</h2>
        {esAdmin ? (
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4 print:hidden">
            <Campo etiqueta="Nombre"><TextoGuardado valor={mesa.nombre} alGuardar={(v) => v.trim() && guardar("nombre", v.trim())} /></Campo>
            <Campo etiqueta="Sala"><TextoGuardado valor={mesa.sala} alGuardar={(v) => guardar("sala", v.trim() || null)} /></Campo>
            <Campo etiqueta="Hora de inicio"><TextoGuardado tipo="time" valor={mesa.hora_inicio?.slice(0, 5) ?? ""} alGuardar={(v) => guardar("hora_inicio", v || null)} /></Campo>
            <Campo etiqueta="Hora de fin"><TextoGuardado tipo="time" valor={mesa.hora_fin?.slice(0, 5) ?? ""} alGuardar={(v) => guardar("hora_fin", v || null)} /></Campo>
            <Campo etiqueta="Adultos"><TextoGuardado tipo="number" valor={mesa.adultos} alGuardar={(v) => guardar("adultos", entero(v))} /></Campo>
            <Campo etiqueta="Niños"><TextoGuardado tipo="number" valor={mesa.ninos} alGuardar={(v) => guardar("ninos", entero(v))} /></Campo>
            <Campo etiqueta="Comensales según la orden"><TextoGuardado tipo="number" valor={mesa.comensales_orden} alGuardar={(v) => guardar("comensales_orden", v.trim() === "" ? null : entero(v))} /></Campo>
            <Campo etiqueta="Contrato"><TextoGuardado valor={mesa.contrato} alGuardar={(v) => guardar("contrato", v.trim() || null)} /></Campo>
            <Campo etiqueta="Menú (hoja del cóctel)"><TextoGuardado valor={mesa.menu} placeholder="Menú de Navidad 2026 I" alGuardar={(v) => guardar("menu", v.trim() || null)} /></Campo>
          </div>
        ) : null}
        <p className={`mt-1 text-sm text-stone-600 ${esAdmin ? "hidden print:block" : ""}`}>
          {[mesa.sala, horaCorta(mesa.hora_inicio) && `${horaCorta(mesa.hora_inicio)}${mesa.hora_fin ? `–${horaCorta(mesa.hora_fin)}` : ""}`, mesa.contrato && `contrato ${mesa.contrato}`].filter(Boolean).join(" · ")}
        </p>

        <dl className="mt-4 grid grid-cols-2 gap-px overflow-hidden rounded-xl bg-stone-200 text-center sm:grid-cols-5">
          <Cifra t="Comensales originales" v={`${mg.original}`} d={`${mesa.adultos} adultos + ${mesa.ninos} niños`} />
          <Cifra t="% de seguridad" v={`${mg.pct} %`} d={`${tramoMargen(total)} (cóctel: ${margenCoctelPct(total)} %)`} />
          <Cifra t="Cantidad extra" v={`+${mg.extra}`} d="redondeo hacia arriba" />
          <Cifra t="Cantidad final" v={`${mg.final}`} d="con margen" fuerte />
          <Cifra t="Según la orden" v={mesa.comensales_orden === null ? "—" : String(mesa.comensales_orden)} d={mesa.comensales_orden !== null && mesa.comensales_orden !== total ? "no coincide" : ""} aviso={mesa.comensales_orden !== null && mesa.comensales_orden !== total} />
        </dl>
      </section>

      {CATEGORIAS.map((c) => {
        const lista = j.platos.filter((x) => x.mesa_id === mesa.id && x.categoria === c.valor).sort((a, b) => a.orden - b.orden);
        if (!lista.length && !esAdmin) return null;
        return (
          <section key={c.valor} className="tarjeta overflow-x-auto print:break-inside-avoid">
            <div className="tarjeta-titulo">
              <h2>{c.valor === "coctel" ? `Cóctel de bienvenida · ${lista.length} ${lista.length === 1 ? "referencia" : "referencias"}` : c.plural}</h2>
              {esAdmin && <button className="btn btn-sm print:hidden" onClick={() => anadir(c.valor)}>+ Añadir</button>}
            </div>
            {!lista.length ? <p className="p-4 text-sm text-stone-500">Sin platos.</p> : (
              <table className="tabla min-w-[48rem] text-sm">
                <thead><tr><th className="pl-3 text-left">Plato</th><th>Pedido</th><th>Original</th><th>%</th><th>Extra</th><th>Final</th>{esAdmin && <th className="print:hidden" />}</tr></thead>
                <tbody>
                  {lista.map((pl) => <FilaPlato key={pl.id} pl={pl} mesa={mesa} j={j} esAdmin={esAdmin} recargar={recargar} fallo={fallo} />)}
                </tbody>
              </table>
            )}
          </section>
        );
      })}

      <section className="tarjeta p-4 print:break-inside-avoid">
        <h2 className="text-lg font-bold">Observaciones y alergias</h2>
        <Campo etiqueta="Alergias, intolerancias y dietas" className="mt-2">
          <TextoGuardado multilinea disabled={!esAdmin} valor={mesa.intolerancias} alGuardar={(v) => guardar("intolerancias", v.trim() || null)} />
        </Campo>
        <Campo etiqueta="Observaciones especiales" className="mt-3">
          <TextoGuardado multilinea disabled={!esAdmin} valor={mesa.observaciones} alGuardar={(v) => guardar("observaciones", v.trim() || null)} />
        </Campo>
      </section>
      <p className="text-xs text-stone-500 print:hidden">Volver a <Link to="/mesas/resumen" className="underline">Resumen</Link>.</p>
    </div>
  );
}

function Cifra({ t, v, d, fuerte, aviso }: { t: string; v: string; d: string; fuerte?: boolean; aviso?: boolean }) {
  return (
    <div className={`p-3 ${fuerte ? "bg-bosque-50" : aviso ? "bg-amber-50" : "bg-white"}`}>
      <dt className="text-xs font-bold uppercase tracking-wider text-stone-500">{t}</dt>
      <dd className={`font-serif text-2xl font-bold ${fuerte ? "text-bosque-800" : aviso ? "text-amber-800" : ""}`}>{v}</dd>
      <dd className="text-xs text-stone-500">{d}</dd>
    </div>
  );
}

function FilaPlato({ pl, mesa, j, esAdmin, recargar, fallo }: { pl: Plato; mesa: Mesa; j: PropsPanel["j"]; esAdmin: boolean; recargar: () => Promise<void>; fallo: (e: unknown) => void }) {
  const pedido = pedidoPlato(pl, mesa);
  const mg = conMargen(pedido, totalMesa(mesa), pl.categoria);
  const e = j.elaboraciones.find((x) => x.id === pl.elaboracion_id);
  const guardar = (cambio: Record<string, unknown>) => actualizar("mesa_platos", pl.id, cambio).then(recargar).catch(fallo);
  const opciones = j.elaboraciones.filter((x) => x.categoria === pl.categoria);
  return (
    <tr className="border-b border-stone-200 text-center align-top">
      <td className="py-2 pl-3 text-left">
        {esAdmin ? (
          <div className="space-y-1 print:hidden">
            <TextoGuardado valor={pl.texto} alGuardar={(v) => {
              const t = v.trim();
              if (!t) return;
              const auto = pl.elaboracion_id ? null : buscarElaboracion(t, pl.categoria, j.elaboraciones);
              return guardar({ texto: t, ...(auto ? { elaboracion_id: auto.id } : {}) });
            }} />
            <select className="campo !min-h-9 text-sm" aria-label="Elaboración del catálogo" value={pl.elaboracion_id ?? ""} onChange={(ev) => guardar({ elaboracion_id: ev.target.value || null })}>
              <option value="">— sin vincular al catálogo —</option>
              {opciones.map((o) => <option key={o.id} value={o.id}>{o.nombre}</option>)}
            </select>
          </div>
        ) : null}
        <div className={esAdmin ? "hidden print:block" : ""}>
          <p className="font-bold">{pl.texto}</p>
          {e && e.nombre !== pl.texto && <p className="text-xs text-stone-500">{e.nombre}</p>}
          {!e && <p className="text-xs text-amber-800">Sin vincular al catálogo</p>}
        </div>
        {pl.nota && <p className="text-xs text-stone-500">{pl.nota}</p>}
      </td>
      <td className="px-1">
        {esAdmin ? (
          <TextoGuardado tipo="number" className="!w-20 text-center print:hidden" placeholder="todos" valor={pl.cantidad}
            alGuardar={(v) => guardar({ cantidad: v.trim() === "" ? null : Math.max(0, Math.floor(Number(v) || 0)) })} />
        ) : null}
        <span className={esAdmin ? "hidden print:inline" : ""}>{pl.cantidad ?? "todos"}</span>
      </td>
      <td>{mg.original}</td>
      <td><span className="chip chip-cobre">{mg.pct} %</span></td>
      <td>+{mg.extra}</td>
      <td className="font-bold text-bosque-800">{mg.final}</td>
      {esAdmin && (
        <td className="pr-2 print:hidden">
          <button className="btn btn-sm btn-peligro" aria-label={`Quitar ${pl.texto}`}
            onClick={async () => { if (await confirmar({ titulo: "¿Quitar este plato?", boton: "Quitar", peligro: true })) { try { await borrar("mesa_platos", pl.id); await recargar(); } catch (er) { fallo(er); } } }}>✕</button>
        </td>
      )}
    </tr>
  );
}
