// Lector de órdenes de servicio (ODS) del hotel.
// Recibe las líneas de texto del PDF (ya reconstruidas) y devuelve los datos
// ordenados. No guarda nada: eso lo hace otra parte de la aplicación.
//
// IMPORTANTE: este lector solo extrae los campos que necesita la cocina.
// Teléfonos, correos, tarjetas, claves wifi, facturación, etc. se descartan.

/**
 * Versión del lector. SUBIRLA cada vez que cambie la forma de leer las órdenes: al entrar un administrador,
 * la app relee los PDF ya guardados con una versión menor y actualiza sus servicios (releerOds.ts).
 */
export const VERSION_LECTURA = 5;

export interface Plato {
  seccion: string;
  texto: string;
}

export interface BloqueMenu {
  sala: string;
  pax: number;
  menuTexto: string;
  horaInicio: string;
  horaFin: string;
  platos: Plato[];
  bebidas: string[];
}

export interface ServicioAgenda {
  fecha: string; // AAAA-MM-DD
  horaInicio: string;
  horaFin: string;
  estado: string; // DEF / TEN ...
  funcion: string;
  sala: string;
  paxAgenda: number | null;
  montaje: string;
  intolerancias: string | null;
  notas: string | null;
  bloques: BloqueMenu[];
}

export interface OdsParseada {
  numeroContrato: string | null;
  nombreReserva: string | null;
  cliente: string | null;
  estadoReserva: string | null;
  fechaLlegada: string | null;
  fechaSalida: string | null;
  intolerancias: string | null; // notas generales relevantes para cocina
  servicios: ServicioAgenda[];
  avisos: string[];
}

// ---------------------------------------------------------------------
// utilidades
// ---------------------------------------------------------------------

export function normalizar(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Quita datos sensibles de un texto libre (tarjetas, correos, teléfonos, claves). */
export function limpiarSensible(t: string): string {
  return t
    .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, "[correo quitado]")
    .replace(/\b(?:\d[ -]?){13,19}\b/g, "[número quitado]")
    .replace(/\+?\d[\d ().-]{8,}\d/g, "[teléfono quitado]")
    .replace(/(contrase[ñn]a|password|clave|usuario|user)\s*:\s*\S+/gi, "[dato quitado]")
    .replace(/\bTC\s+ACCOR\b.*$/i, "[dato quitado]");
}

const MESES: Record<string, number> = {
  january: 1, february: 2, march: 3, april: 4, may: 5, june: 6, july: 7,
  august: 8, september: 9, october: 10, november: 11, december: 12,
};

function fechaIso(dia: string, mes: string, anio: string): string | null {
  const m = MESES[mes.toLowerCase()];
  if (!m) return null;
  return `${anio}-${String(m).padStart(2, "0")}-${String(Number(dia)).padStart(2, "0")}`;
}

const SALAS_CONOCIDAS = [
  "CONVENCION HALL", "CONVENCION", "HALL OSLO-MADRID-VIENA", "OSLO-MADRID-VIENA", "BAHIA LA PAZ CARACAS",
  "ROBLE + LIMA", "ROBLE", "LIMA", "LA PAZ", "PARIS", "LONDRES", "MADRID", "VIENA", "OSLO", "HALL",
];

const RE_HORA = /^(\d{2}:\d{2})\s*-\s*(\d{2}:\d{2})$/;
const RE_AGENDA = /^(\d{2}:\d{2})\s*-\s*(\d{2}:\d{2})\s+(DEF|TEN|INQ|CXL|PRO|OPT)\s+(.*)$/;
const RE_PAX = /^(\d{1,4})\s+(\S.*)$/;
const SUBTITULOS = new Set([
  "ENTRANTES", "PRINCIPALES", "POSTRE", "POSTRES", "SOPAS", "CALIENTES", "DULCE", "FRIOS",
  "FRÍOS", "SALADOS", "ENTRANTE", "PRINCIPAL",
]);
const RE_BEBIDA = /^(caf[eé] nes|cervezas|refrescos|zumo de naranja natural|agua( mineral| con gas)?$|glass$)/i;
const RE_PIE_PAGINA = /^\d+\/\d+$/;

// alergias, intolerancias y dietas (siempre se leen: cocina las necesita)
const RE_ALERGIA = /alerg|intoler|cel[ií]ac|gluten|l[aá]cteos|lactosa|vegetar|vegan|dieta|pescad|marisc|frutos secos|anacard|pistach|kiwi|l[aá]tex|halal|diab[eé]tic|crust[aá]ce|cefal[oó]pod|s[eé]samo|nueces|cacahuet/i;
// una alergia dicha con estas palabras se lee SIEMPRE, esté donde esté en la orden (carta, agenda, notas…)
const RE_ALERGIA_FUERTE = /alerg|intoler|cel[ií]ac|diab[eé]tic|epipen/i;
// rótulos sin contenido («ALERGIAS:», «INTOLERANCIAS», «ALERGIAS ALIMENTARIAS») y líneas que no son alergias aunque lleven la palabra (precios, leche sin lactosa del coffee, menús)
const RE_SOLO_ROTULO = /^(alergias?|intolerancias?|alerg[eé]nos?|dietas? especiales?|alergias alimentarias|generales)[\s:\/\-–]*((e|y|y\/o)\s+(alergias?|intolerancias?))?[\s:\/\-–]*$/i;
const RE_NO_ALERGIA = /leche sin lactosa|\bEUR\b|servicio de|paella|\bmen[uú]s?\b|buffet|c[oó]ctel|precio|€/i;
// cabecera de reserva que sigue a las notas en el PDF (no es una nota)
const RE_CABECERA_RESERVA = /Booking|Account Name|Contact Name|Address :|Telephone|E-mail|Catering Manager|Contract Number/i;

const INICIO_SECCION_IGNORADA = [
  "Beverage Service", "Audio / Video", "General Notes", "Accommodations Notes",
  "Reservation Notes", "Billing Instruction", "Room Type",
  "Catering Notes", // solo interesan sus alergias/intolerancias (se recogen igual que las de «General Notes»)
];

function esSubtitulo(l: string): boolean {
  const t = l.trim();
  if (SUBTITULOS.has(t)) return true;
  return /^[A-ZÁÉÍÓÚÑ ]+\.{3}$/.test(t); // EMPEZAMOS... BEBEMOS...
}

function pareceSala(l: string): boolean {
  const t = l.trim();
  // Hay salas con número ("DUQUE 2"); pero «12 COFFEE BREAK…» (pax + menú) no es una sala.
  // También hay salas unidas con «+» («ROBLE + LIMA»).
  return t.length >= 3 && /^[A-ZÁÉÍÓÚÑ0-9\-+ ]+$/.test(t) && /[A-ZÁÉÍÓÚÑ]/.test(t) && !/^\d+\s/.test(t) && !esSubtitulo(t);
}

const PALABRAS_CONTINUACION = new Set([
  "de", "del", "con", "y", "a", "en", "el", "la", "al", "o", "su", "sus", "los", "las", "e", "un", "una", "por", "para", "sobre",
]);

function seContinua(anterior: string, actual: string, anteriorCruda: string): boolean {
  const a = anterior.trim();
  if (!a) return false;
  if (/\s$/.test(anteriorCruda) && !/[.:]\s*$/.test(a)) return true; // el PDF dejó un espacio al final
  if (/^[a-záéíóúñ(]/.test(actual.trim())) return true;
  if (/[,(]$/.test(a)) return true;
  const ult = a.split(/\s+/).pop()!.toLowerCase();
  return PALABRAS_CONTINUACION.has(ult);
}

/**
 * En el PDF de dos columnas, la línea de la derecha (audio/vídeo) se pega al final de la de la izquierda:
 * «670 COFFEE BREAK COMPLETO 1: 1 Proyector LCD 4800 Lumens EUR 250.00 Custom Rate», «Fruta de temporada LA PAZ 09:00 - 20:00»,
 * «Refrescos variados Item Time 09:00 to 11:00». Se corta lo de la derecha y se deja lo de la izquierda.
 */
function quitarColumnaDerecha(l: string): string {
  if (RE_AGENDA.test(l)) return l;
  let t = l
    // (el equipo es el último «n Equipo…» antes del precio: «…OPCIÓN 4 VEGETARIANO 1 Proyector LCD…» deja «…OPCIÓN 4 VEGETARIANO»)
    .replace(/\s+\d+\s+[^\d\s](?:(?!\s\d{1,2}\s).)*?\bEUR\s*[\d.,]+\s+(?:Custom Rate|Full Day|Half Day|Per Day|Each)\s*$/i, "")
    .replace(/\s*\bItem Time \d{2}:\d{2} to \d{2}:\d{2}\s*$/i, "");
  // «CONVENCION HALL 17:30 - 18:00 LONDRES B 09:00 - 13:30»: dos rótulos «sala hora»; vale el primero
  t = t.replace(/^(.+?\d{2}:\d{2}\s*-\s*\d{2}:\d{2})\s+[A-ZÁÉÍÓÚÑ0-9\-+ ]{2,}\s+\d{2}:\d{2}\s*-\s*\d{2}:\d{2}$/, "$1");
  // «Fruta de temporada LA PAZ 09:00 - 20:00»: un plato seguido del rótulo de otra sala
  t = t.replace(/^(.*[a-záéíóúñ)])\s+[A-ZÁÉÍÓÚÑ0-9\-+ ]{3,}\s+\d{2}:\d{2}\s*-\s*\d{2}:\d{2}$/, "$1");
  return t.trim();
}

/** Quita las cabeceras de página ("H. Novotel ... 2/5"). */
function quitarCabeceras(lineas: string[]): string[] {
  const out: string[] = [];
  for (let i = 0; i < lineas.length; i++) {
    if (lineas[i].trim().startsWith("H. Novotel")) {
      let j = i;
      while (j < lineas.length && j < i + 12 && !RE_PIE_PAGINA.test(lineas[j].trim())) j++;
      if (j < lineas.length && RE_PIE_PAGINA.test(lineas[j].trim())) {
        i = j;
        continue;
      }
    }
    out.push(lineas[i]);
  }
  return out;
}

// ---------------------------------------------------------------------
// lector principal
// ---------------------------------------------------------------------

export function parsearOds(lineasCrudas: string[]): OdsParseada {
  const crudas = quitarCabeceras(lineasCrudas.map((l) => l.replace(/\r/g, "")));
  const lineas = crudas.map((l) => quitarColumnaDerecha(l.trim()));

  const res: OdsParseada = {
    numeroContrato: null, nombreReserva: null, cliente: null, estadoReserva: null,
    fechaLlegada: null, fechaSalida: null, intolerancias: null, servicios: [], avisos: [],
  };

  // ---- 1ª pasada: salas que aparecen en los bloques de comida
  const salas = new Set<string>(SALAS_CONOCIDAS);
  for (let i = 1; i < lineas.length; i++) {
    if (esInicioBloque(lineas, i) && pareceSala(lineas[i - 1])) salas.add(lineas[i - 1]);
  }
  const salasOrdenadas = [...salas].sort((a, b) => b.length - a.length);

  // ---- 2ª pasada: máquina de estados
  type Estado = "cabecera" | "agenda" | "comida" | "ignorar";
  let estado: Estado = "cabecera";
  let fechaActual: string | null = null;
  let servicioActual: ServicioAgenda | null = null;
  let claveNota: string | null = null;
  let bloqueActual: BloqueMenu | null = null;
  let ultimoPlatoCrudo = "";
  let seccionActual = "";
  let capturandoIntol = false;
  let enCatering = false; // dentro de «Catering Notes»: solo se recogen las alergias, intolerancias y dietas
  let ultimaIntol = "";
  let ultimaBebida = false;
  const intolGenerales: string[] = [];

  for (let i = 0; i < lineas.length; i++) {
    const l = lineas[i];
    if (!l) continue;

    // --- cabecera de reserva (solo se lee la primera vez)
    let m: RegExpMatchArray | null;
    if ((m = l.match(/^Account Name\s*:\s*(.*?)(?:\s+Booking Type\s*:.*)?$/))) {
      estado = "cabecera";
      if (!res.cliente) {
        let nombre = m[1].trim();
        const sig = lineas[i + 1] ?? "";
        if (sig && !sig.includes(":") && !/^Contact/.test(sig)) nombre += " " + sig;
        res.cliente = limpiarSensible(nombre);
      }
      continue;
    }
    if (estado === "cabecera") {
      if ((m = l.match(/Booking Name\s*:\s*(.*)$/)) && !res.nombreReserva) {
        let n = m[1].trim();
        const sig = lineas[i + 1] ?? "";
        if (sig && !sig.includes(":") && !/^(Address|Contract)/.test(sig) && sig.length < 12) n += " " + sig;
        res.nombreReserva = limpiarSensible(n);
      }
      // En la ODS real, el número va en «... Contract Number : 1449262» y el estado en «<ciudad> : TEN/TEN».
      if ((m = l.match(/Contract Number\s*:\s*(\d{5,9})\b/)) && !res.numeroContrato) res.numeroContrato = m[1];
      if ((m = l.match(/(?:^|:\s*)(DEF|TEN)\/\w+$/)) && !res.estadoReserva) {
        res.estadoReserva = m[1];
        // Formato antiguo: el número iba solo en la línea anterior.
        const prev = lineas[i - 1] ?? "";
        if (!res.numeroContrato && /^\d{5,9}$/.test(prev)) res.numeroContrato = prev;
      }
      if ((m = l.match(/Arrival\s*:\s*(\d{1,2})\s+(\w+)\s+(\d{4})/)) && !res.fechaLlegada)
        res.fechaLlegada = fechaIso(m[1], m[2], m[3]);
      if ((m = l.match(/Departure\s*:\s*(\d{1,2})\s+(\w+)\s+(\d{4})/)) && !res.fechaSalida)
        res.fechaSalida = fechaIso(m[1], m[2], m[3]);
    }

    // --- nueva fecha
    if ((m = l.match(/^Event schedule for \w+,\s*(\d{1,2})\s+(\w+)\s+(\d{4})/))) {
      fechaActual = fechaIso(m[1], m[2], m[3]);
      estado = "agenda";
      servicioActual = null;
      bloqueActual = null;
      claveNota = null;
      capturandoIntol = false;
      continue;
    }

    // --- alergias dichas en cualquier otra parte (carta, agenda, líneas «Event:»): se leen siempre
    if (estado !== "ignorar" && estado !== "cabecera" && !RE_CABECERA_RESERVA.test(l) && !RE_PRECIO_AV.test(l) && !RE_NO_ALERGIA.test(l) &&
      !INICIO_SECCION_IGNORADA.some((s) => l === s || l.startsWith(s + " ")) && !RE_SOLO_ROTULO.test(l)) {
      if (RE_ALERGIA_FUERTE.test(l) || (estado === "agenda" && /^Event:/i.test(l) && RE_ALERGIA.test(l))) intolGenerales.push(l.replace(/^Event:\s*/i, "").trim());
    }

    // --- «Audio / Video» metido en medio de la comida (las dos columnas del PDF se mezclan):
    // si justo después siguen platos, solo se quita el rótulo y se sigue en la comida.
    if (estado === "comida" && /^Audio \/ Video$/.test(l)) {
      const sig = lineas[i + 1] ?? "";
      if (sig && !esInicioSeccion(sig) && !RE_SALA_HORA.test(sig) && !RE_PRECIO_AV.test(sig)) continue;
      // «Audio / Video» + «HALL KOENJI 13:00 - 14:00» + «21 FINGER BUFFET OPCIÓN 4…»: es el menú siguiente, no la sección
      if (RE_SALA_HORA.test(sig) && arrancaMenu(lineas, i + 2)) continue;
    }
    // Líneas de equipos de audio/vídeo mezcladas entre los platos: «SALA hh:mm - hh:mm» y «1 Proyector … EUR 250.00 Full Day».
    if (estado === "comida" && (RE_PRECIO_AV.test(l) || (RE_SALA_HORA.test(l) && RE_PRECIO_AV.test(lineas[i + 1] ?? "")))) continue;

    // --- cambios de sección
    if (l === "Food") {
      estado = "comida";
      capturandoIntol = false;
      continue;
    }
    if (INICIO_SECCION_IGNORADA.some((s) => l === s || l.startsWith(s + " "))) {
      estado = "ignorar";
      capturandoIntol = false;
      claveNota = null;
      // notas (de catering, generales, de reserva o de alojamiento): se recoge toda alergia, intolerancia o dieta
      enCatering = /^(Catering|General|Reservation|Accommodations) Notes/.test(l);
      if (enCatering) {
        const rc = l.replace(/^(Catering|General|Reservation|Accommodations) Notes\s*/, "");
        if (rc && RE_ALERGIA.test(rc) && !RE_CABECERA_RESERVA.test(rc) && (RE_ALERGIA_FUERTE.test(rc) || !RE_NO_ALERGIA.test(rc))) {
          if (!RE_SOLO_ROTULO.test(rc)) intolGenerales.push(rc);
          capturandoIntol = true; ultimaIntol = rc;
        }
        continue;
      }
      // notas generales: solo lo que importa a cocina
      const resto = l.replace(/^General Notes\s*/, "").replace(/^General Notes\s*/, "");
      if (l.startsWith("General Notes") && /^(INTOLERANCIAS|ALERGIAS|ALERGENOS)/i.test(resto)) {
        intolGenerales.push(resto);
        capturandoIntol = true;
      }
      continue;
    }
    if (estado === "ignorar" && enCatering) {
      // Catering Notes: alergias, intolerancias y dietas (celíacos, vegetarianos, halal…), con sus líneas de continuación
      if (RE_ALERGIA.test(l) && !RE_CABECERA_RESERVA.test(l) && (RE_ALERGIA_FUERTE.test(l) || !RE_NO_ALERGIA.test(l))) {
        if (!RE_SOLO_ROTULO.test(l)) intolGenerales.push(l);
        capturandoIntol = true;
        ultimaIntol = l;
      } else if (capturandoIntol && !RE_CABECERA_RESERVA.test(l) &&
        (/^[•·o\-–]\s/.test(l) || /^\d+\s*(x|pax)\b/i.test(l) || /^x\s*\d/i.test(l) || (ultimaIntol.length >= 60 && l.length <= 45))) {
        intolGenerales.push(l);
        ultimaIntol = l;
      } else {
        capturandoIntol = false;
      }
      continue;
    }
    if (estado === "ignorar") {
      // dentro de notas generales: recoger la lista de intolerancias
      if (/^(INTOLERANCIAS|ALERGIAS|ALERGENOS|ALÉRGENOS)/i.test(l)) {
        intolGenerales.push(l);
        capturandoIntol = true;
      } else if (capturandoIntol && /^\d+\s*x\s+/i.test(l)) {
        intolGenerales.push(l);
      } else {
        capturandoIntol = false;
      }
      continue;
    }

    // --- agenda
    if (estado === "agenda" && fechaActual) {
      const ag = l.match(RE_AGENDA);
      if (ag) {
        // la línea puede continuar en las siguientes hasta "Post As"
        let resto = ag[4];
        let j = i + 1;
        while (j < lineas.length && j < i + 5 && !lineas[j].startsWith("Post As") && !RE_AGENDA.test(lineas[j]) && !lineas[j].includes(":")) {
          resto += " " + lineas[j];
          j++;
        }
        i = j - 1;
        servicioActual = nuevoServicio(fechaActual, ag[1], ag[2], ag[3], resto, salasOrdenadas);
        res.servicios.push(servicioActual);
        claveNota = null;
        continue;
      }
      if (l.startsWith("Post As")) continue;
      if (servicioActual) {
        // notas del servicio: "CLAVE: texto"
        const nota = l.match(/^([A-ZÁÉÍÓÚÑ][A-ZÁÉÍÓÚÑ &/]{1,40}|Event)\s*:\s*(.*)$/);
        if (nota) {
          claveNota = nota[1].trim();
          anadirNota(servicioActual, claveNota, nota[2], true);
        } else if (claveNota) {
          anadirNota(servicioActual, claveNota, l, false);
        }
      }
      continue;
    }

    // --- comida
    if (estado === "comida") {
      // inicio de bloque con la hora en la misma línea que la sala: «HALL SHINJUKU 13:00 - 15:00» + «38 FINGER BUFFET…»
      const mh = l.match(/^(.+?)\s+(\d{2}:\d{2})\s*-\s*(\d{2}:\d{2})$/);
      // (un menú lleva precio: «EUR 45.00 Per Person»; una línea de equipo, como «1 Proyector LCD», no)
      // (a veces las columnas dejan un «Food» suelto entre la sala y el menú)
      const kp = lineas[i + 1] === "Food" ? i + 2 : i + 1;
      const sigL = lineas[kp] ?? "";
      const esMenu = arrancaMenu(lineas, kp);
      if (mh && RE_SALA_HORA.test(l) && /^\d+\s/.test(sigL) && !esMenu) {
        i++; // rótulo «SALA hh:mm» de audio/vídeo con su línea de equipo
        continue;
      }
      if (mh && pareceSala(mh[1]) && esMenu) {
        const b = leerBloqueHoraEnSala(lineas, kp - 1, mh[1], mh[2], mh[3]);
        bloqueActual = b.bloque;
        seccionActual = "";
        ultimoPlatoCrudo = "";
        ultimaBebida = false;
        i = b.siguiente - 1;
        if (fechaActual) asignarBloque(res, fechaActual, bloqueActual);
        continue;
      }
      // inicio de bloque: línea de sala + línea "pax NOMBRE" + hora
      if (pareceSala(l) && esInicioBloque(lineas, i + 1)) {
        const b = leerBloque(lineas, i);
        if (b) {
          bloqueActual = b.bloque;
          seccionActual = "";
          ultimoPlatoCrudo = "";
          ultimaBebida = false;
          i = b.siguiente - 1;
          if (fechaActual) asignarBloque(res, fechaActual, bloqueActual);
          continue;
        }
      }
      // menú nuevo en la misma sala sin repetir su nombre: «180 COCKTAIL GASTRONÓMICO 1 EUR 48.00» + «Per Person» + «14:00 - 15:30»
      if (bloqueActual && RE_PAX.test(l) && /\bEUR\s*[\d.,]+/.test(l) && !RE_PRECIO_AV.test(l) && esInicioBloque(lineas, i)) {
        const b = leerBloque(lineas, i - 1);
        if (b) {
          b.bloque.sala = bloqueActual.sala;
          bloqueActual = b.bloque;
          seccionActual = "";
          ultimoPlatoCrudo = "";
          ultimaBebida = false;
          i = b.siguiente - 1;
          if (fechaActual) asignarBloque(res, fechaActual, bloqueActual);
          continue;
        }
      }
      if (!bloqueActual) continue;
      if (RE_SALA_HORA.test(l)) continue; // «BAHIA 09:00 - 20:00»: rótulo de otra columna, no un plato
      if (/^\d+\s+(Proyector|Pantalla|Micr[oó]fono|Atril|Ordenador|Altavoz|Altavoces|Flipchart|Pizarra)\b/i.test(l)) continue; // equipo de audio/vídeo
      if (/^Person$/i.test(l)) continue; // resto del «EUR 9.00 Per / Person» partido por las columnas
      if (esSubtitulo(l)) {
        seccionActual = l.replace(/\.+$/, "");
        ultimoPlatoCrudo = "";
        ultimaBebida = false;
        continue;
      }
      if (RE_BEBIDA.test(l)) {
        if (!/^glass$/i.test(l)) bloqueActual.bebidas.push(l);
        ultimoPlatoCrudo = "";
        ultimaBebida = !/^glass$/i.test(l);
        continue;
      }
      if (ultimaBebida) {
        // segunda línea de una bebida que se partió ("leche, leche sin lactosa, ...")
        const b = bloqueActual.bebidas;
        if (/^[a-záéíóúñ]/.test(l) || /[,]$/.test(b[b.length - 1] ?? "")) {
          b[b.length - 1] += " " + l;
          ultimaBebida = false;
          continue;
        }
        ultimaBebida = false;
      }
      const p = bloqueActual.platos;
      if (p.length && ultimoPlatoCrudo && seContinua(p[p.length - 1].texto, l, ultimoPlatoCrudo)) {
        p[p.length - 1].texto += " " + l;
      } else {
        p.push({ seccion: seccionActual, texto: l });
      }
      ultimoPlatoCrudo = crudas[i] ?? l;
    }
  }

  // las notas generales se repiten en cada página/día del PDF: cada frase una sola vez
  const intolUnicas = intolGenerales.filter((t, n) => intolGenerales.findIndex((u) => u.toLowerCase() === t.toLowerCase()) === n);
  if (intolUnicas.length) res.intolerancias = limpiarSensible(intolUnicas.join("; "));

  // Las copas (barra libre, «COPAS MARCAS STANDAR»…) son bebida, no cocina: no se leen.
  res.servicios = res.servicios.filter((s) => !(s.bloques.length > 0 && s.bloques.every(esBloqueDeBebida)));
  for (const s of res.servicios) s.bloques = s.bloques.filter((b) => !esBloqueDeBebida(b));
  // Solo interesa la comida: montajes, salas, guardarropa, lactancia, staff, azafatas, etc. son de otro departamento (los maîtres).
  const antes = res.servicios.length;
  res.servicios = res.servicios.filter(esServicioDeComida);
  const quitados = antes - res.servicios.length;
  if (quitados > 0)
    res.avisos.push(`Se han ignorado ${quitados} servicio${quitados === 1 ? "" : "s"} que no son de comida (montaje, salas, guardarropa, staff, copas…).`);

  if (!res.nombreReserva) res.avisos.push("No se ha encontrado el nombre de la reserva.");
  if (!res.servicios.length) res.avisos.push("No se ha encontrado ningún servicio en la agenda.");
  return res;
}

// Palabras de un servicio de comida o bebida.
const RE_COMIDA =
  /coffee|caf[eé]\b|cocktail|c[oó]ctel|coctel|cocktel|finger|buffet|desayuno|almuerzo|lunch|\bcena|dinner|comida|men[uú]|vino|brunch|merienda|\bcopas?\b|catering|welcome|ap[eé]ritivo|refresco|pausa|\bbreak\b|barra libre|\bgala\b|picoteo|[aá]gape|snack|bocadillo|tapas|brindis|bebida|bienvenida|paella|degustaci|banquete|working|pensi[oó]n|tentempi[eé]|champ[aá]n|champagne|\bcava\b|sangr[ií]a|helado|postre/i;
// Copas y barra libre: solo bebida, de otro departamento (no se leen ni se avisa de ellas).
const RE_SOLO_BEBIDA = /^(copas?\b|barra libre|open bar)/i;
/**
 * Bloque de bebida (no se lee): copas y barra libre por su nombre, o un bloque sin ningún plato cuya «comida» son solo
 * bebidas (p. ej. «VERMUT CON ARTE»: cervezas y refrescos variados). Un coffee no cuenta: el Básico no trae platos
 * escritos (lleva solo cookies) y sí es de cocina.
 */
export const esBloqueDeBebida = (b: { menuTexto: string; platos: unknown[]; bebidas: unknown[] }) =>
  RE_SOLO_BEBIDA.test(b.menuTexto.trim())
  || (b.platos.length === 0 && b.bebidas.length > 0 && !/coffee|caf[eé]|b[aá]sico|desayuno|\bbreak\b/i.test(b.menuTexto));
// Servicios de montaje y de espacios, que no son de cocina aunque la sala lleve un buffet cerca.
const RE_NO_COMIDA = /^(montaje|guardarropa|staff|azafat|lactancia|sala\b|camerino|hospitality|secretar[ií]a|bloqueo|auditorio|reuni[oó]n|reunion|plenaria|inauguraci)/i;

/** Un servicio es de comida si trae menú en la sección «Food» o su nombre habla de comida o bebida. */
export function esServicioDeComida(s: ServicioAgenda): boolean {
  if (s.bloques.length) return !s.bloques.every(esBloqueDeBebida);
  if (RE_SOLO_BEBIDA.test(s.funcion.trim())) return false; // «COPAS DESPEDIDA»: solo bebida
  const f = `${s.funcion} ${s.montaje}`;
  if (RE_COMIDA.test(f)) return !(RE_NO_COMIDA.test(s.funcion.trim()) && !/buffet|coffee|cocktail|c[oó]ctel|cena|almuerzo|desayuno|finger|catering|lunch|vino/i.test(s.funcion));
  return false;
}

const RE_SALA_HORA =/^[A-ZÁÉÍÓÚÑ0-9\-+ ]+\s+\d{2}:\d{2}\s*-\s*\d{2}:\d{2}$/;

/**
 * ¿La línea k es el comienzo de un menú («pax NOMBRE» con su precio «EUR 45.00 Per Person» en la misma línea o en la siguiente)?
 * Una línea de equipo («1 Proyector LCD … EUR 250.00 Full Day») lleva precio pero no es un menú.
 */
function arrancaMenu(lineas: string[], k: number): boolean {
  const t = lineas[k] ?? "";
  const conPrecio = (x: string) => /\bEUR\s*[\d.,]+/.test(x) && !RE_PRECIO_AV.test(x);
  return RE_PAX.test(t) && !esSubtitulo(t) && !RE_PRECIO_AV.test(t) &&
    (conPrecio(t) || (conPrecio(lineas[k + 1] ?? "") && !RE_SALA_HORA.test(lineas[k + 1] ?? "")));
}

function esInicioSeccion(l: string): boolean {
  return l === "Food" || /^(Billing Instruction|General Notes|Accommodations Notes|Reservation Notes|Catering Notes|Room Type|Event schedule|Beverage Service)/.test(l);
}

// Precio de un equipo («EUR 250.00 Full Day», «EUR 450.00 Custom Rate»): un precio seguido de algo que no es «Per Person».
const RE_PRECIO_AV = /\bEUR\s*[\d.,]+\s+(?!Per(\s+Person)?\s*$)\S/i;

function leerBloqueHoraEnSala(
  lineas: string[], iSala: number, sala: string, ini: string, fin: string,
): { bloque: BloqueMenu; siguiente: number } {
  const mp = lineas[iSala + 1].match(RE_PAX)!;
  let j = iSala + 2;
  const partes = [mp[2]];
  // el nombre del menú sigue en la línea siguiente si el precio aún no ha salido
  if (!/\bEUR\s*[\d.,]+/.test(mp[2]) && /\bEUR\s*[\d.,]+/.test(lineas[j] ?? "")) {
    partes.push(lineas[j]);
    j++;
  }
  // «… EUR 45.00 Per» + «Person»
  if (/\bPer$/i.test(partes[partes.length - 1]) && /^Person$/i.test(lineas[j] ?? "")) j++;
  const menuTexto = partes
    .join(" ")
    .replace(/\s*(EUR\s*)?\d+([.,]\d+)?\s*(EUR\s*)?Per(\s*Person)?\s*$/i, "")
    .replace(/\s*(EUR\s*)?\d+([.,]\d+)?\s*(EUR\s*)?Per\s*Person/i, "")
    .replace(/\s+/g, " ")
    .trim();
  return {
    bloque: { sala, pax: Number(mp[1]), menuTexto, horaInicio: ini, horaFin: fin, platos: [], bebidas: [] },
    siguiente: j,
  };
}

function esInicioBloque(lineas: string[], i: number): boolean {
  if (i >= lineas.length || !RE_PAX.test(lineas[i])) return false;
  if (esSubtitulo(lineas[i])) return false;
  for (let j = i + 1; j <= i + 4 && j < lineas.length; j++) {
    if (RE_HORA.test(lineas[j])) return true;
  }
  return false;
}

function leerBloque(lineas: string[], iSala: number): { bloque: BloqueMenu; siguiente: number } | null {
  const sala = lineas[iSala];
  const mp = lineas[iSala + 1].match(RE_PAX)!;
  const pax = Number(mp[1]);
  const partes = [mp[2]];
  let j = iSala + 2;
  while (j < lineas.length && !RE_HORA.test(lineas[j])) {
    partes.push(lineas[j]);
    j++;
  }
  if (j >= lineas.length) return null;
  const h = lineas[j].match(RE_HORA)!;
  const menuTexto = partes
    .join(" ")
    .replace(/\s*(EUR\s*)?\d+([.,]\d+)?\s*(EUR\s*)?Per(\s*Person)?\s*$/i, "")
    .replace(/\s*(EUR\s*)?\d+([.,]\d+)?\s*(EUR\s*)?Per\s*Person/i, "")
    .replace(/\s+/g, " ")
    .trim();
  return {
    bloque: { sala, pax, menuTexto, horaInicio: h[1], horaFin: h[2], platos: [], bebidas: [] },
    siguiente: j + 1,
  };
}

function nuevoServicio(
  fecha: string, ini: string, fin: string, estado: string, resto: string, salas: string[],
): ServicioAgenda {
  const t = resto.replace(/\s+/g, " ").trim();
  let funcionSala = t;
  let paxAgenda: number | null = null;
  let montaje = "";
  let funcion = "";
  let sala = "";
  // 1) Sala conocida seguida del número de personas: así «DUQUE 2 12» es la sala DUQUE 2 con 12 pax, no 2 pax.
  for (const s of salas) {
    const mm = t.match(new RegExp(`^(.+?)\\s+${s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s+(\\d{1,4})\\b\\s*(.*)$`, "i"));
    if (mm) {
      funcion = mm[1].trim();
      sala = s;
      paxAgenda = Number(mm[2]);
      montaje = mm[3].replace(/^H\d+\s*/, "").trim();
      break;
    }
  }
  // 2) Si no, el primer número es el de personas y la sala se reconoce al final del nombre.
  if (!sala) {
    // (un número seguido de un guion, como el «1» de «HALL DESPACHOS 1-4», es parte del nombre de la sala, no las personas)
    const m = t.match(/^(.*?)\s+(\d{1,4})(?!\d)(?!\s*-\s*\d)\s*(.*)$/);
    if (m) {
      funcionSala = m[1];
      paxAgenda = Number(m[2]);
      montaje = m[3].replace(/^H\d+\s*/, "").trim();
    }
    funcion = funcionSala;
    const nf = normalizar(funcionSala);
    for (const s of salas) {
      const ns = normalizar(s);
      if (nf.endsWith(ns) && nf.length > ns.length) {
        sala = s;
        funcion = funcionSala.slice(0, funcionSala.length - s.length).trim();
        break;
      }
    }
  }
  // El nombre de la función puede partirse en dos líneas y el PDF lo mezcla con el montaje:
  // «H9298 FINGER» + «VIENA BUFFET» = función «… VIENA», montaje «FINGER BUFFET».
  const partido = montaje.match(/^FINGER\s+(.+?)\s+BUFFET$/i);
  if (partido && /^[A-ZÁÉÍÓÚÑ0-9\- ]+$/.test(partido[1])) {
    funcion = `${funcion} ${partido[1]}`.trim();
    montaje = "FINGER BUFFET";
  }
  return {
    fecha, horaInicio: ini, horaFin: fin, estado, funcion, sala, paxAgenda, montaje,
    intolerancias: null, notas: null, bloques: [],
  };
}

const CLAVES_UTILES = /^(EVENT|INTOLERANCIAS?|ALERGIAS?( E INTOLERANCIAS)?|ALERGENOS|ALÉRGENOS|OBSERVACIONES|COCINA|DIETAS?|MENU|MENÚ)$/i;

function anadirNota(s: ServicioAgenda, clave: string, texto: string, nueva: boolean) {
  if (!CLAVES_UTILES.test(clave)) return;
  const limpio = limpiarSensible(texto.trim());
  if (!limpio) return;
  const esIntol = /INTOLERANCIA|ALERGI|ALERGEN|ALÉRGEN/i.test(clave);
  const campo = esIntol ? "intolerancias" : "notas";
  const actual = s[campo];
  const pieza = nueva ? `${clave}: ${limpio}` : limpio;
  s[campo] = actual ? (nueva ? `${actual} | ${pieza}` : `${actual} ${pieza}`) : pieza;
}

function asignarBloque(res: OdsParseada, fecha: string, b: BloqueMenu) {
  const delDia = res.servicios.filter((s) => s.fecha === fecha);
  let s =
    delDia.find((x) => x.horaInicio === b.horaInicio && x.horaFin === b.horaFin && normalizar(x.sala) === normalizar(b.sala)) ??
    delDia.find((x) => x.horaInicio === b.horaInicio && x.horaFin === b.horaFin) ??
    delDia.find((x) => x.horaInicio === b.horaInicio);
  if (!s) {
    res.avisos.push(`Hay un menú (${b.menuTexto}, ${b.horaInicio}-${b.horaFin}) que no aparece en la agenda del ${fecha}.`);
    s = {
      fecha, horaInicio: b.horaInicio, horaFin: b.horaFin, estado: "", funcion: b.menuTexto, sala: b.sala,
      paxAgenda: null, montaje: "", intolerancias: null, notas: null, bloques: [],
    };
    res.servicios.push(s);
  }
  s.bloques.push(b);
}







