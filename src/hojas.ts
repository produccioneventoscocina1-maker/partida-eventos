// Cálculo de cantidades y relleno de las plantillas Excel oficiales.
// El Excel se rellena editando directamente su XML, para no perder ni un detalle de formato.
import JSZip from "jszip";

export interface LineaMenu {
  id: string;
  fila: number; // fila de la plantilla
  grupo: string | null;
  componente: string;
  unidad: string;
  cantidad: number; // por pax (g o ud)
  porcentaje: number;
  divisor: number;
  /** posición del plato en la ficha (solo se usa para ordenar el Excel de una ficha modificada) */
  orden?: number;
}

/** cantidad = pax x cantidad por pax x porcentaje / divisor (igual que las fórmulas del Excel) */
export function calcular(pax: number, l: { cantidad: number; porcentaje: number; divisor: number }): number {
  return Math.round(((pax * l.cantidad * l.porcentaje) / l.divisor) * 1e6) / 1e6;
}

export interface ColumnaServicio {
  fecha: string; // AAAA-MM-DD
  horaInicio: string;
  evento: string;
  pax: number;
  /** cantidad final de cada fila de la plantilla (la calculada, o la ajustada a mano) */
  finales: Record<number, number>;
  calculadas: Record<number, number>;
}

const COL_PAX = ["E", "G", "I", "K"];
const COL_TOTAL = ["F", "H", "J", "L"];

function esc(t: string) {
  return t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function celda(xml: string, ref: string, fn: (attrs: string, inner: string) => string): string {
  const re = new RegExp(`<c r="${ref}"([^>]*?)(?:/>|>([\\s\\S]*?)</c>)`);
  const m = xml.match(re);
  if (!m) return xml;
  return xml.replace(re, () => fn(m[1] ?? "", m[2] ?? ""));
}
const sinTipo = (a: string) => a.replace(/\s+t="[^"]*"/, "");
const num = (n: number) => String(Math.round(n * 1e6) / 1e6);

function ponerTexto(xml: string, ref: string, texto: string) {
  return celda(xml, ref, (a) => `<c r="${ref}"${sinTipo(a)} t="inlineStr"><is><t xml:space="preserve">${esc(texto)}</t></is></c>`);
}
function ponerNumero(xml: string, ref: string, n: number) {
  return celda(xml, ref, (a) => `<c r="${ref}"${sinTipo(a)}><v>${num(n)}</v></c>`);
}
/** Actualiza el valor guardado de una celda con fórmula; si se ajustó a mano, quita la fórmula cuando es seguro. */
function ponerResultado(xml: string, ref: string, n: number, ajustada: boolean) {
  return celda(xml, ref, (a, inner) => {
    const f = inner.match(/<f[^>]*?(?:\/>|>[\s\S]*?<\/f>)/)?.[0] ?? "";
    const esMaestra = /<f[^>]*\bref=/.test(f);
    const conservar = f && !(ajustada && !esMaestra);
    return `<c r="${ref}"${sinTipo(a)}>${conservar ? f : ""}<v>${num(n)}</v></c>`;
  });
}

function fechaCorta(iso: string) {
  const [, m, d] = iso.split("-");
  return `${d}/${m}`;
}

/** Plato que no tiene fila en la plantilla (plato nuevo de una ficha modificada): se añade como una fila más de su grupo. */
export interface LineaNueva {
  grupo: string | null;
  componente: string;
  unidad: string;
  cantidad: number;
  porcentaje: number;
  divisor: number;
  /** cantidad final / calculada para cada servicio (en el mismo orden que las columnas) */
  finales: number[];
  calculadas: number[];
  /** posición del plato en la ficha (solo se usa para ordenar el Excel de una ficha modificada) */
  orden?: number;
}

const filaVacia = (xml: string, n: number) => {
  const m = xml.match(new RegExp(`<row r="${n}"[^>]*?(?:/>|>([\\s\\S]*?)</row>)`));
  return !m || !/<v>|<is>/.test(m[1] ?? "");
};
const finDeFila = (xml: string, n: number) => {
  const ini = xml.indexOf(`<row r="${n}"`);
  if (ini < 0) return -1;
  const cierre = xml.indexOf(">", ini);
  return xml[cierre - 1] === "/" ? cierre + 1 : xml.indexOf("</row>", ini) + "</row>".length;
};

/**
 * Añade las filas de los platos nuevos justo debajo del último plato de su grupo (copiando su formato y sus fórmulas).
 * Solo si debajo hay sitio libre; si el grupo no es el último de la hoja, el plato va al final de la tabla con el nombre de su grupo.
 */
function agregarFilas(xml: string, base: LineaMenu[], nuevas: LineaNueva[], columnas: ColumnaServicio[]): { xml: string; filas: number[]; estiloA: string | null } {
  const filas: number[] = [];
  let estiloA: string | null = null;
  if (!nuevas.length || !base.length) return { xml, filas, estiloA };
  const ultimaTabla = Math.max(...base.map((l) => l.fila));
  const desplazadas = new Map<number, number>(); // última fila de cada ancla → filas añadidas debajo
  const rangos = new Map<string, { desde: number; hasta: number }>(); // filas de cada grupo nuevo
  for (const nv of nuevas) {
    const delGrupo = base.filter((l) => l.grupo && l.grupo === nv.grupo).map((l) => l.fila);
    const finGrupo = delGrupo.length ? Math.max(...delGrupo) : ultimaTabla;
    const ancla = ultimaTabla; // siempre debajo del final de la tabla, sin mover ninguna fila existente
    const delUltimoGrupo = finGrupo === ultimaTabla && delGrupo.length > 0; // si el grupo es el último, ya tiene su nombre
    // un grupo nuevo lleva su nombre solo en su primera fila (las demás se unen a ella)
    const claveGrupo = nv.grupo ?? "";
    const yaEtiquetado = rangos.has(claveGrupo);
    // un plato sin grupo propio (su grupo es su mismo nombre) no lleva etiqueta: su nombre ya sale en la columna B
    // (solo si es una fila suelta: un grupo de varias filas, como pincho + alioli + piquillo, sí lleva su nombre)
    const grupoEsElPlato = !!nv.grupo && nv.componente.startsWith(nv.grupo.replace(/…$/, "")) && nuevas.filter((x) => x.grupo === nv.grupo).length === 1;
    const etiqueta = delUltimoGrupo || yaEtiquetado || grupoEsElPlato ? null : nv.grupo;
    const ya = desplazadas.get(ancla) ?? 0;
    const n = ancla + 1 + ya;
    if (!filaVacia(xml, n)) continue; // no hay sitio libre debajo: se queda solo en pantalla
    const original = new RegExp(`<row r="${ancla}"[^>]*?(?:/>|>[\\s\\S]*?</row>)`).exec(xml)?.[0];
    if (!original) continue;

    // quita la fila vacía que hubiera en ese sitio y mete la copia justo debajo de la ancla (o de la anterior añadida)
    xml = xml.replace(new RegExp(`<row r="${n}"[^>]*?(?:/>|>[\\s\\S]*?</row>)`), "");
    const copia = original
      .replace(new RegExp(`\\b([A-Z]{1,2})${ancla}\\b`, "g"), `$1${n}`)
      .replace(`<row r="${ancla}"`, `<row r="${n}"`)
      .replace(/ thickBot="1"/, "");
    const pos = finDeFila(xml, n - 1);
    if (pos < 0) continue;
    xml = xml.slice(0, pos) + copia + xml.slice(pos);
    filas.push(n);
    estiloA ??= new RegExp(`<c r="A${n}"[^>]*?\\bs="(\\d+)"`).exec(xml)?.[1] ?? null;

    // contenido de la fila
    const col = nv.unidad === "g" ? "C" : "D";
    const sinValor = (ref: string) => { xml = celda(xml, ref, (a) => `<c r="${ref}"${sinTipo(a)}/>`); };
    sinValor(`A${n}`); sinValor(`C${n}`); sinValor(`D${n}`);
    if (etiqueta) xml = ponerTexto(xml, `A${n}`, etiquetaCorta(etiqueta));
    if (!delUltimoGrupo) {
      const r = rangos.get(claveGrupo);
      if (r) r.hasta = n; else rangos.set(claveGrupo, { desde: n, hasta: n });
    }
    xml = ponerTexto(xml, `B${n}`, nv.componente);
    xml = ponerNumero(xml, `${col}${n}`, nv.cantidad);
    let total = 0;
    COL_PAX.forEach((cp, k) => {
      const ct = COL_TOTAL[k];
      if (columnas[k]) {
        xml = ponerNumero(xml, `${cp}${n}`, columnas[k].pax);
        const fin = nv.finales[k] ?? 0;
        total += fin;
        const formula = `(${cp}${n}*${col}${n}${nv.porcentaje !== 1 ? `*${num(nv.porcentaje)}` : ""})${nv.divisor !== 1 ? `/${num(nv.divisor)}` : ""}`;
        xml = celda(xml, `${ct}${n}`, (a) => `<c r="${ct}${n}"${sinTipo(a)}><f>${formula}</f><v>${num(fin)}</v></c>`);
      }
    });
    xml = celda(xml, `M${n}`, (a) => `<c r="M${n}"${sinTipo(a)}><f>F${n}+H${n}+J${n}+L${n}</f><v>${num(total)}</v></c>`);

    // si el grupo tenía una celda combinada hasta la ancla, se alarga una fila
    if (delUltimoGrupo) xml = xml.replace(new RegExp(`<mergeCell ref="A(\\d+):A${n - 1}"/>`), (_m, a: string) => `<mergeCell ref="A${a}:A${n}"/>`);
    const dim = xml.match(/<dimension ref="([A-Z]+\d+):([A-Z]+)(\d+)"\/>/);
    if (dim && Number(dim[3]) < n) xml = xml.replace(dim[0], `<dimension ref="${dim[1]}:${dim[2]}${n}"/>`);
    desplazadas.set(ancla, ya + 1);
  }
  // los grupos nuevos de más de una fila: su nombre ocupa todas sus filas (celda combinada, como los demás grupos)
  const uniones = [...rangos.values()].filter((r) => r.hasta > r.desde).map((r) => `<mergeCell ref="A${r.desde}:A${r.hasta}"/>`);
  if (uniones.length) {
    if (/<mergeCells[^>]*>/.test(xml)) {
      xml = xml.replace(/<mergeCells count="(\d+)"/, (_m, c: string) => `<mergeCells count="${Number(c) + uniones.length}"`).replace("</mergeCells>", `${uniones.join("")}</mergeCells>`);
    } else {
      xml = xml.replace(/<\/sheetData>/, `</sheetData><mergeCells count="${uniones.length}">${uniones.join("")}</mergeCells>`);
    }
  }
  return { xml, filas, estiloA };
}

/**
 * Excel de una ficha modificada: las filas de la plantilla y las de los platos nuevos se colocan en el orden de la ficha
 * (el de la orden de servicio), como pide cocina. Se reescribe la tabla entera con el formato de las filas de la plantilla.
 * Devuelve null si la plantilla tiene algo que no se sabe recolocar (entonces se usa el método de añadir filas debajo).
 */
function reconstruirTabla(
  xml: string, base: LineaMenu[], nuevas: LineaNueva[], columnas: ColumnaServicio[], ocultas: Set<number>, estilos: { xml: string },
): { xml: string; filas: number[]; estiloA: string | null } | null {
  if (!base.length || base.some((l) => l.orden == null) || nuevas.some((n) => n.orden == null)) return null;
  if (/<conditionalFormatting|<dataValidation/.test(xml)) return null;
  const primera = Math.min(...base.map((l) => l.fila));
  const ultima = Math.max(...base.map((l) => l.fila));
  const filaXml = (n: number) => new RegExp(`<row r="${n}"[^>]*?(?:/>|>[\\s\\S]*?</row>)`).exec(xml)?.[0];
  const original = new Map<number, string>();
  for (let n = primera; n <= ultima; n++) { const f = filaXml(n); if (f) original.set(n, f); }
  for (const m of xml.matchAll(/<row r="(\d+)"/g)) if (Number(m[1]) > ultima && !filaVacia(xml, Number(m[1]))) return null;

  // celdas combinadas de la tabla: solo se saben recolocar las de grupo (A:A) y las de una fila entera (A:B)
  const quitar: string[] = [];
  const horizontales = new Set<number>();
  for (const m of xml.matchAll(/<mergeCell ref="([A-Z]+)(\d+):([A-Z]+)(\d+)"\/>/g)) {
    const f1 = Number(m[2]), f2 = Number(m[4]);
    if (f2 < primera || f1 > ultima) continue;
    if (m[1] === "A" && m[3] === "A") quitar.push(m[0]);
    else if (m[1] === "A" && m[3] === "B" && f1 === f2) { quitar.push(m[0]); horizontales.add(f1); }
    else return null;
  }

  type Item = { orden: number; seq: number; base?: LineaMenu; nueva?: LineaNueva };
  const items: Item[] = [
    ...base.filter((l) => !ocultas.has(l.fila)).map((l, i): Item => ({ orden: l.orden!, seq: i, base: l })),
    ...nuevas.map((n, i): Item => ({ orden: n.orden!, seq: 10000 + i, nueva: n })),
  ].sort((a, b) => a.orden - b.orden || a.seq - b.seq);
  if (!items.length) return null;
  const modelo = original.has(ultima - 1) ? ultima - 1 : ultima; // fila «normal» para clonar en los platos nuevos
  if (!original.has(modelo)) return null;

  const celdaA = (f: number) => new RegExp(`<c r="A${f}"[^>]*?(?:/>|>[\\s\\S]*?</c>)`).exec(original.get(f) ?? "")?.[0];
  const primeraDelGrupo = (g: string | null) => (g ? base.filter((l) => l.grupo === g).reduce<number | null>((m, l) => (m == null || l.fila < m ? l.fila : m), null) : null);

  // Las líneas gruesas de la plantilla marcan el principio y el final de cada grupo (y el final de la tabla). Al mover filas,
  // una fila que era la última de su grupo puede quedar en medio de otro: su línea gruesa se vería como un corte falso.
  // Por eso cada fila toma el borde que le toca por su posición (primera, intermedia, última o sola) en el grupo nuevo.
  type Papel = "primera" | "media" | "ultima" | "sola";
  const papelDe = (grupos: (string | null)[], horiz: boolean[]): Papel[] =>
    grupos.map((g, i) => {
      if (horiz[i] || !g) return "sola";
      const antes = i > 0 && !horiz[i - 1] && grupos[i - 1] === g;
      const despues = i < grupos.length - 1 && !horiz[i + 1] && grupos[i + 1] === g;
      return antes && despues ? "media" : antes ? "ultima" : despues ? "primera" : "sola";
    });
  const papeles = papelDe(items.map((it) => (it.base ? it.base.grupo : it.nueva!.grupo) ?? null), items.map((it) => !!it.base && horizontales.has(it.base.fila)));
  const conBorde = fabricaBordes(estilos);

  const filas: string[] = [];
  const unir: string[] = [];
  const filasNuevas: number[] = [];
  let corrida: { desde: number; grupo: string | null } | null = null;
  const cerrar = (hasta: number) => { if (corrida && hasta > corrida.desde) unir.push(`<mergeCell ref="A${corrida.desde}:A${hasta}"/>`); corrida = null; };

  items.forEach((it, i) => {
    const r = primera + i;
    const l = it.base, nv = it.nueva;
    const src = l ? l.fila : modelo;
    let f = original.get(src)!.replace(new RegExp(`\\b([A-Z]{1,2})${src}\\b`, "g"), `$1${r}`).replace(`<row r="${src}"`, `<row r="${r}"`).replace(/ thickBot="1"/, "");
    const grupo = (l ? l.grupo : nv!.grupo) ?? null;
    const horizontal = !!l && horizontales.has(l.fila);
    const sinValor = (ref: string) => { f = celda(f, ref, (a) => `<c r="${ref}"${sinTipo(a)}/>`); };

    // nombre del grupo (columna A): una sola vez al principio de cada grupo, con las filas del grupo unidas
    const nuevaCorrida = horizontal || !grupo || !corrida || corrida.grupo !== grupo;
    if (nuevaCorrida) {
      cerrar(r - 1);
      corrida = horizontal || !grupo ? null : { desde: r, grupo };
      if (l) {
        const f0 = horizontal ? l.fila : primeraDelGrupo(l.grupo);
        const a0 = f0 != null ? celdaA(f0) : undefined;
        if (a0) f = celda(f, `A${r}`, () => a0.replace(new RegExp(`r="A${f0}"`), `r="A${r}"`));
        else sinValor(`A${r}`);
      } else {
        sinValor(`A${r}`);
        const propio = !!nv!.grupo && nv!.componente.startsWith(nv!.grupo.replace(/…$/, "")) && nuevas.filter((x) => x.grupo === nv!.grupo).length === 1;
        if (nv!.grupo && !propio) f = ponerTexto(f, `A${r}`, etiquetaCorta(nv!.grupo));
      }
    } else {
      sinValor(`A${r}`);
    }
    if (nv) filasNuevas.push(r);

    // bordes como en los demás fingers: línea gruesa arriba y abajo de cada grupo en B-D, fina en el resto,
    // y gruesa en todo el ancho en la primera y en la última fila de la tabla
    const papel = papeles[i];
    const primeraDeTabla = i === 0, ultimaDeTabla = i === items.length - 1;
    for (const c of ["B", "C", "D", "E", "F", "G", "H", "I", "J", "K", "L", "M"]) {
      const delGrupo = c === "B" || c === "C" || c === "D";
      const arriba = primeraDeTabla || (delGrupo && (papel === "primera" || papel === "sola")) ? "medium" : "thin";
      const abajo = ultimaDeTabla || (delGrupo && (papel === "ultima" || papel === "sola")) ? "medium" : "thin";
      f = celda(f, `${c}${r}`, (a, inner) => {
        const s = /\bs="(\d+)"/.exec(a)?.[1];
        if (s == null) return inner ? `<c r="${c}${r}"${a}>${inner}</c>` : `<c r="${c}${r}"${a}/>`;
        const at = a.replace(/\bs="\d+"/, `s="${conBorde(s, arriba, abajo)}"`);
        return inner ? `<c r="${c}${r}"${at}>${inner}</c>` : `<c r="${c}${r}"${at}/>`;
      });
    }
    if (horizontal) unir.push(`<mergeCell ref="A${r}:B${r}"/>`);

    // plato nuevo: su texto y su cantidad
    const col = l ? (new RegExp(`<c r="C${r}"[^>]*?>\\s*<v>`).test(f) ? "C" : "D") : nv!.unidad === "g" ? "C" : "D";
    if (nv) {
      sinValor(`C${r}`); sinValor(`D${r}`);
      f = ponerTexto(f, `B${r}`, nv.componente);
      f = ponerNumero(f, `${col}${r}`, nv.cantidad);
    }
    const porc = l ? l.porcentaje : nv!.porcentaje;
    const div = l ? l.divisor : nv!.divisor;
    let total = 0;
    COL_PAX.forEach((cp, k) => {
      const ct = COL_TOTAL[k];
      const c = columnas[k];
      let fin = 0, cal = 0;
      if (c) {
        f = ponerNumero(f, `${cp}${r}`, c.pax);
        fin = l ? c.finales[l.fila] ?? 0 : nv!.finales[k] ?? 0;
        cal = l ? c.calculadas[l.fila] ?? 0 : nv!.calculadas[k] ?? 0;
      } else sinValor(`${cp}${r}`);
      total += fin;
      const formula = `(${cp}${r}*${col}${r}${porc !== 1 ? `*${num(porc)}` : ""})${div !== 1 ? `/${num(div)}` : ""}`;
      const ajustada = Math.abs(fin - cal) > 1e-9;
      f = celda(f, `${ct}${r}`, (a) => `<c r="${ct}${r}"${sinTipo(a)}>${ajustada ? "" : `<f>${formula}</f>`}<v>${num(fin)}</v></c>`);
    });
    f = celda(f, `M${r}`, (a) => `<c r="M${r}"${sinTipo(a)}><f>F${r}+H${r}+J${r}+L${r}</f><v>${num(total)}</v></c>`);
    filas.push(f);
  });
  cerrar(primera + items.length - 1);

  // se sustituyen todas las filas de la tabla (y las vacías de debajo) por las nuevas
  const ini = xml.indexOf(`<row r="${primera}"`);
  const fin = xml.indexOf("</sheetData>");
  if (ini < 0 || fin < ini) return null;
  let salida = xml.slice(0, ini) + filas.join("") + xml.slice(fin);
  for (const q of quitar) salida = salida.replace(q, "");
  const hechas = salida.match(/<mergeCell /g)?.length ?? 0;
  if (/<mergeCells[^>]*>/.test(salida)) {
    salida = salida.replace("</mergeCells>", `${unir.join("")}</mergeCells>`).replace(/<mergeCells count="\d+"/, `<mergeCells count="${hechas + unir.length}"`);
  } else if (unir.length) {
    salida = salida.replace("</sheetData>", `</sheetData><mergeCells count="${unir.length}">${unir.join("")}</mergeCells>`);
  }
  const ultimaSalida = primera + items.length - 1;
  salida = salida.replace(/<dimension ref="([A-Z]+\d+):([A-Z]+)(\d+)"\/>/, (_m, a: string, b: string) => `<dimension ref="${a}:${b}${Math.max(ultimaSalida, 3)}"/>`);
  const estiloA = new RegExp(`<c r="A${ultima}"[^>]*?\\bs="(\\d+)"`).exec(original.get(ultima) ?? "")?.[1] ?? null;
  return { xml: salida, filas: filasNuevas, estiloA };
}

/**
 * Devuelve una función que, dado un estilo de celda, da el índice de otro igual pero con el borde de arriba y de abajo
 * finos («thin») o gruesos («medium»). Crea los bordes y estilos que falten en `estilos.xml`.
 */
function fabricaBordes(estilos: { xml: string }): (s: string, arriba: "thin" | "medium", abajo: "thin" | "medium") => string {
  const cache = new Map<string, string>();
  const borde = (b: string, lado: "top" | "bottom", grosor: string) => {
    const re = new RegExp(`<${lado}\\b[^>]*?(?:/>|>[\\s\\S]*?</${lado}>)`);
    const color = new RegExp(`<${lado}\\b[^>]*?>[\\s\\S]*?(<color\\b[^>]*/>)`).exec(b)?.[1] ?? `<color auto="1"/>`;
    return b.replace(re, `<${lado} style="${grosor}">${color}</${lado}>`);
  };
  return (s, arriba, abajo) => {
    const clave = `${s}|${arriba}|${abajo}`;
    const hecho = cache.get(clave);
    if (hecho) return hecho;
    let est = estilos.xml;
    const bloqueXf = /(<cellXfs[^>]*>)([\s\S]*?)(<\/cellXfs>)/.exec(est);
    const bloqueB = /(<borders[^>]*>)([\s\S]*?)(<\/borders>)/.exec(est);
    if (!bloqueXf || !bloqueB) return s;
    const xfs: string[] = bloqueXf[2].match(/<xf\b[^>]*?(?:\/>|>[\s\S]*?<\/xf>)/g) ?? [];
    const bordes: string[] = bloqueB[2].match(/<border\b[^>]*?(?:\/>|>[\s\S]*?<\/border>)/g) ?? [];
    const xf = xfs[Number(s)];
    if (!xf) return s;
    const idBorde = Number(/\bborderId="(\d+)"/.exec(xf)?.[1] ?? 0);
    let b = bordes[idBorde] ?? "<border/>";
    if (/^<border\b[^>]*\/>$/.test(b)) b = `${b.replace(/\/>$/, ">")}<left/><right/><top/><bottom/><diagonal/></border>`;
    b = borde(borde(b, "top", arriba), "bottom", abajo);
    let idNuevoB = bordes.indexOf(b);
    if (idNuevoB < 0) {
      idNuevoB = bordes.length;
      est = est.replace(/(<borders[^>]*?count=")\d+(")/, `$1${bordes.length + 1}$2`).replace("</borders>", `${b}</borders>`);
    }
    let nuevoXf = /\bborderId="\d+"/.test(xf) ? xf.replace(/\bborderId="\d+"/, `borderId="${idNuevoB}"`) : xf.replace(/^<xf\b/, `<xf borderId="${idNuevoB}"`);
    nuevoXf = /\bapplyBorder="/.test(nuevoXf) ? nuevoXf.replace(/\bapplyBorder="\d"/, `applyBorder="1"`) : nuevoXf.replace(/^<xf\b/, `<xf applyBorder="1"`);
    let idXf = xfs.indexOf(nuevoXf);
    if (idXf < 0) {
      idXf = xfs.length;
      est = est.replace(/(<cellXfs[^>]*?count=")\d+(")/, `$1${xfs.length + 1}$2`).replace("</cellXfs>", `${nuevoXf}</cellXfs>`);
    }
    estilos.xml = est;
    cache.set(clave, String(idXf));
    return String(idXf);
  };
}

/** Copia el formato de la celda del grupo con el texto centrado y en varias líneas (la columna A es estrecha). Devuelve el estilo nuevo. */
function estiloAjustado(estilos: string, base: string): { estilos: string; indice: number } | null {
  const bloque = /<cellXfs[^>]*>([\s\S]*?)<\/cellXfs>/.exec(estilos);
  if (!bloque) return null;
  const xfs = bloque[1].match(/<xf\b[^>]*?(?:\/>|>[\s\S]*?<\/xf>)/g) ?? [];
  const xf = xfs[Number(base)];
  if (!xf) return null;
  const alinear = `<alignment horizontal="center" vertical="center" wrapText="1"/>`;
  const sinAlin = xf.replace(/<alignment[^>]*\/>/, "").replace(/\s+applyAlignment="[^"]*"/, "");
  const nuevo = sinAlin.endsWith("/>")
    ? sinAlin.replace(/\/>$/, ` applyAlignment="1">${alinear}</xf>`)
    : sinAlin.replace(/^(<xf\b[^>]*)>/, `$1 applyAlignment="1">${alinear}`);
  const total = xfs.length;
  const conteo = estilos.replace(/(<cellXfs[^>]*?count=")\d+(")/, `$1${total + 1}$2`);
  return { estilos: conteo.replace("</cellXfs>", `${nuevo}</cellXfs>`), indice: total };
}

/** El nombre del grupo cabe en la columna A (estrecha): un plato largo se corta por una palabra entera. */
function etiquetaCorta(t: string): string {
  if (t.length <= 24) return t;
  const corte = t.slice(0, 24).replace(/\s+\S*$/, "");
  return (corte || t.slice(0, 24)) + "…";
}

export async function rellenarPlantilla(
  plantilla: ArrayBuffer | Uint8Array,
  opciones: { semanaTexto: string; columnas: ColumnaServicio[]; lineas: LineaMenu[]; filasOcultas?: number[]; nuevas?: LineaNueva[]; reordenar?: boolean },
): Promise<Uint8Array> {
  if (opciones.columnas.length > 4) throw new Error("Una plantilla admite como máximo 4 servicios.");
  const zip = await JSZip.loadAsync(plantilla);
  const ruta = Object.keys(zip.files).find((n) => /^xl\/worksheets\/sheet\d+\.xml$/.test(n));
  if (!ruta) throw new Error("La plantilla no tiene hoja de cálculo.");
  let xml = await zip.file(ruta)!.async("string");

  xml = ponerTexto(xml, "A1", `SEMANA ${opciones.semanaTexto}`);

  opciones.columnas.forEach((c, k) => {
    xml = ponerTexto(xml, `${COL_PAX[k]}1`, `${fechaCorta(c.fecha)} ${c.horaInicio}`);
    xml = ponerTexto(xml, `${COL_PAX[k]}2`, c.evento.slice(0, 18));
  });

  // ficha modificada: toda la tabla en el orden de la ficha; si la plantilla no lo permite, se rellena como siempre
  const archivoEstilos = zip.file("xl/styles.xml");
  const estilos = { xml: archivoEstilos ? await archivoEstilos.async("string") : "" };
  const reordenado = opciones.reordenar && archivoEstilos
    ? reconstruirTabla(xml, opciones.lineas, opciones.nuevas ?? [], opciones.columnas, new Set(opciones.filasOcultas ?? []), estilos)
    : null;
  if (!reordenado) {
    for (const l of opciones.lineas) {
      let total = 0;
      opciones.columnas.forEach((c, k) => {
        xml = ponerNumero(xml, `${COL_PAX[k]}${l.fila}`, c.pax);
        const fin = c.finales[l.fila] ?? 0;
        const cal = c.calculadas[l.fila] ?? 0;
        total += fin;
        xml = ponerResultado(xml, `${COL_TOTAL[k]}${l.fila}`, fin, Math.abs(fin - cal) > 1e-9);
      });
      xml = ponerResultado(xml, `M${l.fila}`, total, false);
    }

    // Filas de platos que no se producen (otra temporada): ocultas, así no salen al imprimir.
    for (const n of opciones.filasOcultas ?? []) {
      xml = xml.replace(new RegExp(`<row r="${n}"([^>]*?)(/?)>`), (m, attrs: string, cierre: string) =>
        /\bhidden=/.test(attrs) ? m : `<row r="${n}"${attrs} hidden="1"${cierre}>`);
    }
  }

  const añadido = reordenado ?? agregarFilas(xml, opciones.lineas, opciones.nuevas ?? [], opciones.columnas);
  xml = añadido.xml;
  if (reordenado) {
    // la cadena de cálculo guarda dónde estaban las fórmulas: al mover las filas queda mal y Excel no abre el libro. Excel la rehace solo.
    zip.remove("xl/calcChain.xml");
    const tipos = zip.file("[Content_Types].xml");
    if (tipos) zip.file("[Content_Types].xml", (await tipos.async("string")).replace(/<Override[^>]*calcChain[^>]*\/>/, ""));
    const rels = zip.file("xl/_rels/workbook.xml.rels");
    if (rels) zip.file("xl/_rels/workbook.xml.rels", (await rels.async("string")).replace(/<Relationship[^>]*calcChain[^>]*\/>/, ""));
  }
  if (archivoEstilos) zip.file("xl/styles.xml", estilos.xml);
  if (añadido.filas.length && añadido.estiloA != null && archivoEstilos) {
    const ajustado = estiloAjustado(estilos.xml, añadido.estiloA);
    if (ajustado) {
      zip.file("xl/styles.xml", ajustado.estilos);
      for (const n of añadido.filas) {
        xml = celda(xml, `A${n}`, (a, inner) => `<c r="A${n}"${a.replace(/\s+s="\d+"/, "")} s="${ajustado.indice}"${inner ? `>${inner}</c>` : "/>"}`);
      }
    }
  }

  zip.file(ruta, xml);
  return zip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
}

/** Lunes de la semana de una fecha AAAA-MM-DD. */
export function lunesDe(iso: string): string {
  const [a, m, d] = iso.split("-").map(Number);
  const f = new Date(Date.UTC(a, m - 1, d));
  const dia = (f.getUTCDay() + 6) % 7;
  f.setUTCDate(f.getUTCDate() - dia);
  return f.toISOString().slice(0, 10);
}
export function sumarDias(iso: string, n: number): string {
  const [a, m, d] = iso.split("-").map(Number);
  const f = new Date(Date.UTC(a, m - 1, d + n));
  return f.toISOString().slice(0, 10);
}
export function semanaTexto(lunes: string): string {
  const fin = sumarDias(lunes, 6);
  const [a1, m1, d1] = lunes.split("-");
  const [, m2, d2] = fin.split("-");
  return `${d1}/${m1} AL ${d2}/${m2}/${a1}`;
}

/** Nombre de archivo o de menú comparable: sin acentos, sin fechas ni palabras sueltas, números romanos en cifras. */
export function claveNombre(texto: string): string {
  const romanos: Record<string, string> = { i: "1", ii: "2", iii: "3", iv: "4", v: "5" };
  return texto
    .normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/\.xlsx$/, "")
    .replace(/[^a-z0-9]+/g, " ")
    .split(" ")
    .filter((p) => p && !/^\d{4,}$/.test(p) && !["hp", "ods", "xlsx", "plantilla", "vacio"].includes(p))
    .map((p) => romanos[p] ?? p)
    .join(" ");
}
