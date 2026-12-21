// MESAS 12 · Pendientes y comprobaciones: lo que la aplicación detecta y lo que hay que confirmar a mano.
import { useState } from "react";
import { Link } from "react-router-dom";
import { comprobar } from "../mesasCalculo";
import { actualizar, borrar, insertar } from "../mesasDatos";
import { Campo, TextoGuardado, Vacio, type PropsPanel } from "./comun";

export default function Pendientes({ j, esAdmin, recargar, fallo }: PropsPanel) {
  const [nuevo, setNuevo] = useState("");
  const avisos = comprobar(j.mesas, j.platos, j.elaboraciones, j.recetas);
  const importantes = avisos.filter((a) => a.gravedad !== "info");
  const infos = avisos.filter((a) => a.gravedad === "info");
  const abiertos = j.pendientes.filter((x) => !x.resuelto);
  const cerrados = j.pendientes.filter((x) => x.resuelto);

  const anadir = async () => {
    if (!nuevo.trim()) return;
    try { await insertar("mesa_pendientes", { fecha: j.fecha, texto: nuevo.trim() }); setNuevo(""); await recargar(); } catch (e) { fallo(e); }
  };
  const marcar = (id: string, resuelto: boolean) => actualizar("mesa_pendientes", id, { resuelto }).then(recargar).catch(fallo);

  return (
    <div className="space-y-4">
      <section className="tarjeta">
        <div className="tarjeta-titulo"><h2>Comprobaciones automáticas</h2><span className={`chip ${importantes.length ? "chip-aviso" : "chip-ok"}`}>{importantes.length ? `${importantes.length} por revisar` : "Todo correcto"}</span></div>
        {!importantes.length ? <p className="p-4 text-sm text-stone-500">Los comensales, los platos elegidos, el catálogo y la vajilla cuadran.</p> : (
          <ul className="divide-y divide-stone-200">
            {importantes.map((a, i) => (
              <li key={i} className="flex items-start gap-2 p-3 text-sm">
                <span className={`chip ${a.gravedad === "error" ? "chip-error" : "chip-aviso"}`}>{a.gravedad === "error" ? "Error" : "Revisar"}</span>
                <span className="flex-1">{a.texto}</span>
                {a.mesaId && <Link to={`/mesas/ordenes?mesa=${a.mesaId}`} className="shrink-0 text-xs font-bold text-bosque-700 underline print:hidden">Abrir mesa</Link>}
                {a.elaboracionId && <Link to="/mesas/recetas" className="shrink-0 text-xs font-bold text-bosque-700 underline print:hidden">Recetas</Link>}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="tarjeta">
        <div className="tarjeta-titulo"><h2>Pendientes de confirmar</h2><span className="chip">{abiertos.length} abiertos</span></div>
        {!abiertos.length && <p className="p-4 text-sm text-stone-500">No hay pendientes abiertos.</p>}
        <ul className="divide-y divide-stone-200">
          {abiertos.map((x) => <Fila key={x.id} x={x} esAdmin={esAdmin} marcar={marcar} recargar={recargar} fallo={fallo} />)}
        </ul>
        {esAdmin && (
          <div className="flex flex-wrap items-end gap-2 border-t border-stone-200 p-3 print:hidden">
            <Campo etiqueta="Nuevo pendiente" className="min-w-64 flex-1"><input className="campo" value={nuevo} onChange={(e) => setNuevo(e.target.value)} onKeyDown={(e) => e.key === "Enter" && anadir()} /></Campo>
            <button className="btn btn-primario" onClick={anadir}>Añadir</button>
          </div>
        )}
      </section>

      {cerrados.length > 0 && (
        <details className="tarjeta">
          <summary className="p-3 text-sm font-bold">Resueltos ({cerrados.length})</summary>
          <ul className="divide-y divide-stone-200">{cerrados.map((x) => <Fila key={x.id} x={x} esAdmin={esAdmin} marcar={marcar} recargar={recargar} fallo={fallo} />)}</ul>
        </details>
      )}

      {infos.length > 0 && (
        <details className="tarjeta">
          <summary className="p-3 text-sm font-bold">Notas y avisos de las órdenes ({infos.length})</summary>
          <ul className="divide-y divide-stone-200">{infos.map((a, i) => <li key={i} className="p-3 text-sm">{a.texto}</li>)}</ul>
        </details>
      )}
      {!j.mesas.length && <Vacio>Sin mesas este día.</Vacio>}
    </div>
  );
}

function Fila({ x, esAdmin, marcar, recargar, fallo }: { x: { id: string; texto: string; detalle: string | null; resuelto: boolean }; esAdmin: boolean; marcar: (id: string, r: boolean) => Promise<void>; recargar: () => Promise<void>; fallo: (e: unknown) => void }) {
  return (
    <li className="flex items-start gap-3 p-3 text-sm">
      <input type="checkbox" className="mt-1 h-5 w-5" checked={x.resuelto} disabled={!esAdmin} onChange={(e) => marcar(x.id, e.target.checked)} aria-label={`Resuelto: ${x.texto}`} />
      <div className="min-w-0 flex-1">
        <p className={`font-bold ${x.resuelto ? "text-stone-400 line-through" : ""}`}>{x.texto}</p>
        {esAdmin ? <TextoGuardado multilinea valor={x.detalle} placeholder="Detalle o respuesta" alGuardar={(v) => actualizar("mesa_pendientes", x.id, { detalle: v.trim() || null }).then(recargar).catch(fallo)} />
          : x.detalle && <p className="text-stone-600">{x.detalle}</p>}
      </div>
      {esAdmin && <button className="btn btn-sm btn-peligro print:hidden" aria-label="Eliminar pendiente" onClick={() => borrar("mesa_pendientes", x.id).then(recargar).catch(fallo)}>✕</button>}
    </li>
  );
}
