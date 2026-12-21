// MESAS 9 · Logística de mesas: cómo sale cada mesa (bandejas, carros, montaje) con fotos de referencia.
import { useEffect, useState } from "react";
import { confirmar } from "../confirmar";
import { CATEGORIAS, conMargen, pedidoPlato, totalMesa, type Mesa } from "../mesasCalculo";
import { actualizar, borrar, borrarFoto, guardarEstado, insertar, subirFoto, urlFoto, type Foto, type Logistica as Log } from "../mesasDatos";
import { Campo, estadoDe, Imprimir, SelectorEstado, TextoGuardado, Vacio, type PropsPanel } from "./comun";

const CAMPOS: [keyof Log, string][] = [
  ["material", "Material necesario"], ["bandejas", "Bandejas"], ["carros", "Carros"], ["distribucion", "Distribución en la mesa"],
  ["previas", "Preparaciones previas"], ["montaje", "Montaje final"], ["observaciones", "Observaciones"],
];

export default function Logistica(p: PropsPanel) {
  const { j } = p;
  const [mesaId, setMesaId] = useState("todas");
  if (!j.mesas.length) return <Vacio>No hay mesas este día.</Vacio>;
  const mesas = j.mesas.filter((m) => mesaId === "todas" || m.id === mesaId);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2 print:hidden">
        <label className="block">
          <span className="etiqueta">Mesa</span>
          <select className="campo mt-1 min-w-60" value={mesaId} onChange={(e) => setMesaId(e.target.value)}>
            <option value="todas">Todas las mesas</option>
            {j.mesas.map((m) => <option key={m.id} value={m.id}>{m.nombre}</option>)}
          </select>
        </label>
        <Imprimir />
      </div>
      {mesas.map((m) => <TarjetaMesa key={m.id} m={m} {...p} />)}
    </div>
  );
}

function TarjetaMesa({ m, j, esAdmin, usuario, recargar, fallo }: PropsPanel & { m: Mesa }) {
  const logs = j.logistica.filter((l) => l.mesa_id === m.id).sort((a, b) => a.orden - b.orden);
  const fotosMesa = j.fotos.filter((f) => f.mesa_id === m.id && !f.logistica_id);
  const total = totalMesa(m);
  const [subiendo, setSubiendo] = useState(false);

  const nueva = async () => {
    try { await insertar("mesa_logistica", { mesa_id: m.id, titulo: logs.length ? `Logística ${logs.length + 1}` : "Salida y montaje", orden: logs.length }); await recargar(); } catch (e) { fallo(e); }
  };
  const subir = async (ficheros: FileList | null, logisticaId: string | null) => {
    if (!ficheros?.length) return;
    setSubiendo(true);
    try { for (const f of Array.from(ficheros)) await subirFoto(f, m.id, logisticaId, ""); await recargar(); } catch (e) { fallo(e); }
    setSubiendo(false);
  };

  return (
    <section className="tarjeta overflow-hidden print:break-after-page print:border-0 print:shadow-none">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 bg-bosque-50 p-4 print:bg-white">
        <div>
          <h2 className="font-serif text-xl font-bold text-bosque-900">{m.nombre}</h2>
          <p className="text-sm text-stone-600">{[m.sala, `${total} comensales`].filter(Boolean).join(" · ")}</p>
        </div>
        <SelectorEstado estado={estadoDe(j, "logistica", m.id)} alCambiar={(s) => guardarEstado(j.fecha, "logistica", m.id, s, usuario).then(recargar).catch(fallo)} />
      </header>

      <div className="space-y-4 p-4 text-sm">
        <div className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
          {CATEGORIAS.map((c) => {
            const l = j.platos.filter((p) => p.mesa_id === m.id && p.categoria === c.valor);
            if (!l.length) return null;
            return (
              <div key={c.valor}>
                <p className="text-xs font-bold uppercase tracking-wider text-stone-500">{c.plural}</p>
                <ul>{l.map((p) => <li key={p.id}>{p.texto} <strong>×{conMargen(pedidoPlato(p, m), total, p.categoria).final}</strong></li>)}</ul>
              </div>
            );
          })}
        </div>
        {m.intolerancias && <p className="aviso aviso-error">Alergias o dietas: {m.intolerancias}</p>}
        {m.observaciones && <p className="aviso aviso-alerta">{m.observaciones}</p>}

        {logs.map((l) => <Bloque key={l.id} l={l} fotos={j.fotos.filter((f) => f.logistica_id === l.id)} esAdmin={esAdmin} subir={(fs) => subir(fs, l.id)} subiendo={subiendo} recargar={recargar} fallo={fallo} />)}
        {!logs.length && <p className="text-stone-500">Sin instrucciones de logística todavía{esAdmin ? ": añade el primer bloque." : "."}</p>}
        {esAdmin && <button className="btn btn-sm print:hidden" onClick={nueva}>+ Bloque de logística</button>}

        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-stone-500">Fotos y documentos de la mesa</p>
          <Galeria fotos={fotosMesa} esAdmin={esAdmin} recargar={recargar} fallo={fallo} />
          {esAdmin && <SubirFotos subir={(fs) => subir(fs, null)} subiendo={subiendo} />}
        </div>
      </div>
    </section>
  );
}

function Bloque({ l, fotos, esAdmin, subir, subiendo, recargar, fallo }: { l: Log; fotos: Foto[]; esAdmin: boolean; subir: (f: FileList | null) => void; subiendo: boolean; recargar: () => Promise<void>; fallo: (e: unknown) => void }) {
  const gr = (campo: string, v: string) => actualizar("mesa_logistica", l.id, { [campo]: v.trim() || null }).then(recargar).catch(fallo);
  return (
    <div className="rounded-xl border border-stone-200 p-3 print:break-inside-avoid">
      <div className="flex items-center justify-between gap-2">
        <TextoGuardado className="!font-bold" disabled={!esAdmin} valor={l.titulo} alGuardar={(v) => actualizar("mesa_logistica", l.id, { titulo: v.trim() }).then(recargar).catch(fallo)} />
        {esAdmin && <button className="btn btn-sm btn-peligro print:hidden" aria-label="Quitar bloque" onClick={async () => {
          if (await confirmar({ titulo: "¿Quitar este bloque de logística?", texto: "Se borran también sus fotos.", boton: "Quitar", peligro: true })) { try { for (const f of fotos) await borrarFoto(f); await borrar("mesa_logistica", l.id); await recargar(); } catch (e) { fallo(e); } }
        }}>✕</button>}
      </div>
      <div className="mt-2 grid gap-3 md:grid-cols-2">
        {CAMPOS.map(([k, t]) => (
          <Campo key={k} etiqueta={t}><TextoGuardado multilinea disabled={!esAdmin} valor={l[k] as string | null} alGuardar={(v) => gr(k, v)} /></Campo>
        ))}
      </div>
      <Galeria fotos={fotos} esAdmin={esAdmin} recargar={recargar} fallo={fallo} />
      {esAdmin && <SubirFotos subir={subir} subiendo={subiendo} />}
    </div>
  );
}

function SubirFotos({ subir, subiendo }: { subir: (f: FileList | null) => void; subiendo: boolean }) {
  return (
    <label className="btn btn-sm mt-2 cursor-pointer print:hidden">
      {subiendo ? "Subiendo…" : "+ Foto o documento"}
      <input type="file" accept="image/*,application/pdf" multiple hidden disabled={subiendo} onChange={(e) => { subir(e.target.files); e.target.value = ""; }} />
    </label>
  );
}

function Galeria({ fotos, esAdmin, recargar, fallo }: { fotos: Foto[]; esAdmin: boolean; recargar: () => Promise<void>; fallo: (e: unknown) => void }) {
  if (!fotos.length) return null;
  return (
    <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
      {fotos.map((f) => <Miniatura key={f.id} f={f} esAdmin={esAdmin} recargar={recargar} fallo={fallo} />)}
    </div>
  );
}

function Miniatura({ f, esAdmin, recargar, fallo }: { f: Foto; esAdmin: boolean; recargar: () => Promise<void>; fallo: (e: unknown) => void }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => { let vivo = true; void urlFoto(f.ruta).then((u) => vivo && setUrl(u)); return () => { vivo = false; }; }, [f.ruta]);
  const pdf = f.ruta.toLowerCase().endsWith(".pdf");
  return (
    <figure className="relative overflow-hidden rounded-xl border border-stone-200 bg-stone-50">
      {!url ? <div className="flex h-32 items-center justify-center text-xs text-stone-500">Cargando…</div>
        : pdf ? <a href={url} target="_blank" rel="noreferrer" className="flex h-32 items-center justify-center text-sm font-bold text-bosque-700 underline">Abrir PDF</a>
        : <a href={url} target="_blank" rel="noreferrer"><img src={url} alt={f.descripcion ?? "Foto de logística"} className="h-32 w-full object-cover print:h-auto print:max-h-80 print:object-contain" /></a>}
      {esAdmin && <button className="absolute right-1 top-1 rounded-lg bg-white/90 px-2 py-1 text-xs font-bold text-red-700 print:hidden" aria-label="Quitar foto"
        onClick={async () => { if (await confirmar({ titulo: "¿Quitar esta foto?", boton: "Quitar", peligro: true })) { try { await borrarFoto(f); await recargar(); } catch (e) { fallo(e); } } }}>✕</button>}
    </figure>
  );
}
