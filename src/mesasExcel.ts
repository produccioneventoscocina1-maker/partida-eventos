// MESAS: libros de Excel sencillos (varias hojas, cabecera en negrita). Sin dependencias nuevas: usa jszip.
import JSZip from "jszip";

export type Celda = string | number | null | undefined;
export interface HojaXlsx { nombre: string; filas: Celda[][]; anchos?: number[] }

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")
  .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "");
const col = (i: number) => { let s = ""; for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s; return s; };

function hoja(h: HojaXlsx): string {
  const filas = h.filas.map((f, r) => {
    const celdas = f.map((c, i) => {
      if (c === null || c === undefined || c === "") return "";
      const ref = `${col(i)}${r + 1}`;
      if (typeof c === "number") return `<c r="${ref}"${r === 0 ? ' s="1"' : ""}><v>${c}</v></c>`;
      return `<c r="${ref}" t="inlineStr"${r === 0 ? ' s="1"' : ' s="2"'}><is><t xml:space="preserve">${esc(c)}</t></is></c>`;
    }).join("");
    return `<row r="${r + 1}">${celdas}</row>`;
  }).join("");
  const cols = h.anchos ? `<cols>${h.anchos.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("")}</cols>` : "";
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>${cols}<sheetData>${filas}</sheetData></worksheet>`;
}

export async function libroXlsx(hojas: HojaXlsx[]): Promise<Blob> {
  const z = new JSZip();
  const nombres = hojas.map((h, i) => esc(h.nombre.replace(/[\\/?*[\]:]/g, " ").slice(0, 31) || `Hoja ${i + 1}`));
  z.file("[Content_Types].xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${hojas.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}</Types>`);
  z.file("_rels/.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`);
  z.file("xl/workbook.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${nombres.map((n, i) => `<sheet name="${n}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>`);
  z.file("xl/_rels/workbook.xml.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${hojas.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${hojas.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`);
  z.file("xl/styles.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Verdana"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Verdana"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF24392B"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf></cellXfs></styleSheet>`);
  hojas.forEach((h, i) => z.file(`xl/worksheets/sheet${i + 1}.xml`, hoja(h)));
  return z.generateAsync({ type: "blob", mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}

// ---------------------------------------------------------------- hojas con formato (como las hojas de producción de Menú de Navidad)
export type Estilo = "base" | "cab" | "cabPeq" | "grupo" | "texto" | "num" | "grande" | "nota" | "notaNegrita";
const ESTILO_ID: Record<Estilo, number> = { base: 0, cab: 1, cabPeq: 2, grupo: 3, texto: 4, num: 5, grande: 6, nota: 7, notaNegrita: 8 };
export interface CeldaE { v?: string | number | null; f?: string; est?: Estilo; tam?: number }
export interface HojaEstilada {
  nombre: string;
  celdas: Record<string, CeldaE>;
  combinadas: string[];
  anchos: number[];
  altos?: Record<number, number>;
}

const aNum = (ref: string) => { const m = /^([A-Z]+)(\d+)$/.exec(ref)!; let c = 0; for (const ch of m[1]) c = c * 26 + ch.charCodeAt(0) - 64; return { c, r: Number(m[2]) }; };
const aRef = (c: number, r: number) => `${col(c - 1)}${r}`;

/** Rellena todas las celdas de un rango con el mismo estilo (para que los bordes de las celdas combinadas se vean). */
export function rango(celdas: Record<string, CeldaE>, rng: string, est: Estilo, valor?: CeldaE["v"], tam?: number) {
  const [a, b = a] = rng.split(":");
  const p = aNum(a), q = aNum(b);
  for (let r = p.r; r <= q.r; r++) for (let c = p.c; c <= q.c; c++) celdas[aRef(c, r)] = { est, tam, ...(r === p.r && c === p.c ? { v: valor } : {}) };
}

function hojaEstilada(h: HojaEstilada): string {
  const porFila = new Map<number, { c: number; ref: string; x: CeldaE }[]>();
  for (const [ref, x] of Object.entries(h.celdas)) { const p = aNum(ref); (porFila.get(p.r) ?? porFila.set(p.r, []).get(p.r)!).push({ c: p.c, ref, x }); }
  const filas = [...porFila.entries()].sort((a, b) => a[0] - b[0]).map(([r, cs]) => {
    const celdas = cs.sort((a, b) => a.c - b.c).map(({ ref, x }) => {
      const s = x.tam ? `${ESTILO_ID[x.est ?? "base"]}` + "" : `${ESTILO_ID[x.est ?? "base"]}`;
      const sid = x.tam ? 9 + (tamIndex.get(`${x.est ?? "base"}|${x.tam}`) ?? 0) : s;
      if (x.f) return `<c r="${ref}" s="${sid}"><f>${esc(x.f)}</f>${typeof x.v === "number" ? `<v>${x.v}</v>` : ""}</c>`;
      if (x.v === null || x.v === undefined || x.v === "") return `<c r="${ref}" s="${sid}"/>`;
      if (typeof x.v === "number") return `<c r="${ref}" s="${sid}"><v>${x.v}</v></c>`;
      return `<c r="${ref}" s="${sid}" t="inlineStr"><is><t xml:space="preserve">${esc(x.v)}</t></is></c>`;
    }).join("");
    const alto = h.altos?.[r];
    return `<row r="${r}"${alto ? ` ht="${alto}" customHeight="1"` : ""}>${celdas}</row>`;
  }).join("");
  const cols = `<cols>${h.anchos.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("")}</cols>`;
  const merges = h.combinadas.length ? `<mergeCells count="${h.combinadas.length}">${h.combinadas.map((m) => `<mergeCell ref="${m}"/>`).join("")}</mergeCells>` : "";
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView workbookViewId="0"/></sheetViews><sheetFormatPr defaultRowHeight="15"/>${cols}<sheetData>${filas}</sheetData>${merges}<pageMargins left="0.25" right="0.25" top="0.75" bottom="0.75" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/></worksheet>`;
}

/** Tamaños de letra distintos por estilo (las hojas originales los ajustan para que el texto quepa): se registran al construir el libro. */
const tamIndex = new Map<string, number>();

const FUENTE = "Aptos Narrow";
export async function libroXlsxEstilado(hojas: HojaEstilada[]): Promise<Blob> {
  tamIndex.clear();
  for (const h of hojas) for (const x of Object.values(h.celdas)) if (x.tam) { const k = `${x.est ?? "base"}|${x.tam}`; if (!tamIndex.has(k)) tamIndex.set(k, tamIndex.size); }
  const extras = [...tamIndex.keys()].map((k) => { const [est, tam] = k.split("|"); return { est: est as Estilo, tam: Number(tam) }; });
  const fuentes = [
    `<font><sz val="11"/><name val="${FUENTE}"/></font>`,
    `<font><b/><sz val="11"/><name val="${FUENTE}"/></font>`,
    `<font><b/><sz val="9"/><name val="${FUENTE}"/></font>`,
    `<font><b/><sz val="10"/><name val="${FUENTE}"/></font>`,
    `<font><sz val="18"/><name val="${FUENTE}"/></font>`,
    `<font><i/><sz val="9"/><name val="${FUENTE}"/></font>`,
    `<font><b/><i/><sz val="9"/><name val="${FUENTE}"/></font>`,
    ...extras.map((x) => `<font>${x.est === "grupo" || x.est === "cab" || x.est === "cabPeq" ? "<b/>" : ""}<sz val="${x.tam}"/><name val="${FUENTE}"/></font>`),
  ];
  const borde = `<border><left style="thin"><color rgb="FF505050"/></left><right style="thin"><color rgb="FF505050"/></right><top style="thin"><color rgb="FF505050"/></top><bottom style="thin"><color rgb="FF505050"/></bottom><diagonal/></border>`;
  const xf = (fuente: number, borde: number, al: string) => `<xf numFmtId="0" fontId="${fuente}" fillId="0" borderId="${borde}" xfId="0" applyFont="1" applyBorder="${borde ? 1 : 0}" applyAlignment="1">${al}</xf>`;
  const alCentro = '<alignment horizontal="center" vertical="center" wrapText="1"/>';
  const alIzq = '<alignment horizontal="left" vertical="center" wrapText="1"/>';
  const alRot = '<alignment horizontal="center" vertical="center" textRotation="90" wrapText="1"/>';
  const alNota = '<alignment horizontal="left" vertical="top" wrapText="0"/>';
  const base = [
    xf(0, 0, alIzq),        // 0 base
    xf(1, 1, alCentro),     // 1 cab
    xf(2, 1, alCentro),     // 2 cabPeq
    xf(3, 1, alRot),        // 3 grupo
    xf(0, 1, alIzq),        // 4 texto
    xf(0, 1, alCentro),     // 5 num
    xf(4, 1, alCentro),     // 6 grande
    xf(5, 0, alNota),       // 7 nota
    xf(6, 0, alNota),       // 8 notaNegrita
  ];
  const fuenteExtra = (e: Estilo) => (e === "grupo" ? alRot : e === "cab" || e === "cabPeq" || e === "num" || e === "grande" ? alCentro : alIzq);
  const extraXf = extras.map((x, i) => xf(7 + i, x.est === "nota" || x.est === "notaNegrita" || x.est === "base" ? 0 : 1, fuenteExtra(x.est)));
  const z = new JSZip();
  const nombres = hojas.map((h, i) => esc(h.nombre.replace(/[\\/?*[\]:]/g, " ").slice(0, 31) || `Hoja ${i + 1}`));
  z.file("[Content_Types].xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${hojas.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}</Types>`);
  z.file("_rels/.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`);
  z.file("xl/workbook.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${nombres.map((n, i) => `<sheet name="${n}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`);
  z.file("xl/_rels/workbook.xml.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${hojas.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${hojas.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`);
  z.file("xl/styles.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="${fuentes.length}">${fuentes.join("")}</fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border>${borde}</borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${base.length + extraXf.length}">${[...base, ...extraXf].join("")}</cellXfs></styleSheet>`);
  hojas.forEach((h, i) => z.file(`xl/worksheets/sheet${i + 1}.xml`, hojaEstilada(h)));
  return z.generateAsync({ type: "blob", mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}