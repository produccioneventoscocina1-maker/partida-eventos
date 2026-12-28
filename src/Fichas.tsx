// Biblioteca de cocina: fichas técnicas (recetas), gramajes por pieza y tiempos de cocción.
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useAuth } from "./auth";
import { supabase } from "./supabase";
import { cantidadIngrediente, numero, unidadTexto, type Ingrediente, type Receta, type Tarea } from "./coffeeReglas";
import Alergenos from "./Alergenos";
import Bloques, { apartados } from "./Bloques";
import CalculadoraGarbanzo from "./CalculadoraGarbanzo";
import Coccion from "./Coccion";
import Escuchar from "./Escuchar";
import FotoReceta from "./FotoReceta";
import Gramajes from "./Gramajes";
import { Cabecera, Icono } from "./ui";

interface Menu { id: string; nombre: string; area: string }
interface Linea {
  id: string; menu_id: string; orden: number; grupo: string | null; componente: string; unidad: string;
  cantidad_por_pax: number; porcentaje: number; divisor: number; receta_id: string | null; notas: string | null;
}
type RecetaFicha = Receta & { alergenos?: string[] | null };
interface Datos { recetas: RecetaFicha[]; ingredientes: Ingrediente[]; tareas: Tarea[]; menus: Menu[]; lineas: Linea[] }

const AREAS: Record<string, string> = { coffees: "Coffee", eventos: "Eventos", mesas: "Mesas" };
const CONSERVACION = /refrigerad|vac[ií]o|congel|caduc|conserv/i;
const plano = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

async function cargar(esAdmin: boolean): Promise<Datos> {
  const [r, i, t] = await Promise.all([
    supabase.from("recetas").select("*").order("nombre"),
    supabase.from("receta_ingredientes").select("*").order("orden"),
    supabase.from("receta_tareas").select("*").order("orden"),
  ]);
  const error = r.error ?? i.error ?? t.error;
  if (error) throw error;
  // Las fichas de menú solo las puede leer el administrador.
  let menus: Menu[] = [];
  let lineas: Linea[] = [];
  if (esAdmin) {
    const m = await supabase.from("menus").select("id,nombre,area").eq("activo", true).order("nombre");
    if (m.error) throw m.error;
    menus = (m.data ?? []) as Menu[];
    for (let d = 0; menus.length; d += 1000) {
      const l = await supabase.from("menu_lineas")
        .select("id,menu_id,orden,grupo,componente,unidad,cantidad_por_pax,porcentaje,divisor,receta_id,notas")
        .order("orden").range(d, d + 999);
      if (l.error) throw l.error;
      lineas.push(...((l.data ?? []) as Linea[]));
      if (!l.data || l.data.length < 1000) break;
    }
  }
  return { recetas: (r.data ?? []) as RecetaFicha[], ingredientes: (i.data ?? []) as Ingrediente[], tareas: (t.data ?? []) as Tarea[], menus, lineas };
}

export default function Fichas() {
  const { perfil } = useAuth();
  const esAdmin = perfil?.rol === "admin";
  const [params, setParams] = useSearchParams();
  const [datos, setDatos] = useState<Datos | null>(null);
  const [error, setError] = useState("");
  const pedida = params.get("vista");
  const vista = pedida === "coccion" || pedida === "gramajes" ? pedida : "recetas";
  const pestanas = [["Recetas", "recetas"], ["Gramajes", "gramajes"], ["Cocción", "coccion"]];

  useEffect(() => {
    let vivo = true;
    cargar(esAdmin)
      .then((d) => vivo && setDatos(d))
      .catch((e) => vivo && setError((e as { message?: string }).message ?? "Error al cargar"));
    return () => {
      vivo = false;
    };
  }, [esAdmin]);

  return (
    <div className="space-y-5">
      <div className="print:hidden">
        <Cabecera sobre="Biblioteca de cocina" titulo="Fichas técnicas">
          Ingredientes, rendimientos, preparación y conservación, calculados para la cantidad que necesites.
        </Cabecera>
      </div>

      <nav className="flex gap-1 rounded-2xl bg-stone-200 p-1 print:hidden" aria-label="Vista">
        {pestanas.map(([texto, v]) => (
          <button
            key={v} onClick={() => setParams(v === "recetas" ? {} : { vista: v }, { replace: true })} aria-pressed={vista === v}
            className={`min-h-12 flex-1 rounded-xl text-sm font-bold ${vista === v ? "bg-white text-bosque-900 shadow" : "text-stone-600"}`}
          >
            {texto}
          </button>
        ))}
      </nav>

      {vista === "gramajes" ? (
        <Gramajes esAdmin={esAdmin} />
      ) : vista === "coccion" ? (
        <Coccion esAdmin={esAdmin} />
      ) : (
        <>
          {error && <p role="alert" className="aviso aviso-error">No se han podido cargar las fichas: {error}</p>}
          {!datos && !error && <p className="text-sm text-stone-500">Cargando…</p>}
          {datos && (
            <Recetas
              datos={datos} esAdmin={esAdmin}
              alCambiar={(id, alergenos) => setDatos((d) => d && { ...d, recetas: d.recetas.map((r) => (r.id === id ? { ...r, alergenos } : r)) })}
            />
          )}
        </>
      )}
    </div>
  );
}

type AlCambiar = (id: string, alergenos: string[]) => void;

function Recetas({ datos, esAdmin, alCambiar }: { datos: Datos; esAdmin: boolean; alCambiar: AlCambiar }) {
  const [params, setParams] = useSearchParams();
  const [texto, setTexto] = useState("");
  // Fotos de las fichas para la lista: una sola petición con todas las rutas; las que no tienen foto se quedan con la letra.
  const [fotos, setFotos] = useState<Record<string, string>>({});
  useEffect(() => {
    let vivo = true;
    const ids = datos.recetas.map((r) => r.id);
    supabase.storage.from("mesas").createSignedUrls(ids.map((id) => `recetas/${id}`), 3600)
      .then(({ data }) => {
        if (!vivo || !data) return;
        const m: Record<string, string> = {};
        data.forEach((d, k) => { if (d.signedUrl && !d.error) m[ids[k]] = d.signedUrl; });
        setFotos(m);
      })
      .catch(() => {});
    return () => { vivo = false; };
  }, [datos.recetas]);
  const elegida = datos.recetas.find((r) => r.id === params.get("receta")) ?? null;
  const q = plano(texto.trim());
  const lista = datos.recetas.filter((r) => !q || plano([r.nombre, ...datos.ingredientes.filter((i) => i.receta_id === r.id).map((i) => i.nombre)].join(" ")).includes(q));
  // En pantallas anchas siempre hay una ficha abierta al lado de la lista.
  const visible = elegida ?? lista[0] ?? null;

  return (
    // Al imprimir la lista se oculta: sin «print:block» la ficha se quedaba en la columna estrecha de la lista.
    <div className="grid gap-4 lg:grid-cols-[18rem_1fr] lg:items-start print:block">
      <style>{`@media print { @page { size: A4 portrait; margin: 12mm; } }`}</style>
      <aside className={`space-y-3 print:hidden ${elegida ? "hidden lg:block" : ""}`}>
        <label className="relative block">
          <Icono nombre="buscar" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-500" />
          <input value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Receta o ingrediente…" aria-label="Buscar receta o ingrediente" className="campo !mt-0 !pl-10" />
        </label>
        {lista.length === 0 && <p className="vacio">No hay ninguna receta con eso.</p>}
        <ul className="space-y-2">
          {lista.map((r) => {
            const n = datos.ingredientes.filter((i) => i.receta_id === r.id && i.seccion === "base").length;
            const activa = visible?.id === r.id;
            return (
              <li key={r.id}>
                <button
                  onClick={() => setParams({ receta: r.id })} aria-current={activa}
                  className={`tarjeta flex w-full items-center gap-3 p-3 text-left ${activa ? "lg:!border-bosque-500 lg:!bg-bosque-50" : ""}`}
                >
                  {fotos[r.id] ? (
                    <img src={fotos[r.id]} alt="" loading="lazy" decoding="async" className="h-11 w-11 shrink-0 rounded-xl object-cover" />
                  ) : (
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-bosque-800 font-serif text-lg font-bold text-crema">
                      {r.nombre.charAt(0)}
                    </span>
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-bold">{r.nombre}</span>
                    <span className="block text-xs text-stone-500">{n} ingredientes</span>
                  </span>
                  <Icono nombre="derecha" className="h-4 w-4 text-stone-500 lg:hidden" />
                </button>
              </li>
            );
          })}
        </ul>
      </aside>

      {visible && (
        <div className={elegida ? "" : "hidden lg:block print:block"}>
          <Ficha
            key={visible.id} receta={visible} datos={datos} esAdmin={esAdmin} alCambiar={alCambiar} alVolver={() => setParams({})}
            // al subir, cambiar o quitar la foto, la miniatura de la lista (donde estaba la letra) se pone al día al momento
            alFoto={(url) => setFotos((f) => { const n = { ...f }; if (url) n[visible.id] = url; else delete n[visible.id]; return n; })}
          />
        </div>
      )}
    </div>
  );
}

// Receta base: 160 g de aliño por cada kilo de garbanzo escurrido.
const ALINO_POR_KG = 160;
const conComa = (n: number) => String(Math.round(n * 100) / 100).replace(".", ",");

function Ficha({ receta, datos, esAdmin, alCambiar, alVolver, alFoto }: {
  receta: RecetaFicha; datos: Datos; esAdmin: boolean; alCambiar: AlCambiar; alVolver: () => void; alFoto: (url: string) => void;
}) {
  const ingredientes = datos.ingredientes.filter((i) => i.receta_id === receta.id);
  const tareas = datos.tareas.filter((t) => t.receta_id === receta.id);
  const porcion = receta.porcion == null ? null : Number(receta.porcion);
  const rendimiento = receta.rendimiento == null ? null : Number(receta.rendimiento);
  // Sin peso por ración y con todo calculado por unidad: se escala por raciones, no por gramos.
  const porRacion = !porcion && ingredientes.some((i) => i.seccion === "base" && i.por === "unidad" && i.cantidad != null);
  const gramosBase = porRacion ? 1 : rendimiento ?? (porcion ? porcion * 10 : 1000);
  // «rac» solo si la ficha tiene peso por ración: se escriben raciones y se calcula el peso (raciones × ración).
  const conRacion = !porRacion && !!porcion && porcion > 0;
  const [medida, setMedida] = useState<"g" | "kg" | "rac">("g");
  const factorDe = (m: "g" | "kg" | "rac") => (m === "kg" ? 1000 : m === "rac" ? porcion ?? 1 : 1);
  const factor = factorDe(medida);
  const enMedida = (g: number) => String(Math.round((g / factor) * (medida === "rac" ? 100 : 1000)) / (medida === "rac" ? 100 : 1000)).replace(".", ",");
  // null = receta base, con sus cantidades exactas.
  const [texto, setTexto] = useState<string | null>(null);
  // En gramos, el punto es de millares ("1.500"); en kilos, es el decimal.
  const escrito = (texto ?? "").replace(medida === "g" ? /\.(?=\d{3}(\D|$))/g : /$^/, "").replace(",", ".");
  const gramos = texto == null ? gramosBase : Math.max(0, Number(escrito) || 0) * factor;
  function cambiarMedida(m: "g" | "kg" | "rac") {
    if (texto != null) setTexto(String(Math.round((gramos / factorDe(m)) * 1000) / 1000).replace(".", ","));
    setMedida(m);
  }

  // Calculadora del aliño de garbanzo: se escriben los gramos de garbanzo y se ajusta toda la receta.
  const esGarbanzo = receta.nombre === "Aliño de garbanzo";
  function calcularGarbanzo(g: number) {
    setMedida("g");
    setTexto(conComa((g / 1000) * ALINO_POR_KG));
  }

  const base = ingredientes.filter((i) => i.seccion === "base");
  const acabado = ingredientes.filter((i) => i.seccion === "acabado");
  const instrucciones = (receta.instrucciones ?? "").split("\n").map((x) => x.trim()).filter(Boolean);
  const pasos = instrucciones.length ? instrucciones : tareas.filter((t) => t.seccion === "base").map((t) => t.texto);
  const notas = (receta.observaciones ?? "").split("\n").map((x) => x.trim()).filter(Boolean);
  // Si la receta trae sus apartados («## …»), se enseñan tal cual; si no, se separa lo que habla de conservación.
  const conApartados = notas.some((n) => n.startsWith("## "));
  const conservacion = conApartados ? [] : notas.filter((n) => CONSERVACION.test(n));
  const observaciones = conApartados ? [] : notas.filter((n) => !CONSERVACION.test(n));
  const enMenus = datos.menus.filter((m) => datos.lineas.some((l) => l.menu_id === m.id && l.receta_id === receta.id));

  const datosClave = [
    rendimiento ? ["Rendimiento", `${numero(rendimiento)} g`] : null,
    conRacion ? ["Ración", `${numero(porcion!)} g`] : null,
    ["Ingredientes", String(base.length)],
  ].filter(Boolean) as [string, string][];

  return (
    <article className="tarjeta overflow-hidden" data-ficha={receta.nombre}>
      <header className="bg-bosque-800 p-4 text-crema sm:p-6 print:bg-white print:text-black">
        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-cobre-300">Ficha técnica</p>
            <h2 className="mt-1 text-2xl font-bold sm:text-3xl">{receta.nombre}</h2>
          </div>
          <div className="flex shrink-0 gap-2 print:hidden">
            <button onClick={alVolver} className="btn btn-sm !border-white/25 !bg-white/10 !text-white lg:!hidden">
              <Icono nombre="izquierda" className="h-4 w-4" />Lista
            </button>
            <button onClick={() => window.print()} className="btn btn-sm !border-white/25 !bg-white/10 !text-white">
              <Icono nombre="imprimir" className="h-4 w-4" />Imprimir
            </button>
          </div>
        </div>
        <dl className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {datosClave.map(([k, v]) => (
            <div key={k} className="rounded-xl bg-white/10 px-3 py-2 print:border print:border-stone-300">
              <dt className="text-xs uppercase tracking-wide text-bosque-200 print:text-black">{k}</dt>
              <dd className="text-lg font-bold tabular-nums">{v}</dd>
            </div>
          ))}
        </dl>
      </header>

      <div className="space-y-6 p-4 sm:p-6">
        {receta.aviso && <p className="aviso aviso-alerta"><b>Por confirmar.</b> {receta.aviso}</p>}

        <FotoReceta recetaId={receta.id} nombre={receta.nombre} esAdmin={esAdmin} alCambiar={alFoto} />

        <Alergenos
          recetaId={receta.id} nombre={receta.nombre} alergenos={receta.alergenos ?? null} esAdmin={esAdmin}
          base={base.map((i) => i.nombre)} topping={acabado.map((i) => i.nombre)}
          alGuardar={(a) => alCambiar(receta.id, a)}
        />

        {base.length > 0 && (
          <section>
            <div className="mb-3 flex flex-wrap items-end justify-between gap-3 border-b-2 border-bosque-800 pb-2">
              <h3 className="text-lg font-bold">Ingredientes</h3>
              <div className="flex flex-wrap items-end gap-2">
                <label className="etiqueta">
                  {porRacion || medida === "rac" ? "Raciones a producir" : `Cantidad a producir (${medida})`}
                  <input
                    type="text" inputMode="decimal" value={texto ?? enMedida(gramosBase)} onChange={(e) => { setTexto(e.target.value); }}
                    onFocus={(e) => e.target.select()}
                    className="campo !w-32 text-right font-bold tabular-nums"
                  />
                </label>
                {!porRacion && <div className="flex gap-1 rounded-xl bg-stone-200 p-1 print:hidden" aria-label="Unidad">
                  {([["g", "g"], ["kg", "kg"], ...(conRacion ? [["rac", "ración"]] : [])] as [("g" | "kg" | "rac"), string][]).map(([m, rotulo]) => (
                    <button
                      key={m} type="button" onClick={() => cambiarMedida(m)} aria-pressed={medida === m}
                      className={`min-h-10 rounded-lg px-3 text-sm font-bold ${m === "rac" ? "" : "w-12 px-0"} ${medida === m ? "bg-white text-bosque-900 shadow" : "text-stone-600"}`}
                    >
                      {rotulo}
                    </button>
                  ))}
                </div>}
                {texto != null && (
                  <button onClick={() => { setTexto(null); }} className="btn print:hidden">Receta base</button>
                )}
              </div>
            </div>
            <ul className="divide-y divide-stone-200">
              {base.map((i) => {
                const q = cantidadIngrediente(i, receta, gramos, porRacion ? "racion" : "g");
                return (
                  <li key={i.id} className="flex items-baseline justify-between gap-3 py-2.5 print:break-inside-avoid">
                    <span className="text-sm">
                      {i.nombre}
                      {i.nota && <span className="block text-xs text-stone-500">{i.nota}</span>}
                    </span>
                    <span className="shrink-0 text-lg font-bold tabular-nums">
                      {q == null ? <span className="text-sm font-normal text-stone-500">al gusto</span> : <>{numero(q)} <span className="text-xs font-normal text-stone-500">{unidadTexto(i.unidad)}</span></>}
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        {pasos.length > 0 && (
          <section>
            <div className="mb-3 flex items-center justify-between gap-3 border-b-2 border-bosque-800 pb-2">
              <h3 className="text-lg font-bold">Preparación</h3>
              <Escuchar pasos={pasos} />
            </div>
            {apartados(pasos).map((ap, k) => (
              <div key={k} className="mb-4">
                {ap.titulo && <h4 className="mb-2 text-base font-bold">{ap.titulo}</h4>}
                <ol className="space-y-2">
                  {ap.lineas.map((p, n) => (
                    <li key={n} className="flex gap-3 text-sm leading-relaxed print:break-inside-avoid">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-cobre-100 text-xs font-bold text-cobre-700">{n + 1}</span>
                      <span className="pt-1">{p}</span>
                    </li>
                  ))}
                </ol>
              </div>
            ))}
          </section>
        )}

        {acabado.length > 0 && (
          <p className="rounded-xl bg-stone-100 px-4 py-3 text-sm text-stone-600">
            <b>Decoración:</b> solo la que pida la orden de servicio (se ve en la ficha del evento, en Coffee). Mira su etiqueta: puede añadir más alérgenos.
          </p>
        )}

        {esGarbanzo && (
          <CalculadoraGarbanzo
            gramos={(gramos / ALINO_POR_KG) * 1000} gramosAlino={numero(gramos)}
            limones={numero(gramos / ALINO_POR_KG)} alCambiar={calcularGarbanzo}
          />
        )}

        {conApartados && <Bloques notas={notas} />}

        {(conservacion.length > 0 || observaciones.length > 0) && (
          <div className="grid gap-3 md:grid-cols-2">
            {conservacion.length > 0 && (
              <section className="rounded-xl border border-bosque-200 bg-bosque-50 p-4">
                <h3 className="mb-1.5 flex items-center gap-2 text-base font-bold text-bosque-900">
                  <Icono nombre="reloj" className="h-4 w-4" />Conservación y caducidad
                </h3>
                <ul className="space-y-1 text-sm text-bosque-900">{conservacion.map((n) => <li key={n}>{n}</li>)}</ul>
              </section>
            )}
            {observaciones.length > 0 && (
              <section className="rounded-xl border border-stone-200 p-4">
                <h3 className="mb-1.5 text-base font-bold">Observaciones</h3>
                <ul className="space-y-1 text-sm text-stone-600">{observaciones.map((n) => <li key={n}>{n}</li>)}</ul>
              </section>
            )}
          </div>
        )}

        {enMenus.length > 0 && (
          <section>
            <h3 className="mb-2 text-base font-bold">Se usa en</h3>
            <p className="flex flex-wrap gap-2">{enMenus.map((m) => <span key={m.id} className="chip chip-ok !whitespace-normal">{m.nombre}</span>)}</p>
          </section>
        )}

        <p className="text-xs text-stone-500">Fuente: Cocina Eventos</p>
      </div>
    </article>
  );
}
