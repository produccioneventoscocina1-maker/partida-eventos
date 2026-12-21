// MESAS 10 · Carros de producción: qué lleva cada carro, a qué mesa va, y etiquetas grandes para imprimir.
import { useState } from "react";
import { confirmar } from "../confirmar";
import { conMargen, pedidoPlato, totalMesa } from "../mesasCalculo";
import { actualizar, borrar, guardarEstado, insertar, type Carro, type CarroLinea } from "../mesasDatos";
import { Campo, ChipEstado, estadoDe, fechaEs, Imprimir, SelectorEstado, TextoGuardado, Vacio, type PropsPanel } from "./comun";

const TEMP: Record<Carro["temperatura"], string> = { frio: "FRÍO", caliente: "CALIENTE", ambiente: "AMBIENTE" };
const TEMP_CLASE: Record<Carro["temperatura"], string> = { frio: "border-blue-900", caliente: "border-red-700", ambiente: "border-stone-700" };

export default function Carros(p: PropsPanel) {
  const { j, esAdmin, recargar, fallo } = p;
  const [etiquetas, setEtiquetas] = useState(false);
  const nuevo = async () => {
    try { await insertar("mesa_carros", { fecha: j.fecha, nombre: `Carro ${j.carros.length + 1}`, temperatura: "frio" }); await recargar(); } catch (e) { fallo(e); }
  };
  const lineasDe = (c: Carro) => j.carroLineas.filter((l) => l.carro_id === c.id).sort((a, b) => a.orden - b.orden);

  if (etiquetas) {
    return (
      <div className="space-y-4">
        <div className="flex gap-2 print:hidden">
          <button className="btn" onClick={() => setEtiquetas(false)}>← Volver a los carros</button>
          <Imprimir texto="Imprimir etiquetas" />
        </div>
        {!j.carros.length ? <Vacio>No hay carros.</Vacio> : j.carros.map((c) => (
          <article key={c.id} className={`break-after-page rounded-2xl border-[6px] bg-white p-8 print:break-inside-avoid print:rounded-none ${TEMP_CLASE[c.temperatura]}`}>
            <div className="flex items-start justify-between gap-4">
              <h2 className="font-serif text-6xl font-bold leading-none">{c.nombre}</h2>
              <p className="rounded-xl bg-stone-900 px-5 py-2 text-3xl font-bold text-white">{TEMP[c.temperatura]}</p>
            </div>
            <p className="mt-3 text-2xl text-stone-700">{fechaEs(c.fecha)}{c.ubicacion ? ` · ${c.ubicacion}` : ""}</p>
            <ul className="mt-6 space-y-2 text-3xl leading-snug">
              {lineasDe(c).map((l) => (
                <li key={l.id} className="flex justify-between gap-4 border-b-2 border-stone-300 pb-2">
                  <span><strong>{j.mesas.find((m) => m.id === l.mesa_id)?.nombre ?? "—"}</strong>: {l.texto}{l.nota && <span className="block text-xl text-stone-600">{l.nota}</span>}</span>
                  <strong className="shrink-0">{l.cantidad ?? ""}</strong>
                </li>
              ))}
            </ul>
            {c.observaciones && <p className="mt-6 rounded-xl bg-stone-100 p-4 text-2xl">{c.observaciones}</p>}
          </article>
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <p className="text-sm text-stone-600">Un carro lleva elaboraciones de una o varias mesas. Las cantidades se pueden traer ya con margen desde la mesa.</p>
        <div className="flex gap-2">
          {j.carros.length > 0 && <button className="btn" onClick={() => setEtiquetas(true)}>Etiquetas para imprimir</button>}
          {esAdmin && <button className="btn btn-primario" onClick={nuevo}>+ Nuevo carro</button>}
        </div>
      </div>
      {!j.carros.length ? <Vacio>Este día no tiene carros{esAdmin ? ": crea el primero." : "."}</Vacio> : j.carros.map((c) => <TarjetaCarro key={c.id} c={c} lineas={lineasDe(c)} {...p} />)}
    </div>
  );
}

function TarjetaCarro({ c, lineas, j, esAdmin, usuario, recargar, fallo }: PropsPanel & { c: Carro; lineas: CarroLinea[] }) {
  const [mesaId, setMesaId] = useState("");
  const [platoId, setPlatoId] = useState("");
  const gr = (cambio: Record<string, unknown>) => actualizar("mesa_carros", c.id, cambio).then(recargar).catch(fallo);
  const mesa = j.mesas.find((m) => m.id === mesaId);
  const platosMesa = j.platos.filter((p) => p.mesa_id === mesaId && p.categoria !== "infantil").sort((a, b) => a.orden - b.orden);
  const anadir = async () => {
    const pl = j.platos.find((x) => x.id === platoId);
    if (!mesa) return;
    try {
      await insertar("mesa_carro_lineas", pl
        ? { carro_id: c.id, mesa_id: mesa.id, texto: pl.texto, cantidad: conMargen(pedidoPlato(pl, mesa), totalMesa(mesa), pl.categoria).final, orden: lineas.length }
        : { carro_id: c.id, mesa_id: mesa.id, texto: "Elaboración", cantidad: null, orden: lineas.length });
      setPlatoId(""); await recargar();
    } catch (e) { fallo(e); }
  };
  const gl = (id: string, cambio: Record<string, unknown>) => actualizar("mesa_carro_lineas", id, cambio).then(recargar).catch(fallo);

  return (
    <section className="tarjeta overflow-hidden print:break-inside-avoid">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 bg-bosque-50 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <TextoGuardado className="!w-48 !font-bold" disabled={!esAdmin} valor={c.nombre} alGuardar={(v) => v.trim() && gr({ nombre: v.trim() })} />
          <select className="campo !w-36" disabled={!esAdmin} value={c.temperatura} onChange={(e) => gr({ temperatura: e.target.value })} aria-label="Temperatura de conservación">
            <option value="frio">Frío</option><option value="caliente">Caliente</option><option value="ambiente">Ambiente</option>
          </select>
        </div>
        <SelectorEstado estado={estadoDe(j, "carro", c.id)} alCambiar={(s) => guardarEstado(j.fecha, "carro", c.id, s, usuario).then(recargar).catch(fallo)} />
      </header>
      <div className="space-y-3 p-3 text-sm">
        <div className="grid gap-3 sm:grid-cols-2">
          <Campo etiqueta="Ubicación"><TextoGuardado disabled={!esAdmin} valor={c.ubicacion} placeholder="Ej.: cámara 2, pasillo de salida" alGuardar={(v) => gr({ ubicacion: v.trim() || null })} /></Campo>
          <Campo etiqueta="Observaciones"><TextoGuardado disabled={!esAdmin} valor={c.observaciones} alGuardar={(v) => gr({ observaciones: v.trim() || null })} /></Campo>
        </div>
        {lineas.length > 0 && (
          <table className="tabla text-sm">
            <thead><tr><th className="pl-2 text-left">Mesa</th><th className="text-left">Elaboración</th><th>Cantidad</th><th className="text-left">Nota</th>{esAdmin && <th />}</tr></thead>
            <tbody>
              {lineas.map((l) => (
                <tr key={l.id} className="border-b border-stone-200 align-top">
                  <td className="py-1 pl-2 pr-1 font-bold">{j.mesas.find((m) => m.id === l.mesa_id)?.nombre ?? "—"}</td>
                  <td className="px-1"><TextoGuardado disabled={!esAdmin} valor={l.texto} alGuardar={(v) => v.trim() && gl(l.id, { texto: v.trim() })} /></td>
                  <td className="px-1"><TextoGuardado tipo="number" className="!w-20 text-center" disabled={!esAdmin} valor={l.cantidad} alGuardar={(v) => gl(l.id, { cantidad: v.trim() === "" ? null : Math.max(0, Number(v.replace(",", ".")) || 0) })} /></td>
                  <td className="px-1"><TextoGuardado disabled={!esAdmin} valor={l.nota} alGuardar={(v) => gl(l.id, { nota: v.trim() || null })} /></td>
                  {esAdmin && <td className="pl-1"><button className="btn btn-sm btn-peligro" aria-label="Quitar línea" onClick={() => borrar("mesa_carro_lineas", l.id).then(recargar).catch(fallo)}>✕</button></td>}
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {esAdmin && (
          <div className="flex flex-wrap items-end gap-2 print:hidden">
            <label className="block"><span className="etiqueta">Mesa</span>
              <select className="campo min-w-44" value={mesaId} onChange={(e) => { setMesaId(e.target.value); setPlatoId(""); }}><option value="">Elegir mesa…</option>{j.mesas.map((m) => <option key={m.id} value={m.id}>{m.nombre}</option>)}</select></label>
            <label className="block"><span className="etiqueta">Plato (con margen)</span>
              <select className="campo min-w-60" value={platoId} disabled={!mesaId} onChange={(e) => setPlatoId(e.target.value)}><option value="">Línea en blanco</option>{platosMesa.map((p) => <option key={p.id} value={p.id}>{p.texto.slice(0, 60)}</option>)}</select></label>
            <button className="btn btn-sm btn-primario" disabled={!mesaId} onClick={anadir}>+ Añadir al carro</button>
            <button className="btn btn-sm btn-peligro ml-auto" onClick={async () => {
              if (await confirmar({ titulo: `¿Eliminar el carro «${c.nombre}»?`, boton: "Eliminar", peligro: true })) { try { await borrar("mesa_carros", c.id); await recargar(); } catch (e) { fallo(e); } }
            }}>Eliminar carro</button>
          </div>
        )}
        {!esAdmin && <ChipEstado estado={estadoDe(j, "carro", c.id)} />}
      </div>
    </section>
  );
}
