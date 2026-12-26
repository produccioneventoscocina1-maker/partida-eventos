// Une varios libros de Excel (las plantillas ya rellenadas, una hoja cada una) en un único libro con una pestaña por hoja,
// para descargar o imprimir todas las hojas de producción de una vez. Se edita el XML directamente, igual que
// `rellenarPlantilla`, para conservar el formato de la plantilla: se recolocan los estilos, los textos compartidos,
// los estilos de formato condicional y los nombres definidos (área de impresión) de cada hoja.
import JSZip from "jszip";

export interface HojaParaUnir {
  /** Nombre de la pestaña (se corrige solo: 31 caracteres, sin símbolos prohibidos y sin repetirse). */
  nombre: string;
  datos: ArrayBuffer | Uint8Array;
}

const NS = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const NS_R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";

const escAttr = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Los elementos `<etiqueta …/>` o `<etiqueta>…</etiqueta>` que hay dentro de `<seccion>…</seccion>`. */
function elementos(xml: string, seccion: string, etiqueta: string): string[] {
  const m = xml.match(new RegExp(`<${seccion}\\b[^>]*?(?:/>|>([\\s\\S]*?)</${seccion}>)`));
  return (m?.[1] ?? "").match(new RegExp(`<${etiqueta}\\b[^>]*?/>|<${etiqueta}\\b[^>]*?>[\\s\\S]*?</${etiqueta}>`, "g")) ?? [];
}

/** Cambia (o pone, si no estaba) el contenido de una sección de styles.xml con su `count`. */
function ponerSeccion(styles: string, seccion: string, hijos: string[], antesDe: string[]): string {
  const nueva = `<${seccion} count="${hijos.length}">${hijos.join("")}</${seccion}>`;
  const re = new RegExp(`<${seccion}\\b[^>]*?(?:/>|>[\\s\\S]*?</${seccion}>)`);
  if (re.test(styles)) return styles.replace(re, () => nueva);
  for (const s of antesDe) {
    const i = styles.search(new RegExp(`<${s}\\b`));
    if (i >= 0) return styles.slice(0, i) + nueva + styles.slice(i);
  }
  return styles.replace(/<\/styleSheet>/, `${nueva}</styleSheet>`);
}

const numero = (xml: string, atributo: string): number | null => {
  const m = xml.match(new RegExp(`\\b${atributo}="(\\d+)"`));
  return m ? Number(m[1]) : null;
};
const cambiarAtributo = (xml: string, atributo: string, f: (n: number) => number) =>
  xml.replace(new RegExp(`\\b${atributo}="(\\d+)"`), (_, n: string) => `${atributo}="${f(Number(n))}"`);

function nombreDePestana(deseado: string, usados: Set<string>): string {
  let base = deseado.replace(/[\\/?*[\]:]/g, " ").replace(/\s+/g, " ").trim().replace(/^'+|'+$/g, "").trim() || "Hoja";
  base = base.slice(0, 31).trim();
  let nombre = base;
  for (let n = 2; usados.has(nombre.toLowerCase()); n++) {
    const sufijo = ` (${n})`;
    nombre = base.slice(0, 31 - sufijo.length).trim() + sufijo;
  }
  usados.add(nombre.toLowerCase());
  return nombre;
}

export async function unirLibros(hojas: HojaParaUnir[]): Promise<Uint8Array> {
  if (!hojas.length) throw new Error("No hay hojas que unir.");

  // Estilos acumulados de todos los libros.
  const formatos = new Map<string, number>(); // formatCode -> id (los personalizados empiezan en 164)
  let siguienteFormato = 164;
  const fuentes: string[] = [];
  const rellenos: string[] = [];
  const bordes: string[] = [];
  const xfs: string[] = [];
  const dxfs: string[] = [];
  const cadenas: string[] = [];

  let stylesBase = "";
  let temaBase: Uint8Array | null = null;
  const pestanas: { nombre: string; xml: string; enlaces: string[] }[] = [];
  const nombres: string[] = [];
  const usados = new Set<string>();

  for (let k = 0; k < hojas.length; k++) {
    const esBase = k === 0;
    const zip = await JSZip.loadAsync(hojas[k].datos);
    // la hoja que rellena `rellenarPlantilla`: la primera hoja de cálculo del libro
    const ruta = Object.keys(zip.files).find((n) => /^xl\/worksheets\/sheet\d+\.xml$/.test(n));
    if (!ruta) throw new Error(`"${hojas[k].nombre}" no tiene hoja de cálculo.`);
    let hoja = await zip.file(ruta)!.async("string");
    const styles = await zip.file("xl/styles.xml")!.async("string");
    const sst = zip.file("xl/sharedStrings.xml") ? await zip.file("xl/sharedStrings.xml")!.async("string") : "";
    if (esBase) {
      stylesBase = styles;
      const tema = zip.file("xl/theme/theme1.xml");
      temaBase = tema ? await tema.async("uint8array") : null;
    }

    // --- estilos: se añaden detrás de los que ya hay y se anota cuánto se desplazan
    const mapaFormatos = new Map<number, number>();
    for (const f of elementos(styles, "numFmts", "numFmt")) {
      const id = numero(f, "numFmtId")!;
      const codigo = f.match(/formatCode="([^"]*)"/)?.[1] ?? "";
      if (!formatos.has(codigo)) {
        const nuevo = esBase ? id : siguienteFormato;
        formatos.set(codigo, nuevo);
        siguienteFormato = Math.max(siguienteFormato, nuevo + 1);
      }
      mapaFormatos.set(id, formatos.get(codigo)!);
    }
    const dFuente = fuentes.length;
    const dRelleno = rellenos.length;
    const dBorde = bordes.length;
    const dXf = xfs.length;
    const dDxf = dxfs.length;
    const dCadena = cadenas.length;
    fuentes.push(...elementos(styles, "fonts", "font"));
    rellenos.push(...elementos(styles, "fills", "fill"));
    bordes.push(...elementos(styles, "borders", "border"));
    dxfs.push(...elementos(styles, "dxfs", "dxf").map((d) => d)); // los dxf no llevan referencias a otros estilos
    for (const xf of elementos(styles, "cellXfs", "xf")) {
      let x = xf;
      x = cambiarAtributo(x, "fontId", (n) => n + dFuente);
      x = cambiarAtributo(x, "fillId", (n) => n + dRelleno);
      x = cambiarAtributo(x, "borderId", (n) => n + dBorde);
      x = cambiarAtributo(x, "numFmtId", (n) => (n >= 164 ? mapaFormatos.get(n) ?? n : n));
      if (!esBase) x = cambiarAtributo(x, "xfId", () => 0); // el estilo de celda con nombre (Normal) es el del libro base
      xfs.push(x);
    }
    cadenas.push(...elementos(sst, "sst", "si"));

    // --- la hoja: estilos, textos compartidos y formato condicional con sus nuevos números
    hoja = hoja.replace(/<c\b([^>]*?)(\/>|>[\s\S]*?<\/c>)/g, (_m, attrs: string, resto: string) => {
      let a = attrs;
      if (dXf > 0) a = /\bs="\d+"/.test(a) ? a.replace(/\bs="(\d+)"/, (_, n: string) => `s="${Number(n) + dXf}"`) : `${a} s="${dXf}"`;
      let r = resto;
      if (dCadena > 0 && /\bt="s"/.test(a)) r = r.replace(/<v>(\d+)<\/v>/, (_, n: string) => `<v>${Number(n) + dCadena}</v>`);
      return `<c${a}${r}`;
    });
    if (dXf > 0) {
      hoja = hoja.replace(/<row\b[^>]*>/g, (t) => t.replace(/\bs="(\d+)"/, (_, n: string) => `s="${Number(n) + dXf}"`));
      hoja = hoja.replace(/<col\b[^>]*?\/>/g, (t) => t.replace(/\bstyle="(\d+)"/, (_, n: string) => `style="${Number(n) + dXf}"`));
    }
    if (dDxf > 0) hoja = hoja.replace(/\bdxfId="(\d+)"/g, (_, n: string) => `dxfId="${Number(n) + dDxf}"`);
    if (!esBase) hoja = hoja.replace(/\stabSelected="1"/, "");
    hoja = hoja
      .replace(/(<pageSetup\b[^>]*?)\sr:id="[^"]*"/, "$1") // la configuración de impresora no se lleva
      .replace(/<legacyDrawing\b[^>]*?\/>/g, "")
      .replace(/<drawing\b[^>]*?\/>/g, "");

    // --- nombre de la pestaña y sus nombres definidos (área de impresión, filtros…)
    const libro = await zip.file("xl/workbook.xml")!.async("string");
    const rels = await zip.file("xl/_rels/workbook.xml.rels")!.async("string");
    const destino = ruta.replace(/^xl\//, "");
    const rid = [...rels.matchAll(/<Relationship\b[^>]*>/g)].map((m) => m[0])
      .find((r) => new RegExp(`Target="/?(?:xl/)?${destino.replace(/[.]/g, "\\.")}"`).test(r))?.match(/\bId="([^"]+)"/)?.[1];
    const lista = [...libro.matchAll(/<sheet\b[^>]*?\/>/g)].map((m) => m[0]);
    const indice = Math.max(0, lista.findIndex((s) => rid && s.includes(`r:id="${rid}"`)));
    const viejo = lista[indice]?.match(/\bname="([^"]*)"/)?.[1] ?? "";
    const nuevo = nombreDePestana(hojas[k].nombre, usados);
    const entre = (t: string) => `'${t.replace(/'/g, "''").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")}'`;
    for (const d of libro.matchAll(/<definedName\b([^>]*)>([\s\S]*?)<\/definedName>/g)) {
      if (numero(d[1], "localSheetId") !== indice || /#REF!/.test(d[2])) continue;
      const formula = viejo ? d[2].split(`'${viejo}'!`).join(`${entre(nuevo)}!`).split(`${viejo}!`).join(`${entre(nuevo)}!`) : d[2];
      nombres.push(`<definedName${d[1].replace(/\blocalSheetId="\d+"/, `localSheetId="${k}"`)}>${formula}</definedName>`);
    }
    // enlaces web de la hoja (los hipervínculos apuntan a sus relaciones por número): se llevan tal cual
    const archivoRels = zip.file(ruta.replace(/(sheet\d+\.xml)$/, "_rels/$1.rels"));
    const enlaces = archivoRels
      ? ((await archivoRels.async("string")).match(/<Relationship\b[^>]*?\/hyperlink"[^>]*?\/>/g) ?? [])
      : [];
    pestanas.push({ nombre: nuevo, xml: hoja, enlaces });
  }

  // --- styles.xml: el del primer libro con todos los estilos juntos
  const listaFormatos = [...formatos].map(([codigo, id]) => `<numFmt numFmtId="${id}" formatCode="${codigo}"/>`);
  let styles = stylesBase;
  if (listaFormatos.length) styles = ponerSeccion(styles, "numFmts", listaFormatos, ["fonts"]);
  styles = ponerSeccion(styles, "fonts", fuentes, ["fills"]);
  styles = ponerSeccion(styles, "fills", rellenos, ["borders"]);
  styles = ponerSeccion(styles, "borders", bordes, ["cellStyleXfs", "cellXfs"]);
  styles = ponerSeccion(styles, "cellXfs", xfs, ["cellStyles", "dxfs", "tableStyles"]);
  styles = ponerSeccion(styles, "dxfs", dxfs, ["tableStyles", "colors", "extLst"]);

  const textos = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<sst xmlns="${NS}" count="${cadenas.length}" uniqueCount="${cadenas.length}">${cadenas.join("")}</sst>`;
  const libroNuevo = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<workbook xmlns="${NS}" xmlns:r="${NS_R}">` +
    `<bookViews><workbookView xWindow="0" yWindow="0" windowWidth="23256" windowHeight="12456" activeTab="0"/></bookViews>` +
    `<sheets>${pestanas.map((p, i) => `<sheet name="${escAttr(p.nombre)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets>` +
    (nombres.length ? `<definedNames>${nombres.join("")}</definedNames>` : "") +
    `<calcPr calcId="191028"/></workbook>`;
  const n = pestanas.length;
  const relsLibro = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
    pestanas.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${REL}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("") +
    `<Relationship Id="rId${n + 1}" Type="${REL}/styles" Target="styles.xml"/>` +
    `<Relationship Id="rId${n + 2}" Type="${REL}/sharedStrings" Target="sharedStrings.xml"/>` +
    (temaBase ? `<Relationship Id="rId${n + 3}" Type="${REL}/theme" Target="theme/theme1.xml"/>` : "") + `</Relationships>`;
  const TIPO = "application/vnd.openxmlformats-officedocument";
  const tipos = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
    `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>` +
    `<Override PartName="/xl/workbook.xml" ContentType="${TIPO}.spreadsheetml.sheet.main+xml"/>` +
    pestanas.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${TIPO}.spreadsheetml.worksheet+xml"/>`).join("") +
    `<Override PartName="/xl/styles.xml" ContentType="${TIPO}.spreadsheetml.styles+xml"/>` +
    `<Override PartName="/xl/sharedStrings.xml" ContentType="${TIPO}.spreadsheetml.sharedStrings+xml"/>` +
    (temaBase ? `<Override PartName="/xl/theme/theme1.xml" ContentType="${TIPO}.theme+xml"/>` : "") + `</Types>`;

  const salida = new JSZip();
  salida.file("[Content_Types].xml", tipos);
  salida.file("_rels/.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`);
  salida.file("xl/workbook.xml", libroNuevo);
  salida.file("xl/_rels/workbook.xml.rels", relsLibro);
  salida.file("xl/styles.xml", styles);
  salida.file("xl/sharedStrings.xml", textos);
  if (temaBase) salida.file("xl/theme/theme1.xml", temaBase);
  pestanas.forEach((p, i) => {
    salida.file(`xl/worksheets/sheet${i + 1}.xml`, p.xml);
    if (p.enlaces.length) {
      salida.file(`xl/worksheets/_rels/sheet${i + 1}.xml.rels`,
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${p.enlaces.join("")}</Relationships>`);
    }
  });
  return salida.generateAsync({ type: "uint8array", compression: "DEFLATE" });
}
