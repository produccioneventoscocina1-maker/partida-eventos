// Lee en voz alta la preparación con una voz en español del propio dispositivo.
import { useEffect, useState } from "react";

const CLAVE = "voz-recetas";

// Las voces «naturales» y las de red suenan menos robóticas; se prefieren las de España.
function nota(v: SpeechSynthesisVoice): number {
  return (/natural|neural|premium|enhanced|mejorad/i.test(v.name) ? 8 : 0) + (/google/i.test(v.name) ? 4 : 0) +
    (v.localService ? 0 : 2) + (/es[-_]ES/i.test(v.lang) ? 1 : 0);
}

export default function Escuchar({ pasos }: { pasos: string[] }) {
  const [leyendo, setLeyendo] = useState(false);
  const [voces, setVoces] = useState<SpeechSynthesisVoice[]>([]);
  const [elegida, setElegida] = useState(() => localStorage.getItem(CLAVE) ?? "");
  const habla = typeof window !== "undefined" ? window.speechSynthesis : undefined;

  useEffect(() => {
    if (!habla) return;
    // En muchos móviles la lista de voces llega un poco después.
    const cargar = () => setVoces(habla.getVoices().filter((v) => /^es([-_]|$)/i.test(v.lang)).sort((a, b) => nota(b) - nota(a)));
    cargar();
    habla.addEventListener("voiceschanged", cargar);
    return () => {
      habla.removeEventListener("voiceschanged", cargar);
      habla.cancel(); // al salir de la ficha se calla
    };
  }, [habla]);
  if (!habla) return null;
  const voz = voces.find((v) => v.voiceURI === elegida) ?? voces[0];

  function leer(v: SpeechSynthesisVoice | undefined) {
    if (!habla) return;
    // Frase a frase: hace pausas naturales y los textos largos no se cortan.
    const frases = pasos.flatMap((p) => p.replace(/^## /, "").split(/(?<=[.:;])\s+/));
    frases.forEach((f, n) => {
      const u = new SpeechSynthesisUtterance(f);
      if (v) u.voice = v;
      u.lang = v?.lang ?? "es-ES";
      if (n === frases.length - 1) u.onend = () => setLeyendo(false);
      habla.speak(u);
    });
    setLeyendo(true);
  }

  function alternar() {
    habla?.cancel();
    if (leyendo) setLeyendo(false);
    else leer(voz);
  }

  function cambiar(uri: string) {
    setElegida(uri);
    localStorage.setItem(CLAVE, uri);
    habla?.cancel();
    if (leyendo) leer(voces.find((v) => v.voiceURI === uri));
  }

  return (
    <div className="flex items-center gap-2 print:hidden">
      {voces.length > 1 && (
        <select value={voz?.voiceURI ?? ""} onChange={(e) => cambiar(e.target.value)} aria-label="Voz" className="campo !mt-0 !w-28">
          {voces.map((v, n) => <option key={v.voiceURI} value={v.voiceURI}>{`Voz ${n + 1} · ${v.name}`}</option>)}
        </select>
      )}
      <button type="button" onClick={alternar} aria-pressed={leyendo} className="btn btn-sm">
        {leyendo ? "⏹ Parar" : "🔊 Escuchar"}
      </button>
    </div>
  );
}
