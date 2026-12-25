// Decide qué hacer con cada servicio al releer una orden ya guardada (lógica pura, sin base de datos).
import { normalizar } from "./ods";
import type { Area, ServicioPreparado } from "./servicios";

export interface ServicioViejo {
  id: string; fecha: string; hora_inicio: string | null; sala: string | null; funcion: string | null;
  menu_id: string | null; area: Area | null; area_confirmada: boolean; platos: string[];
}

export interface PlanRelectura {
  mantener: { viejo: ServicioViejo; nuevo: ServicioPreparado; menuId: string | null; area: Area | null }[];
  quitar: ServicioViejo[];
  anadir: ServicioPreparado[];
}

const hhmm = (t: string | null | undefined) => (t ?? "").slice(0, 5);

/**
 * Empareja los servicios guardados con los recién leídos (misma fecha y hora; mejor si también coincide la sala o la función)
 * y decide qué ficha y qué área conserva cada uno.
 * `fichasAuto`: fichas «Coffee modificado · …» creadas solas desde una orden (se rehacen si los platos cambian).
 */
export function planificarRelectura(viejos: ServicioViejo[], nuevos: ServicioPreparado[], fichasAuto: Set<string>): PlanRelectura {
  const usados = new Set<string>();
  const pares = new Map<ServicioPreparado, ServicioViejo>();
  const buscar = (n: ServicioPreparado, ok: (v: ServicioViejo) => boolean) =>
    viejos.find((v) => !usados.has(v.id) && v.fecha === n.fecha && hhmm(v.hora_inicio) === n.horaInicio && ok(v));
  const tomar = (n: ServicioPreparado, v: ServicioViejo | undefined) => {
    if (!v) return;
    usados.add(v.id);
    pares.set(n, v);
  };
  for (const n of nuevos) tomar(n, buscar(n, (v) => normalizar(v.sala ?? "") === normalizar(n.sala)));
  for (const n of nuevos) if (!pares.has(n)) tomar(n, buscar(n, (v) => normalizar(v.funcion ?? "") === normalizar(n.funcion)));
  for (const n of nuevos) {
    if (pares.has(n)) continue;
    const candidatos = viejos.filter((v) => !usados.has(v.id) && v.fecha === n.fecha && hhmm(v.hora_inicio) === n.horaInicio);
    if (candidatos.length === 1) tomar(n, candidatos[0]);
  }

  const mantener: PlanRelectura["mantener"] = [];
  for (const [nuevo, viejo] of pares) {
    let menuId = nuevo.menuId;
    if (!menuId && viejo.menu_id) {
      // se conserva la ficha que ya tenía (la puso alguien a mano o la sacó la clasificación), salvo que sea
      // una ficha automática hecha con platos que ya no son los de la orden: entonces se rehace sola.
      const platosCambian = viejo.platos.join("¦") !== nuevo.platos.join("¦");
      menuId = fichasAuto.has(viejo.menu_id) && platosCambian ? null : viejo.menu_id;
    }
    mantener.push({ viejo, nuevo, menuId, area: viejo.area_confirmada ? viejo.area : nuevo.area });
  }
  return {
    mantener,
    quitar: viejos.filter((v) => !usados.has(v.id)),
    anadir: nuevos.filter((n) => !pares.has(n)),
  };
}

