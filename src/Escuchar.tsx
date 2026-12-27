// Lee en voz alta la preparación con la voz en español del propio dispositivo.
import { useEffect, useState } from "react";

export default function Escuchar({ pasos }: { pasos: string[] }) {
  const [leyendo, setLeyendo] = useState(false);
  const voz = typeof window !== "undefined" ? window.speechSynthesis : undefined;
  // Al salir de la ficha se calla.
  useEffect(() => () => voz?.cancel(), [voz]);
  if (!voz) return null;

  function alternar() {
    if (!voz) return;
    voz.cancel();
    if (leyendo) return setLeyendo(false);
    // Un paso por frase: los textos largos de una vez se cortan en algunos móviles.
    pasos.forEach((p, n) => {
      const u = new SpeechSynthesisUtterance(p.replace(/^## /, ""));
      u.lang = "es-ES";
      u.rate = 0.95;
      if (n === pasos.length - 1) u.onend = () => setLeyendo(false);
      voz.speak(u);
    });
    setLeyendo(true);
  }

  return (
    <button type="button" onClick={alternar} aria-pressed={leyendo} className="btn btn-sm print:hidden">
      {leyendo ? "⏹ Parar" : "🔊 Escuchar"}
    </button>
  );
}
