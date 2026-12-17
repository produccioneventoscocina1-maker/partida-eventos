// Buscador rápido: fichas técnicas, ingredientes, eventos y secciones. Solo lee datos.
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "./supabase";
import { fechaCorta, lunesDe } from "./coffeeReglas";
import { Icono, type NombreIcono } from "./ui";

interface Resultado { grupo: string; titulo: string; detalle: string; a: string; icono: NombreIcono }

type Receta = { id: string; nombre: string };
type Ingrediente = { receta_id: string; nombre: string };
type Coccion = { producto: string; temperatura: number | null; min_sin_aire: number | null; min_con_aire: number | null };
type Servicio = { id: string; fecha: string; area: string | null; funcion: string; sala: string | null; pax: number | null; ods: { nombre_reserva: string } | null };

const plano = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export default function Buscador({ esAdmin, alCerrar }: { esAdmin: boolean; alCerrar: () => void }) {
  const [texto, setTexto] = useState("");
  const [indice, setIndice] = useState<Resultado[] | null>(null);
  const [activo, setActivo] = useState(0);
  const ir = useNavigate();
  const campo = useRef<HTMLInputElement>(null);

  useEffect(() => {
    campo.current?.focus();
    let vivo = true;
    (async () => {
      const [r, i, s, c, g] = await Promise.all([
        supabase.from("recetas").select("id,nombre"),
        supabase.from("receta_ingredientes").select("receta_id,nombre"),
        supabase.from("servicios").select("id,fecha,area,funcion,sala,pax,ods(nombre_reserva)").order("fecha", { ascending: false }).limit(200),
        supabase.from("coccion").select("producto,temperatura,min_sin_aire,min_con_aire").order("producto"),
        supabase.from("gramajes").select("producto,gramos").order("producto"),
      ]);
      // La cocina solo encuentra los eventos de hojas publicadas.
      let publicados: Set<string | null> | null = null;
      if (!esAdmin) {
        const h = await supabase.from("hojas_produccion").select("id").eq("estado", "publicada").order("semana_inicio", { ascending: false }).limit(12);
        const ids = ((h.data ?? []) as { id: string }[]).map((x) => x.id);
        const l = ids.length ? await supabase.from("hoja_lineas").select("servicio_id").in("hoja_id", ids) : { data: [] };
        publicados = new Set(((l.data ?? []) as { servicio_id: string | null }[]).map((x) => x.servicio_id));
      }
      if (!vivo) return;
      const recetas = (r.data ?? []) as Receta[];
      const secciones: [string, string, NombreIcono, boolean?][] = [
        ["Panel", "/panel", "panel"], ["Coffee · hoja de producción", "/coffee", "coffee"], ["Coffee · totales de la semana", "/coffee?vista=totales", "coffee"],
        ["Coffee · pedidos", "/coffee?vista=pedidos", "coffee", true], ["Hojas de producción de eventos", "/hojas", "hojas"], ["Fichas técnicas", "/fichas", "fichas"], ["Gramajes", "/fichas?vista=gramajes", "cocina"], ["Tiempos de cocción", "/fichas?vista=coccion", "reloj"],
        ["Órdenes de servicio", "/admin/ordenes", "ordenes", true], ["Usuarios", "/admin/usuarios", "usuarios", true],
      ];
      setIndice([
        ...recetas.map((x) => ({ grupo: "Fichas técnicas", titulo: x.nombre, detalle: "Abrir ficha", a: `/fichas?receta=${x.id}`, icono: "fichas" as const })),
        ...((g.data ?? []) as { producto: string; gramos: number }[]).map((x) => ({
          grupo: "Gramajes",
          titulo: x.producto,
          detalle: `${x.gramos} g cada uno`,
          a: "/fichas?vista=gramajes",
          icono: "cocina" as const,
        })),
        ...((c.data ?? []) as Coccion[]).map((x) => ({
          grupo: "Cocción",
          titulo: x.producto,
          detalle: [x.temperatura ? `${x.temperatura} °C` : "", x.min_sin_aire ? `${x.min_sin_aire} min sin aire` : "", x.min_con_aire ? `${x.min_con_aire} min con aire` : ""].filter(Boolean).join(" · "),
          a: "/fichas?vista=coccion",
          icono: "reloj" as const,
        })),
        ...((i.data ?? []) as Ingrediente[]).flatMap((x) => {
          const receta = recetas.find((y) => y.id === x.receta_id);
          return receta ? [{ grupo: "Ingredientes", titulo: x.nombre, detalle: `En ${receta.nombre}`, a: `/fichas?receta=${receta.id}`, icono: "cocina" as const }] : [];
        }),
        ...((s.data ?? []) as unknown as Servicio[]).filter((x) => !publicados || publicados.has(x.id)).map((x) => ({
          grupo: "Eventos",
          titulo: x.ods?.nombre_reserva ?? x.funcion,
          detalle: [fechaCorta(x.fecha), x.sala, x.pax ? `${x.pax} pax` : ""].filter(Boolean).join(" · "),
          a: x.area === "eventos" ? `/hojas?semana=${lunesDe(x.fecha)}` : `/coffee?semana=${lunesDe(x.fecha)}`,
          icono: (x.area === "eventos" ? "hojas" : "coffee") as NombreIcono,
        })),
        ...secciones.filter(([, , , soloAdmin]) => esAdmin || !soloAdmin).map(([titulo, a, icono]) => ({ grupo: "Ir a", titulo, detalle: "", a, icono })),
      ]);
    })();
    return () => {
      vivo = false;
    };
  }, [esAdmin]);

  const resultados = useMemo(() => {
    const palabras = plano(texto).split(/\s+/).filter(Boolean);
    if (!palabras.length) return (indice ?? []).filter((r) => r.grupo === "Ir a" || r.grupo === "Fichas técnicas");
    return (indice ?? []).filter((r) => {
      const t = plano(`${r.titulo} ${r.detalle}`);
      return palabras.every((p) => t.includes(p));
    }).slice(0, 30);
  }, [indice, texto]);

  const abrir = (r?: Resultado) => {
    if (!r) return;
    ir(r.a);
    alCerrar();
  };

  const tecla = (e: KeyboardEvent) => {
    if (e.key === "Escape") alCerrar();
    else if (e.key === "Enter") abrir(resultados[activo]);
    else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const n = resultados.length;
      if (n) setActivo((a) => (a + (e.key === "ArrowDown" ? 1 : n - 1)) % n);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-stone-950/55 p-3 pt-[8vh] print:hidden" onMouseDown={(e) => e.target === e.currentTarget && alCerrar()}>
      <div role="dialog" aria-label="Buscador" className="tarjeta flex max-h-[80vh] w-full max-w-xl flex-col overflow-hidden" onKeyDown={tecla}>
        <div className="flex items-center gap-3 border-b border-stone-200 px-4">
          <Icono nombre="buscar" className="h-5 w-5 text-cobre-600" />
          <input
            ref={campo} value={texto} placeholder="Receta, ingrediente, cliente o sala…"
            aria-label="Buscar"
            onChange={(e) => {
              setTexto(e.target.value);
              setActivo(0);
            }}
            className="min-h-14 flex-1 bg-transparent text-base outline-none"
          />
          <button onClick={alCerrar} className="rounded-lg p-2 text-stone-500 hover:bg-stone-100" aria-label="Cerrar buscador">
            <Icono nombre="cerrar" />
          </button>
        </div>
        <ul className="overflow-y-auto p-2">
          {!indice && <li className="p-4 text-sm text-stone-500">Cargando…</li>}
          {indice && !resultados.length && <li className="p-4 text-sm text-stone-500">No hay nada con «{texto}».</li>}
          {resultados.map((r, i) => (
            <li key={`${r.grupo}-${r.titulo}-${r.detalle}-${i}`}>
              {(i === 0 || resultados[i - 1].grupo !== r.grupo) && <p className="sobretitulo px-3 pb-1 pt-3">{r.grupo}</p>}
              <button
                onClick={() => abrir(r)} onMouseEnter={() => setActivo(i)}
                className={`flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-left ${i === activo ? "bg-bosque-50" : ""}`}
              >
                <Icono nombre={r.icono} className="h-4 w-4 text-bosque-500" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-bold">{r.titulo}</span>
                  {r.detalle && <span className="block truncate text-xs text-stone-500">{r.detalle}</span>}
                </span>
                <Icono nombre="derecha" className="h-4 w-4 text-stone-400" />
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
