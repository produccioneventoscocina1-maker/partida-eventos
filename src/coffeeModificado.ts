// Coffee modificado: la orden de servicio trae la lista exacta de platos y de ahí sale la ficha de menú.
// Solo funciones puras. Usa los parámetros de coffees que ya dio el cocinero (hoja «Parámetros de coffees» y
// criterios de producción del 17/12); los tramos de pax (<50 = 100 %, 50-200 = %, >200 = base del 80 %) los aplica
// `cantidadLinea`. Aquí no se inventa ningún gramo: lo que no está en los parámetros ni en una receta, solo se cuenta en unidades.
import type { Receta, Unidad } from "./coffeeReglas";
import { grupoDeProducto } from "./totalesCoffee";

export const esCoffeeModificado = (texto: string | null | undefined) => /modificad|personaliz/i.test(texto ?? "");

/**
 * Coffee con menú propio: todo coffee de la orden que no se ha reconocido como uno de los tres establecidos
 * (Básico, Completo 1, Completo 2) se monta solo con sus platos. Se llama siempre sin ficha asignada, así que
 * da igual que el nombre diga «completo» («Coffee Break Completo» con otros platos también es propio): lo que
 * decide es lo que lleva, y eso se compara con los tres establecidos al crear la ficha.
 */
export const esCoffeePropio = (texto: string | null | undefined) => !!texto?.trim();

export interface LineaFicha {
  orden: number; componente: string; unidad: Unidad; cantidad_por_pax: number; porcentaje: number;
  notas: string | null; receta_id: string | null; grupo: string;
}

const sinTildes = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/**
 * Porcentaje de producción por tipo de producto (criterios de producción):
 * torrijas, chía, muffins y tartas 65 %; donuts y bollería 70 %; bocadillos, cookies y fruta 100 %.
 * Lo que no figura en los criterios (p. ej. las tostas de arroz) se deja al 100 % y se avisa.
 */
const PORCENTAJE_GRUPO: Record<string, number> = {
  "Tarta y muffins": 0.65, "Bollería dulce": 0.7, "Bollería salada": 0.7,
};
const PARECE_BOCADILLO = /bocadillo|focaccia|chapat|baguette|wrap|flauta|sandwich|pretzel/;

export function lineasDeCoffeeModificado(
  platos: string[], recetas: Pick<Receta, "id" | "nombre">[], pax?: number | null,
): { lineas: LineaFicha[]; sinReceta: string[] } {
  const receta = (nombre: string) => recetas.find((r) => sinTildes(r.nombre) === sinTildes(nombre))?.id ?? null;
  const lineas: LineaFicha[] = [];
  const revisar: string[] = [];
  let orden = 0;
  // «50X Chapatita…» para 25 personas: la orden pide 50 en total, o sea 2 por persona (todo lo del plato se multiplica)
  let factor = 1;
  let aviso = "";
  const poner = (componente: string, unidad: Unidad, cantidad: number, porcentaje: number, notas: string | null = null, receta_id: string | null = null, fijo?: number) => {
    cantidad = Math.round(cantidad * factor * 1e4) / 1e4;
    if (aviso) notas = notas ? `${notas} · ${aviso}` : aviso;
    const igual = lineas.find((l) => l.componente === componente && l.unidad === unidad && l.receta_id === receta_id);
    if (igual) { igual.cantidad_por_pax = Math.round((igual.cantidad_por_pax + cantidad) * 1e4) / 1e4; return; }
    // el orden va de 10 en 10: el adorno de una línea (p. ej. «Frutos rojos» bajo la chía) usa el número siguiente y no se mezcla con la línea de debajo
    lineas.push({ orden: (fijo ?? ++orden) * 10, componente, unidad, cantidad_por_pax: cantidad, porcentaje, notas, receta_id, grupo: grupoDeProducto(componente) });
  };

  for (const bruto of platos) {
    let plato = bruto.trim().replace(/\s+/g, " ");
    factor = 1; aviso = "";
    // «50X Chapatita…» o «X16 Cookies…»: la cantidad va antes o después de la X
    const pedido = plato.match(/^(?:(\d+)\s*[xX]|[xX]\s*(\d+))\s+(\S.*)$/);
    if (pedido) {
      const cuantos = pedido[1] ?? pedido[2];
      plato = pedido[3];
      if (pax && pax > 0) {
        factor = Number(cuantos) / pax;
        if (factor !== 1) aviso = `la orden pide ${cuantos} para ${pax} pax`;
      }
    }
    const t = sinTildes(plato);
    if (!plato) continue;
    // El Cola-Cao en sobre es del hotel, no se produce (pedido del usuario, 29-12).
    if (/cola\s*-?\s*cao/.test(t)) continue;
    if (/^cookies?\b/.test(t)) {
      // «Cookies 3 chocolates» es la del menú; una cookie de otro sabor (chocolate blanco y frambuesa, nueces…) lleva su propio nombre (29-12).
      const delMenu = /^cookies?$/.test(t) || /(3|tres) chocolates/.test(t);
      poner(delMenu ? "Cookies 3 chocolates" : plato, "ud", 1, 1, null, null, 12);
    } else if (/^fruta/.test(t)) {
      poner("Fruta", "ud", 1, 1, null, receta("Fruta de temporada"), 13);
    } else if (/chia/.test(t)) {
      poner("Vasito de chía", "ud", 1, 0.65, null, receta("Vasitos de chía"));
    } else if (/focaccia.*queso crema/.test(t)) {
      poner("Mini focaccia", "ud", 1, 1);
      poner("Relleno de queso crema, piquillo, nueces y hierbas", "g", 40, 1, "40 g por mini focaccia", receta("Ensalada de queso crema"));
    } else if (/philly/.test(t)) {
      poner("Flautas", "ud", 1, 1, "Mini bocadillo");
      poner("Philly steak", "ud", 1, 1, null, receta("Relleno Philly steak"));
    } else if (/sandwich/.test(t)) {
      // Sándwich (cocina, 26-12): 2 panes de molde, 3 lonchas de pavo cocido, 1 loncha de queso emmental, 2 rodajas de tomate,
      // 20 g de lechuga o mezclum y 10 g de miel-mostaza. Va como receta, igual que la chía y la fruta.
      poner("Sándwich de pavo, queso y vegetales", "ud", 1, 1, null, receta("Sándwich de pavo, queso y vegetales"));
    } else if (/bolleria variada/.test(t)) {
      // Bollería variada (cocina, 26-12): 50 % croissants, 25 % napolitanas de chocolate y 25 % de crema.
      poner("Croissants", "ud", 0.5, 0.7, "50 % de la bollería variada");
      poner("Napolitanas de chocolate", "ud", 0.25, 0.7, "25 % de la bollería variada");
      poner("Napolitanas de crema", "ud", 0.25, 0.7, "25 % de la bollería variada");
    } else if (/queso semicurado/.test(t)) {
      // Bocatín de queso semicurado (cocina, 26-12): pan flauta con un librito de 3 cuñas de queso semicurado.
      poner("Flautas", "ud", 1, 1, "Mini bocadillo");
      poner("Queso semicurado (cuñas)", "ud", 3, 1, "Librito: 3 cuñas por bocadillo");
      poner("Aceite de oliva", "g", 5, 1, "5 g por bocadillo");
    } else if (/librito|pavo.*brie/.test(t)) {
      poner("Flautas", "ud", 1, 1, "Mini bocadillo");
      poner("Librito de jamón de pavo y queso brie", "ud", 1, 1, null, receta("Relleno librito de pavo y brie"));
    } else if (/atun/.test(t) && /bocadillo|bocatin|pretzel|bretzel/.test(t) && !/tosta|pasta/.test(t)) {
      // Mini bocadillo de ensalada de atún (cocina, 26-12): pan mini pretzel y 20 g de ensalada de atún de relleno.
      // La receta de la ensalada de atún la entregará el cocinero: hasta entonces solo se cuentan los 20 g.
      poner("Mini pretzel", "ud", 1, 1, "Pan del mini bocadillo");
      poner("Ensalada de atún", "g", 20, 1, "20 g de relleno por bocadillo", receta("Ensalada de atún"));
      if (!receta("Ensalada de atún")) revisar.push(`${plato} (falta la receta de la ensalada de atún: de momento solo se cuentan los 20 g por bocadillo)`);
    } else if (/chap\w*.*(jamon|tumaca)/.test(t)) {
      // «chapata», «chapta» (la orden a veces la escribe mal) y «chapatita»
      poner("Mini chapata", "ud", 1, 1);
      poner("Jamón ración", "ud", 1, 1, "1 ración = 2 lonchas");
      poner("Tumaca", "g", 10, 1, "10 g por bocadillo");
    } else if (/calamar/.test(t)) {
      // Chapatita de calamares (cocina, 26-12): mini chapata + 2 anillas de calamar + 10 g de alioli de lima por bocadillo.
      poner("Mini chapata", "ud", 1, 1);
      poner("Anillas de calamar", "ud", 2, 1, "2 anillas por bocadillo");
      poner("Alioli de lima", "g", 10, 1, "10 g por bocadillo");
    } else if (/pincho.*tortilla|tortilla.*pincho/.test(t)) {
      // Pincho de tortilla (cocina, 26-12 y 29-12): NO es la flauta de tortilla. 1 ud + alioli 2 g + piquillo 3 g, sin pan.
      poner("Pincho de tortilla", "ud", 1, 1);
      poner("Alioli", "g", 2, 1, "Un punto de alioli por pincho");
      poner("Pimiento de piquillo", "g", 3, 1, "3 g por pincho");
    } else if (/tortilla/.test(t)) {
      // Como el coffee «Sabor y Tradición»: flauta de tortilla con mayo-piquillo.
      poner("Flautas", "ud", 1, 1, "Mini baguette de tortilla");
      poner("Tortilla ración", "racion", 1, 1);
      poner("Mayo piquillo", "g", 10, 1, "10 g por bocadillo", receta("Mayo-piquillo"));
    } else if (/dots/.test(t)) {
      // Los nombres de la carta: «Mini dots de bombón» y «Mini dots classic»
      // son bollería dulce: 70 % (criterios de producción)
      poner(/bomb/.test(t) ? "Mini dots de bombón" : /class|clasic/.test(t) ? "Mini dots classic" : plato, "ud", 1, PORCENTAJE_GRUPO["Bollería dulce"]);
    } else if (/torrija/.test(t)) {
      poner("Mini torrijas", "ud", 1, 0.65);
      if (/mascarpone/.test(t)) poner("Mousse de mascarpone", "g", 10, 0.65, "10 g por torrija");
    } else if (/caprese|mozzarella/.test(t)) {
      // Mozzarella y tomate 2 rodajas, pesto 10 g, rúcula 5 g; la tosta se cuenta aparte.
      poner(plato, "ud", 1, 1);
      poner("Mozzarella (rodajas)", "ud", 2, 1, "2 rodajas por unidad");
      poner("Tomate (rodajas)", "ud", 2, 1, "2 rodajas por unidad");
      poner("Pesto", "g", 10, 1, "10 g por unidad");
      poner("Rúcula", "g", 5, 1, "5 g por unidad");
      if (/arroz/.test(t)) revisar.push(`${plato} (las tostas de arroz no están en los criterios: se producen al 100 %)`);
    } else if (/bagel|beagle/.test(t)) {
      poner(plato, "ud", 2, 1, "2 unidades por persona");
    } else if (/humus|hummus/.test(t)) {
      poner("Humus", "g", 50, 1, "50 g por persona");
    } else if (/carpaccio|cebolla caramelizada/.test(t)) {
      poner("Pan del bocadillo", "ud", 1, 1);
      if (/carpaccio/.test(t)) poner("Carpaccio de ternera", "g", 40, 1, "40 g por bocadillo");
      if (/cebolla caramelizada/.test(t)) poner("Cebolla caramelizada", "g", 20, 1, "20 g por bocadillo");
      revisar.push(`${plato} (la orden no dice el pan: revisa la línea «Pan del bocadillo»)`);
    } else if (/ensalada de pollo/.test(t)) {
      poner("Pan del bocadillo", "ud", 1, 1);
      poner("Ensalada de pollo", "g", 40, 1, "40 g por bocadillo", receta("Ensalada de pollo"));
      revisar.push(`${plato} (la orden no dice el pan: revisa la línea «Pan del bocadillo»)`);
    } else {
      const grupo = grupoDeProducto(plato);
      poner(plato, "ud", 1, PORCENTAJE_GRUPO[grupo] ?? 1);
      if (grupo === "Saludables") revisar.push(`${plato} (no está en los criterios: se produce al 100 %)`);
      if (PARECE_BOCADILLO.test(t)) revisar.push(`${plato} (sin receta de relleno: solo se cuentan unidades)`);
    }
  }
  return { lineas: lineas.sort((a, b) => a.orden - b.orden), sinReceta: revisar };
}

/** «HTRI TRAINING EUROPE 13-17 ABR 26» -> «HTRI TRAINING EUROPE» (hasta la primera palabra con cifras, máx. 3). */
export function clienteCorto(nombre: string | null | undefined): string {
  const palabras = (nombre ?? "").trim().split(/\s+/).filter(Boolean);
  const hasta = palabras.findIndex((p) => /\d/.test(p));
  return (hasta === -1 ? palabras : palabras.slice(0, hasta)).slice(0, 3).join(" ") || "Evento";
}
