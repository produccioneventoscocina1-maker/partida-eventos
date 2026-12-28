// Foto del plato en la ficha técnica. Se guarda en el almacén privado «mesas», en recetas/<id>:
// la ven los usuarios activos y solo el administrador la pone, la cambia o la quita.
import { useEffect, useState } from "react";
import { confirmar } from "./confirmar";
import { supabase } from "./supabase";

const LADO = 1600; // una foto de móvil se reduce antes de subirla

async function reducir(f: File): Promise<Blob> {
  const img = await createImageBitmap(f);
  const k = Math.min(1, LADO / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.round(img.width * k);
  c.height = Math.round(img.height * k);
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  return new Promise((ok, mal) => c.toBlob((b) => (b ? ok(b) : mal(new Error("No se ha podido leer la foto"))), "image/jpeg", 0.85));
}

export default function FotoReceta({ recetaId, nombre, esAdmin, alCambiar }: { recetaId: string; nombre: string; esAdmin: boolean; alCambiar?: (url: string) => void }) {
  const ruta = `recetas/${recetaId}`;
  const [url, setUrl] = useState("");
  const [subiendo, setSubiendo] = useState(false);
  const [error, setError] = useState("");

  // Sin foto, la dirección firmada da error y no se enseña nada.
  const leer = async () => {
    const u = (await supabase.storage.from("mesas").createSignedUrl(ruta, 3600)).data?.signedUrl ?? "";
    setUrl(u);
    return u;
  };
  useEffect(() => {
    void leer();
  }, [ruta]);

  async function subir(f: File | undefined) {
    if (!f) return;
    setSubiendo(true);
    setError("");
    try {
      const r = await supabase.storage.from("mesas").upload(ruta, await reducir(f), { contentType: "image/jpeg", upsert: true });
      if (r.error) throw r.error;
      alCambiar?.(await leer()); // la miniatura de la lista (donde sale la letra) se pone al día al momento
    } catch (e) {
      setError((e as { message?: string }).message ?? "No se ha podido subir");
    }
    setSubiendo(false);
  }

  async function quitar() {
    if (!(await confirmar({ titulo: "¿Quitar la foto de esta ficha?", boton: "Quitar", peligro: true }))) return;
    const r = await supabase.storage.from("mesas").remove([ruta]);
    if (r.error) setError(r.error.message);
    else { setUrl(""); alCambiar?.(""); }
  }

  if (!url && !esAdmin) return null;
  return (
    <section>
      {url && <img src={url} alt={`Foto de ${nombre}`} className="mx-auto max-h-96 w-full rounded-xl object-cover print:max-h-64 print:w-auto" />}
      {esAdmin && (
        <div className="mt-2 flex flex-wrap gap-2 print:hidden">
          <label className="btn cursor-pointer">
            {subiendo ? "Subiendo…" : url ? "Cambiar foto" : "+ Añadir foto del plato"}
            <input type="file" accept="image/*" className="sr-only" disabled={subiendo} onChange={(e) => { void subir(e.target.files?.[0]); e.target.value = ""; }} />
          </label>
          {url && <button type="button" onClick={quitar} className="btn">Quitar foto</button>}
        </div>
      )}
      {error && <p role="alert" className="aviso aviso-error mt-2">No se ha podido guardar la foto: {error}</p>}
    </section>
  );
}
