import { confirmar } from "./confirmar";
// Tiempos de cocción al horno. Los ve toda la cocina; el administrador los va añadiendo.
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { supabase } from "./supabase";
import { numero } from "./coffeeReglas";
import { Icono } from "./ui";

interface Coccion {
  id: string; producto: string; temperatura: number | null;
  min_sin_aire: number | null; min_con_aire: number | null; nota: string | null;
}
type Borrador = { id: string | null; producto: string; temperatura: string; sinAire: string; conAire: string; nota: string };

const VACIO: Borrador = { id: null, producto: "", temperatura: "", sinAire: "", conAire: "", nota: "" };
const aTexto = (n: number | null) => (n == null ? "" : String(n).replace(".", ","));
const aNumero = (t: string) => {
  const n = Number(t.trim().replace(",", "."));
  return n > 0 ? n : null;
};

export default function Coccion({ esAdmin }: { esAdmin: boolean }) {
  const [lista, setLista] = useState<Coccion[] | null>(null);
  const [form, setForm] = useState<Borrador | null>(null);
  const [error, setError] = useState("");
  const [ocupado, setOcupado] = useState(false);

  const cargar = useCallback(async () => {
    const { data, error } = await supabase.from("coccion").select("*").order("producto");
    if (error) setError("No se han podido cargar los tiempos: " + error.message);
    setLista((data ?? []) as Coccion[]);
  }, []);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  async function guardar(e: FormEvent) {
    e.preventDefault();
    if (!form) return;
    setOcupado(true);
    setError("");
    const fila = {
      producto: form.producto.trim(),
      temperatura: aNumero(form.temperatura) == null ? null : Math.round(aNumero(form.temperatura)!),
      min_sin_aire: aNumero(form.sinAire),
      min_con_aire: aNumero(form.conAire),
      nota: form.nota.trim() || null,
    };
    const r = form.id
      ? await supabase.from("coccion").update(fila).eq("id", form.id)
      : await supabase.from("coccion").insert(fila);
    setOcupado(false);
    if (r.error) {
      setError("No se ha podido guardar: " + r.error.message);
      return;
    }
    setForm(null);
    await cargar();
  }

  async function eliminar(c: Coccion) {
    if (!(await confirmar({ titulo: "¿Eliminar este tiempo de cocción?", texto: c.producto, boton: "Eliminar", peligro: true }))) return;
    const r = await supabase.from("coccion").delete().eq("id", c.id);
    if (r.error) setError("No se ha podido eliminar: " + r.error.message);
    else await cargar();
  }

  const campo = (etiqueta: string, clave: keyof Omit<Borrador, "id">, extra: { decimal?: boolean; required?: boolean; ejemplo?: string; ancho?: string } = {}) => (
    <label className={`etiqueta ${extra.ancho ?? ""}`}>
      {etiqueta}
      <input
        type="text" inputMode={extra.decimal ? "decimal" : "text"} required={extra.required} placeholder={extra.ejemplo} className="campo"
        value={form![clave]} onChange={(e) => setForm({ ...form!, [clave]: e.target.value })}
      />
    </label>
  );

  return (
    <div className="space-y-4">
      {error && <p role="alert" className="aviso aviso-error">{error}</p>}

      {esAdmin && !form && (
        <button onClick={() => setForm(VACIO)} className="btn btn-primario print:hidden">
          <Icono nombre="plus" className="h-4 w-4" />Añadir tiempo de cocción
        </button>
      )}

      {esAdmin && form && (
        <form onSubmit={guardar} className="tarjeta print:hidden">
          <div className="tarjeta-titulo"><h2>{form.id ? "Cambiar tiempo de cocción" : "Nuevo tiempo de cocción"}</h2></div>
          <div className="grid grid-cols-2 gap-3 p-4 md:grid-cols-4">
            {campo("Producto", "producto", { required: true, ancho: "col-span-2 md:col-span-1" })}
            {campo("Temperatura (°C)", "temperatura", { decimal: true, ancho: "col-span-2 md:col-span-1" })}
            {campo("Minutos sin aire", "sinAire", { decimal: true })}
            {campo("Minutos con aire", "conAire", { decimal: true })}
            {campo("Nota (opcional)", "nota", { ejemplo: "Ej.: dar la vuelta a mitad", ancho: "col-span-2 md:col-span-4" })}
            <div className="col-span-2 flex flex-wrap gap-2 md:col-span-4">
              <button disabled={ocupado} className="btn btn-primario">{ocupado ? "Guardando…" : "Guardar"}</button>
              <button type="button" onClick={() => setForm(null)} className="btn">Cancelar</button>
            </div>
          </div>
        </form>
      )}

      {lista === null && <p className="text-sm text-stone-500">Cargando…</p>}
      {lista?.length === 0 && !error && <p className="vacio">Todavía no hay tiempos de cocción.</p>}

      <div className="grid gap-4 md:grid-cols-2">
        {lista?.map((c) => (
          <article key={c.id} className="tarjeta overflow-hidden print:break-inside-avoid" data-coccion={c.producto}>
            <header className="flex items-center justify-between gap-3 bg-bosque-800 px-4 py-4 text-crema print:bg-white print:text-black">
              <div className="min-w-0">
                <p className="text-xs font-bold uppercase tracking-[0.16em] text-cobre-300">Horneado</p>
                <h2 className="mt-1 break-words text-2xl font-bold">{c.producto}</h2>
              </div>
              {c.temperatura != null && <p className="shrink-0 text-3xl font-bold tabular-nums">{c.temperatura} °C</p>}
            </header>
            {(c.min_sin_aire != null || c.min_con_aire != null) && (
              <dl className="grid grid-cols-2 divide-x divide-stone-200">
                {([["Sin aire", c.min_sin_aire], ["Con aire", c.min_con_aire]] as const).map(([modo, minutos]) => (
                  <div key={modo} className="flex flex-col-reverse items-center gap-1 px-3 py-5">
                    <dt className="sobretitulo">{modo}</dt>
                    <dd className="text-4xl font-bold tabular-nums text-bosque-900">
                      {minutos == null ? "—" : numero(Number(minutos))} <span className="text-base font-normal text-stone-500">min</span>
                    </dd>
                  </div>
                ))}
              </dl>
            )}
            {c.nota && <p className="border-t border-stone-200 px-4 py-3 text-sm text-stone-600">{c.nota}</p>}
            {esAdmin && (
              <div className="flex gap-2 border-t border-stone-200 bg-stone-50 px-4 py-2.5 print:hidden">
                <button
                  onClick={() => setForm({ id: c.id, producto: c.producto, temperatura: aTexto(c.temperatura), sinAire: aTexto(c.min_sin_aire), conAire: aTexto(c.min_con_aire), nota: c.nota ?? "" })}
                  className="btn btn-sm"
                >
                  Editar
                </button>
                <button onClick={() => void eliminar(c)} className="btn btn-sm btn-peligro ml-auto">Eliminar</button>
              </div>
            )}
          </article>
        ))}
      </div>
    </div>
  );
}
