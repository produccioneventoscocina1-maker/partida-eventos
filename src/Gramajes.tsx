import { confirmar } from "./confirmar";
// Peso de cada pieza o ración. Lo ve toda la cocina; el administrador lo va completando.
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { supabase } from "./supabase";
import { numero } from "./coffeeReglas";
import { Icono } from "./ui";

interface Gramaje { id: string; producto: string; gramos: number }
type Borrador = { id: string | null; producto: string; gramos: string };

export default function Gramajes({ esAdmin }: { esAdmin: boolean }) {
  const [lista, setLista] = useState<Gramaje[] | null>(null);
  const [form, setForm] = useState<Borrador | null>(null);
  const [error, setError] = useState("");
  const [ocupado, setOcupado] = useState(false);

  const cargar = useCallback(async () => {
    const { data, error } = await supabase.from("gramajes").select("*").order("producto");
    if (error) setError("No se han podido cargar los gramajes: " + error.message);
    setLista((data ?? []) as Gramaje[]);
  }, []);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  async function guardar(e: FormEvent) {
    e.preventDefault();
    if (!form) return;
    const gramos = Number(form.gramos.trim().replace(",", "."));
    if (!(gramos > 0)) {
      setError("Escribe los gramos con un número, por ejemplo 25.");
      return;
    }
    setOcupado(true);
    setError("");
    const fila = { producto: form.producto.trim(), gramos };
    const r = form.id
      ? await supabase.from("gramajes").update(fila).eq("id", form.id)
      : await supabase.from("gramajes").insert(fila);
    setOcupado(false);
    if (r.error) {
      setError("No se ha podido guardar: " + r.error.message);
      return;
    }
    setForm(null);
    await cargar();
  }

  async function eliminar(g: Gramaje) {
    if (!(await confirmar({ titulo: "¿Eliminar este gramaje?", texto: g.producto, boton: "Eliminar", peligro: true }))) return;
    const r = await supabase.from("gramajes").delete().eq("id", g.id);
    if (r.error) setError("No se ha podido eliminar: " + r.error.message);
    else await cargar();
  }

  return (
    <div className="space-y-4">
      {error && <p role="alert" className="aviso aviso-error">{error}</p>}

      {esAdmin && !form && (
        <button onClick={() => setForm({ id: null, producto: "", gramos: "" })} className="btn btn-primario print:hidden">
          <Icono nombre="plus" className="h-4 w-4" />Añadir gramaje
        </button>
      )}

      {esAdmin && form && (
        <form onSubmit={guardar} className="tarjeta print:hidden">
          <div className="tarjeta-titulo"><h2>{form.id ? "Cambiar gramaje" : "Nuevo gramaje"}</h2></div>
          <div className="flex flex-wrap items-end gap-3 p-4">
            <label className="etiqueta min-w-0 flex-1 basis-56">
              Producto
              <input required className="campo" value={form.producto} onChange={(e) => setForm({ ...form, producto: e.target.value })} />
            </label>
            <label className="etiqueta">
              Gramos cada uno
              <input required inputMode="decimal" className="campo !w-36" value={form.gramos} onChange={(e) => setForm({ ...form, gramos: e.target.value })} />
            </label>
            <button disabled={ocupado} className="btn btn-primario">{ocupado ? "Guardando…" : "Guardar"}</button>
            <button type="button" onClick={() => setForm(null)} className="btn">Cancelar</button>
          </div>
        </form>
      )}

      {lista === null && <p className="text-sm text-stone-500">Cargando…</p>}
      {lista?.length === 0 && !error && <p className="vacio">Todavía no hay gramajes.</p>}

      {!!lista?.length && (
        <ul className="tarjeta divide-y divide-stone-200">
          {lista.map((g) => (
            <li key={g.id} data-gramaje={g.producto} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
              <span className="min-w-0 flex-1 basis-40 text-base font-bold">{g.producto}</span>
              <span className="text-3xl font-bold tabular-nums text-bosque-900">
                {numero(Number(g.gramos))} <span className="text-sm font-normal text-stone-500">g</span>
              </span>
              {esAdmin && (
                <span className="flex gap-2 print:hidden">
                  <button onClick={() => setForm({ id: g.id, producto: g.producto, gramos: String(g.gramos).replace(".", ",") })} className="btn btn-sm" aria-label={`Editar ${g.producto}`}>Editar</button>
                  <button onClick={() => void eliminar(g)} className="btn btn-sm btn-peligro" aria-label={`Eliminar ${g.producto}`}>Eliminar</button>
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
