// Convierte lo leído de la ODS en servicios listos para guardar:
// clasifica en Coffees / Eventos / Mesas, busca la ficha de menú y genera alertas.
import { normalizar, type OdsParseada } from "./ods";
import { esCoffeePropio } from "./coffeeModificado";
import { esPlatoDeLaOrden } from "./comparaMenu";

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

export type Temporada = "verano" | "invierno";

/** Del 21 de marzo al 21 de septiembre es «verano» (primavera y verano); del 22 de septiembre al 20 de marzo, «invierno» (otoño e invierno). */
export function temporadaDe(fecha: string): Temporada {
  const [, m, d] = fecha.split("-").map(Number);
  const md = m * 100 + d;
  return md >= 321 && md <= 921 ? "verano" : "invierno";
}

const RE_ESTACIONAL = /(?:^|:\s*)(verano|invierno)\s*:\s*(.+)$/i;

/** Platos de la orden marcados «Verano: …» o «Invierno: …». */
export function platosEstacionales(platos: string[]): { temporada: Temporada; texto: string }[] {
  const out: { temporada: Temporada; texto: string }[] = [];
  for (const p of platos) {
    const m = p.match(RE_ESTACIONAL);
    if (m) out.push({ temporada: m[1].toLowerCase() as Temporada, texto: m[2].trim() });
  }
  return out;
}

/**
 * Grupos de la ficha que NO se producen ese día: los que corresponden a un plato de la otra temporada
 * (el grupo «Caldo de cocido con su bola» de la ficha ↔ «Invierno: Caldo de cocido con su bola» de la orden).
 */
export function gruposFueraDeTemporada(fecha: string, platos: string[], grupos: (string | null)[]): Set<string> {
  const hoy = temporadaDe(fecha);
  const fuera = new Set<string>();
  const otras = platosEstacionales(platos).filter((p) => p.temporada !== hoy).map((p) => normalizar(p.texto));
  const propias = platosEstacionales(platos).filter((p) => p.temporada === hoy).map((p) => normalizar(p.texto));
  for (const g of grupos) {
    if (!g) continue;
    const ng = normalizar(g);
    if (ng.length < 5) continue;
    const casa = (t: string) => t.includes(ng) || ng.includes(t);
    if (otras.some(casa) && !propias.some(casa)) fuera.add(g);
  }
  return fuera;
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
        // De la orden solo interesa la comida: un coffee que solo figura en la agenda (p. ej. «Coffee Station») y no trae
        // menú no tiene nada que producir, así que no entra en Coffee. Si hiciera falta, se elige el área a mano.
        if (area === "coffees") {
          area = null;
          alertas.push({ severidad: "info", codigo: "coffee_sin_comida", mensaje: "Sale en la agenda como coffee pero la orden no trae ningún menú de comida: no entra en producción. Si lo necesitas, elige el área Coffees." });
        }
      } else if (!menuId) {
        alertas.push(
          area === "coffees"
            ? esCoffeePropio(b.menuTexto)
              ? { severidad: "info", codigo: "coffee_modificado", mensaje: "Coffee con menú propio (modificado): al guardar y abrir la semana en Coffee se crea su ficha «Coffee modificado · …» con los platos de la orden." }
              : { severidad: "info", codigo: "coffee_pendiente", mensaje: "Coffee break sin menú reconocido: elige su menú en la pestaña Coffee." }
            : { severidad: "aviso", codigo: "menu_sin_ficha", mensaje: `No hay ficha de producción para el menú "${b.menuTexto}".` },
        );
      }

      // Un servicio de Eventos sin menú reconocido y sin ningún plato en la orden (finger, vino español, cóctel…) no se toma en cuenta
      // (pedido del usuario, 28-12). Si trae platos, entra y se le hace su ficha al abrir la semana.
      if (area === "eventos" && !menuId && !(b?.platos ?? []).some((p) => esPlatoDeLaOrden(p.texto))) {
        area = null;
        alertas.push({ severidad: "info", codigo: "eventos_sin_menu", mensaje: "La orden no trae menú ni platos para este servicio: no entra en producción. Si lo necesitas, elige el área Eventos." });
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
      const intol = [s.intolerancias, ods.intolerancias]
        .filter((t, n, a): t is string => !!t && a.findIndex((u) => u === t) === n)
        .join(" | ") || null;
      if (intol)
        alertas.push({ severidad: "aviso", codigo: "intolerancias", mensaje: `Intolerancias / alergias: ${intol}` });
      if (s.notas) {
        alertas.push({
          severidad: RE_DUDOSO.test(s.notas) ? "aviso" : "info",
          codigo: RE_DUDOSO.test(s.notas) ? "pax_dudoso" : "nota_cocina",
          mensaje: `Nota de la ODS: ${s.notas}`,
        });
      }
      if (b?.platos.some((p) => /^(verano|invierno)\s*:/i.test(p.texto))) {
        const t = temporadaDe(s.fecha);
        const propios = platosEstacionales(b.platos.map((p) => p.texto)).filter((p) => p.temporada === t).map((p) => p.texto);
        alertas.push({
          severidad: "info", codigo: "opciones_estacionales",
          mensaje: `Temporada de ${s.fecha.split("-").reverse().join("/")}: ${t}. Se produce: ${propios.join("; ") || "—"}. Los platos de la otra temporada no se cuentan.`,
        });
      }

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
