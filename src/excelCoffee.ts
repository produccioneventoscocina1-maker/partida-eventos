// Excel para imprimir, con el mismo diseño que la plantilla "Coffes": hoja por eventos y total de producciones.
// Un .xlsx es un zip con XML; se arma aquí para no añadir librerías.

export interface EventoExcel {
  fecha: string; // AAAA-MM-DD
  nombre: string;
  sala: string;
  pax: number | null;
  inicio: string; // HH:MM
  fin: string;
  turnos: string[]; // horas a las que se sirve
  notas: string;
  filas: { producto: string; cantidad: number; unidad: string; notas?: string }[];
}
export interface TotalesExcel {
  dias: string[]; // los 7 días de la semana
  filas: { nombre: string; unidad: string; porDia: Record<string, number> }[];
}

const FILAS_POR_PAGINA = 33; // A4 apaisado con los márgenes de la plantilla

const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const serie = (iso: string) => (Date.parse(`${iso}T00:00:00Z`) - Date.UTC(1899, 11, 30)) / 86_400_000;
const fraccion = (h: string) => {
  const [a, b] = h.split(":").map(Number);
  return (a * 60 + b) / 1440;
};
const tituloDia = (iso: string) =>
  `${new Date(`${iso}T00:00:00Z`).toLocaleDateString("es-ES", { weekday: "long", timeZone: "UTC" }).toUpperCase()} ${iso.split("-").reverse().join("/")}`;

const col = (n: number) => String.fromCharCode(65 + n);
type Celda = [columna: number, estilo: number, valor?: string | number, formula?: string];

function fila(n: number, celdas: Celda[], alto?: number): string {
  const xml = celdas.map(([c, s, v, f]) => {
    const r = `${col(c)}${n}`;
    if (f) return `<c r="${r}" s="${s}"><f>${f}</f><v>${v}</v></c>`;
    if (v === undefined || v === "") return `<c r="${r}" s="${s}"/>`;
    if (typeof v === "number") return `<c r="${r}" s="${s}"><v>${v}</v></c>`;
    return `<c r="${r}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`;
  });
  return `<row r="${n}"${alto ? ` ht="${alto}" customHeight="1"` : ""}>${xml.join("")}</row>`;
}

// Índices de los estilos definidos en estilos().
const E = {
  normal: 0, negrita: 1, pax: 2, bandaPax: 3, bandaEvento: 4, banda: 5, bandaHora: 6, sala: 7, horaEvento: 8,
  cantidad: 9, casilla: 10, aviso: 11, nota: 12, cabProducto: 13, cabMedida: 14, cabDia: 15, producto: 16, medida: 17, numero: 18,
};

function hojaEventos(eventos: EventoExcel[]): string {
  const filas: string[] = [];
  const uniones: string[] = [];
  const saltos: number[] = [];
  let n = 0;
  let enPagina = 0;
  let dia = "";
  const poner = (celdas: Celda[]) => {
    filas.push(fila(++n, celdas));
    enPagina++;
  };

  for (const e of [...eventos].sort((a, b) => a.fecha.localeCompare(b.fecha) || a.inicio.localeCompare(b.inicio))) {
    const alto = 2 + (e.notas ? 1 : 0) + e.filas.length;
    let conDia = e.fecha !== dia;
    // Un evento no se parte entre dos páginas; en la página nueva se vuelve a poner el día.
    if (enPagina && enPagina + alto + (conDia ? 1 : 0) > FILAS_POR_PAGINA) {
      saltos.push(n);
      enPagina = 0;
      conDia = true;
    }
    dia = e.fecha;
    if (conDia) poner([[1, E.negrita, tituloDia(e.fecha)], [2, E.normal, "Cantidades"]]);

    poner([[0, E.bandaPax, "Pax"], [1, E.bandaEvento, e.nombre.toUpperCase()], [2, E.banda], [3, E.banda], [4, E.banda], [5, E.bandaHora, "Hora"], [6, E.bandaHora]]);
    uniones.push(`F${n}:G${n}`);
    poner([
      [0, E.pax, e.pax ?? ""], [1, E.sala, e.sala.toUpperCase()],
      [5, E.horaEvento, e.inicio ? fraccion(e.inicio) : ""], [6, E.horaEvento, e.fin ? fraccion(e.fin) : ""],
    ]);
    if (e.notas) poner([[1, E.nota, e.notas]]);

    const veces = ["", "", "dos", "tres", "cuatro", "cinco"][e.turnos.length] ?? String(e.turnos.length);
    e.filas.forEach((f, i) => {
      const celdas: Celda[] = [[1, E.normal, f.producto], [2, E.cantidad, f.cantidad], [3, E.normal, f.unidad], [4, E.casilla]];
      const aviso = [i === 0 && e.turnos.length > 1 && `Tiene ${veces} repeticiones (${e.turnos.join(" y ")})`, f.notas].filter(Boolean).join(" · ");
      if (aviso) celdas.push([5, E.aviso, aviso]);
      poner(celdas);
    });
    poner([]);
  }

  const anchos = [7, 39.11, 8, 5, 5, 20.11, 20.11];
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>
<sheetViews><sheetView workbookViewId="0" tabSelected="1"/></sheetViews>
<sheetFormatPr baseColWidth="10" defaultRowHeight="14.4"/>
<cols>${anchos.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("")}</cols>
<sheetData>${filas.join("")}</sheetData>
${uniones.length ? `<mergeCells count="${uniones.length}">${uniones.map((u) => `<mergeCell ref="${u}"/>`).join("")}</mergeCells>` : ""}
<pageMargins left="0.25" right="0.25" top="0.75" bottom="0.75" header="0.3" footer="0.3"/>
<pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/>
${saltos.length ? `<rowBreaks count="${saltos.length}" manualBreakCount="${saltos.length}">${saltos.map((s) => `<brk id="${s}" max="16383" man="1"/>`).join("")}</rowBreaks>` : ""}
</worksheet>`;
}

const MEDIDAS: Record<string, string> = { ud: "Unidades", g: "Gramos", ml: "Mililitros", racion: "Ración" };

function hojaTotales({ dias, filas }: TotalesExcel): string {
  const cabecera = fila(1, [
    [0, E.cabProducto, "Lista de materiales"], [1, E.cabMedida, "Medidas de peso, volumen y porción o ración"],
    ...dias.map((d, i): Celda => [2 + i, E.cabDia, serie(d)]),
    [2 + dias.length, E.cabMedida, "Total de la semana"],
  ], 86.4);
  const cuerpo = [...filas].sort((a, b) => a.nombre.localeCompare(b.nombre, "es")).map((f, k) => {
    const n = k + 2;
    const total = Math.round(dias.reduce((t, d) => t + (f.porDia[d] ?? 0), 0) * 1000) / 1000;
    return fila(n, [
      [0, E.producto, f.nombre], [1, E.medida, MEDIDAS[f.unidad] ?? f.unidad],
      ...dias.map((d, i): Celda => [2 + i, E.numero, f.porDia[d] ?? 0]),
      [2 + dias.length, E.numero, total, `SUM(C${n}:${col(1 + dias.length)}${n})`],
    ]);
  });
  const anchos = [47, 12.44, ...dias.map(() => 12.11), 15.11];
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>
<sheetViews><sheetView workbookViewId="0"/></sheetViews>
<sheetFormatPr baseColWidth="10" defaultRowHeight="14.4"/>
<cols>${anchos.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("")}</cols>
<sheetData>${cabecera}${cuerpo.join("")}</sheetData>
<pageMargins left="0.25" right="0.25" top="0.75" bottom="0.75" header="0.3" footer="0.3"/>
<pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/>
</worksheet>`;
}

function estilos(): string {
  const fuente = (nombre: string, sz: number, extra = "", color = "FF000000") =>
    `<font>${extra}<sz val="${sz}"/><color rgb="${color}"/><name val="${nombre}"/><family val="2"/></font>`;
  const BLANCO = "FFFFFFFF";
  const fuentes = [
    fuente("Aptos Narrow", 11), fuente("Aptos Narrow", 11, "<b/>"), fuente("Aptos Narrow", 11, "<b/><i/>"), fuente("Aptos Narrow", 11, "<i/>"),
    fuente("Arial", 12, "", BLANCO), fuente("Arial", 11, "", BLANCO), fuente("Arial", 10, "", BLANCO),
    fuente("Arial", 12), fuente("Arial", 10), fuente("Arial", 11),
  ];
  const solido = (rgb: string) => `<fill><patternFill patternType="solid"><fgColor rgb="${rgb}"/><bgColor indexed="64"/></patternFill></fill>`;
  const rellenos = [`<fill><patternFill patternType="none"/></fill>`, `<fill><patternFill patternType="gray125"/></fill>`, solido("FFE8E8E8"), solido("FF0E2841")];
  const linea = (l: string) => `<${l} style="thin"><color indexed="64"/></${l}>`;
  const bordes = [`<border><left/><right/><top/><bottom/><diagonal/></border>`, `<border>${["left", "right", "top", "bottom"].map(linea).join("")}<diagonal/></border>`];
  // [fuente, relleno, borde, formato de número, alineación]
  const centrado = `horizontal="center" vertical="center" wrapText="1"`;
  const xf: [number, number, number, number, string?][] = [
    [0, 0, 0, 0], [1, 0, 0, 0], [2, 0, 0, 0, `horizontal="center"`], [0, 2, 0, 0, `horizontal="center"`], [1, 2, 0, 0], [0, 2, 0, 0],
    [0, 2, 0, 0, `horizontal="right"`], [2, 0, 0, 0], [2, 0, 0, 164, `horizontal="right"`], [0, 0, 0, 0, `horizontal="right"`], [0, 0, 1, 0],
    [2, 0, 0, 0], [3, 0, 0, 0], [4, 3, 1, 0, centrado], [5, 3, 1, 0, centrado], [6, 3, 1, 14, centrado],
    [7, 0, 1, 0, `horizontal="left"`], [8, 0, 1, 0], [9, 0, 1, 0],
  ];
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="1"><numFmt numFmtId="164" formatCode="[$-F400]h:mm:ss\\ AM/PM"/></numFmts>
<fonts count="${fuentes.length}">${fuentes.join("")}</fonts>
<fills count="${rellenos.length}">${rellenos.join("")}</fills>
<borders count="${bordes.length}">${bordes.join("")}</borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="${xf.length}">${xf.map(([f, r, b, num, al]) =>
    `<xf numFmtId="${num}" fontId="${f}" fillId="${r}" borderId="${b}" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyNumberFormat="1"${al ? ` applyAlignment="1"><alignment ${al}/></xf>` : "/>"}`).join("")}</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;
}

const CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (b: Uint8Array) => {
  let c = 0xffffffff;
  for (const x of b) c = CRC[(c ^ x) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};

/** Zip sin compresión. */
function zip(archivos: [string, string][]): Uint8Array<ArrayBuffer> {
  const txt = new TextEncoder();
  const trozos: Uint8Array[] = [];
  const indice: Uint8Array[] = [];
  let pos = 0;
  const bloque = (campos: [number, 2 | 4][]) => {
    const b = new Uint8Array(campos.reduce((t, [, l]) => t + l, 0));
    const v = new DataView(b.buffer);
    let i = 0;
    for (const [x, l] of campos) {
      l === 2 ? v.setUint16(i, x, true) : v.setUint32(i, x, true);
      i += l;
    }
    return b;
  };
  for (const [nombre, contenido] of archivos) {
    const n = txt.encode(nombre);
    const d = txt.encode(contenido);
    const comun: [number, 2 | 4][] = [[20, 2], [0, 2], [0, 2], [0, 2], [0x21, 2], [crc32(d), 4], [d.length, 4], [d.length, 4], [n.length, 2], [0, 2]];
    const local = bloque([[0x04034b50, 4], ...comun]);
    indice.push(bloque([[0x02014b50, 4], [20, 2], ...comun, [0, 2], [0, 2], [0, 2], [0, 4], [pos, 4]]), n);
    trozos.push(local, n, d);
    pos += local.length + n.length + d.length;
  }
  const tam = indice.reduce((t, b) => t + b.length, 0);
  trozos.push(...indice, bloque([[0x06054b50, 4], [0, 2], [0, 2], [archivos.length, 2], [archivos.length, 2], [tam, 4], [pos, 4], [0, 2]]));
  const todo = new Uint8Array(trozos.reduce((t, b) => t + b.length, 0));
  let i = 0;
  for (const b of trozos) {
    todo.set(b, i);
    i += b.length;
  }
  return todo;
}

/** El libro completo; sin eventos, solo la hoja de totales. */
export function libroCoffee(eventos: EventoExcel[], totales?: TotalesExcel): Uint8Array<ArrayBuffer> {
  const hojas: [string, string][] = [];
  if (eventos.length) hojas.push(["Coffes", hojaEventos(eventos)]);
  if (totales) hojas.push(["Total de producciones", hojaTotales(totales)]);
  const XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`;
  const TIPO = "application/vnd.openxmlformats-officedocument.spreadsheetml";
  const REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  const iTotales = hojas.findIndex(([n]) => n === "Total de producciones");
  return zip([
    ["[Content_Types].xml", `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${TIPO}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${TIPO}.styles+xml"/>${hojas.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${TIPO}.worksheet+xml"/>`).join("")}</Types>`],
    ["_rels/.rels", `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ["xl/workbook.xml", `${XML}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${REL}"><sheets>${hojas.map(([n], i) => `<sheet name="${n}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets>${iTotales < 0 ? "" : `<definedNames><definedName name="_xlnm.Print_Titles" localSheetId="${iTotales}">'Total de producciones'!$1:$1</definedName></definedNames>`}</workbook>`],
    ["xl/_rels/workbook.xml.rels", `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${hojas.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${REL}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${hojas.length + 1}" Type="${REL}/styles" Target="styles.xml"/></Relationships>`],
    ["xl/styles.xml", estilos()],
    ...hojas.map(([, x], i): [string, string] => [`xl/worksheets/sheet${i + 1}.xml`, x]),
  ]);
}
