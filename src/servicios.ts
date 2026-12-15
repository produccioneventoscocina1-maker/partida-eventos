// Convierte lo leído de la ODS en servicios listos para guardar:
// clasifica en Coffees / Eventos / Mesas, busca la ficha de menú y genera alertas.
import { normalizar, type OdsParseada } from "./ods";

export type Area = "coffees" | "eventos" | "mesas";
export type Severidad = "info" | "aviso" | "error";

export interface Regla { patron: string; area: Area; prioridad: number }
export interface Equivalencia { texto_ods: string; menu_id: string | null; area: Area | null }
export interface MenuFicha { id: string; nombre: string; area: Area }

export interface AlertaServicio { severidad: Severidad; codigo: string; mensaje: string }

export interface ServicioPreparado {
  clave: string; // identificador temporal para la pantalla
  fecha: string;
  horaInicio: string;
  horaFin: string;
  funcion: string;
  sala: string;
  pax: number | null;
  paxAgenda: number | null;
  estado: "DEF" | "TEN" | null;
  area: Area | null;
  menuTexto: string | null;
  menuId: string | null;
  intolerancias: string | null;
  notas: string | null;
  platos: string[];
  alertas: AlertaServicio[];
}

function coincide(patron: string, texto: string): boolean {
  const p = normalizar(patron.replace(/%/g, " "));
  return p.length > 0 && texto.includes(p);
}

export function clasificar(texto: string, reglas: Regla[]): Area | null {
  const t = normalizar(texto);
  const orden = [...reglas].sort((a, b) => a.prioridad - b.prioridad);
  for (const r of orden) if (coincide(r.patron, t)) return r.area;
  return null;
}

export function buscarMenu(menuTexto: string, eq: Equivalencia[]): Equivalencia | null {
  const t = normalizar(menuTexto);
  let mejor: Equivalencia | null = null;
  let mejorLen = 0;
  for (const e of eq) {
    const n = normalizar(e.texto_ods);
    if (n && t.includes(n) && n.length > mejorLen) {
      mejor = e;
      mejorLen = n.length;
    }
  }
  return mejor;
}

const RE_DUDOSO = /no creen|aproxim|posible|podr[ií]an?|a confirmar|por confirmar|\bsobre\b.*\d+|llegar[aá]n? menos/i;

export function prepararServicios(
  ods: OdsParseada,
  reglas: Regla[],
  equivalencias: Equivalencia[],
  menus: MenuFicha[],
): ServicioPreparado[] {
  const out: ServicioPreparado[] = [];
  let n = 0;

  for (const s of ods.servicios) {
    const bloques = s.bloques.length ? s.bloques : [null];
    const sumaPax = s.bloques.reduce((a, b) => a + b.pax, 0);

    for (const b of bloques) {
      const alertas: AlertaServicio[] = [];
      const pax = b ? b.pax : s.paxAgenda;
      const menuTexto = b ? b.menuTexto : null;

      // --- ficha de menú y clasificación
      let area: Area | null = null;
      let menuId: string | null = null;
      let eq: Equivalencia | null = null;
      if (menuTexto) {
        eq = buscarMenu(menuTexto, equivalencias);
        if (eq?.menu_id) {
          menuId = eq.menu_id;
          area = eq.area ?? menus.find((m) => m.id === eq!.menu_id)?.area ?? null;
        }
      }
      if (!area) area = clasificar(`${s.funcion} ${menuTexto ?? ""}`, reglas);
      if (!area && s.montaje) {
        area = clasificar(s.montaje, reglas);
        if (area)
          alertas.push({
            severidad: "aviso", codigo: "clasificado_por_montaje",
            mensaje: `No se pudo clasificar por el nombre; se ha clasificado como "${area}" por el montaje (${s.montaje}). Confírmalo.`,
          });
      }
      if (!area)
        alertas.push({
          severidad: "aviso", codigo: "sin_clasificacion",
          mensaje: `No se ha podido clasificar "${s.funcion}" en Coffees, Eventos ni Mesas. Elige el área o déjalo sin producción.`,
        });

      // --- menú
      if (!b) {
        alertas.push({ severidad: "aviso", codigo: "sin_menu", mensaje: "Este servicio no tiene menú en la sección de comida de la ODS." });
      } else if (!menuId) {
        alertas.push(
          area === "coffees"
            ? { severidad: "info", codigo: "coffee_pendiente", mensaje: "Coffee break: se calculará con las reglas de coffee break (siguiente paso)." }
            : { severidad: "aviso", codigo: "menu_sin_ficha", mensaje: `No hay ficha de producción para el menú "${b.menuTexto}".` },
        );
      }

      // --- pax
      if (pax == null || pax <= 0)
        alertas.push({ severidad: "error", codigo: "sin_pax", mensaje: "No se ha encontrado el número de personas (PAX)." });
      if (b && s.paxAgenda != null) {
        if (s.bloques.length === 1 && b.pax !== s.paxAgenda)
          alertas.push({
            severidad: "aviso", codigo: "pax_distinto",
            mensaje: `La agenda indica ${s.paxAgenda} pax y el menú ${b.pax}. Revisa cuál es el correcto.`,
          });
        if (s.bloques.length > 1 && sumaPax !== s.paxAgenda)
          alertas.push({
            severidad: "aviso", codigo: "pax_suma",
            mensaje: `La agenda indica ${s.paxAgenda} pax, pero los menús suman ${sumaPax} (${s.bloques.map((x) => x.pax).join(" + ")}).`,
          });
      }

      // --- estado, intolerancias, notas
      if (s.estado === "TEN")
        alertas.push({ severidad: "aviso", codigo: "estado_tentativo", mensaje: "Servicio TENTATIVO (TEN): aún no está confirmado." });
      const intol = [s.intolerancias, ods.intolerancias].filter(Boolean).join(" | ") || null;
      if (intol)
        alertas.push({ severidad: "aviso", codigo: "intolerancias", mensaje: `Intolerancias / alergias: ${intol}` });
      if (s.notas) {
        alertas.push({
          severidad: RE_DUDOSO.test(s.notas) ? "aviso" : "info",
          codigo: RE_DUDOSO.test(s.notas) ? "pax_dudoso" : "nota_cocina",
          mensaje: `Nota de la ODS: ${s.notas}`,
        });
      }
      if (b?.platos.some((p) => /^(verano|invierno)\s*:/i.test(p.texto)))
        alertas.push({ severidad: "aviso", codigo: "opciones_estacionales", mensaje: "El menú tiene platos de verano/invierno: elige cuál se produce." });

      out.push({
        clave: `${s.fecha}-${s.horaInicio}-${n++}`,
        fecha: s.fecha, horaInicio: s.horaInicio, horaFin: s.horaFin,
        funcion: s.funcion, sala: b?.sala ?? s.sala, pax, paxAgenda: s.paxAgenda,
        estado: s.estado === "DEF" || s.estado === "TEN" ? s.estado : null,
        area, menuTexto, menuId,
        intolerancias: intol, notas: s.notas,
        platos: b ? b.platos.map((p) => (p.seccion ? `${p.seccion}: ${p.texto}` : p.texto)) : [],
        alertas,
      });
    }
  }
  return out;
}
