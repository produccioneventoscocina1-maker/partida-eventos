// Si la app lleva abierta desde antes de una publicación, avisa para actualizarla.
import { useEffect, useState } from "react";

export default function AvisoVersion() {
  const [hay, setHay] = useState(false);
  useEffect(() => {
    const actual = document.querySelector<HTMLScriptElement>('script[type="module"][src*="assets/"]')?.getAttribute("src");
    if (!actual) return;
    async function mirar() {
      if (document.visibilityState !== "visible") return;
      try {
        const html = await (await fetch(location.pathname, { cache: "no-store" })).text();
        if (html.includes("assets/") && !html.includes(actual!)) setHay(true);
      } catch {
        // sin conexión: se mira la próxima vez
      }
    }
    document.addEventListener("visibilitychange", mirar);
    const reloj = setInterval(mirar, 5 * 60_000);
    return () => {
      document.removeEventListener("visibilitychange", mirar);
      clearInterval(reloj);
    };
  }, []);
  if (!hay) return null;
  return (
    <button type="button" onClick={() => location.reload()} className="btn fixed inset-x-4 bottom-24 z-50 !border-bosque-800 !bg-bosque-800 !text-white shadow-lg print:hidden">
      Hay una versión nueva. Toca para actualizar
    </button>
  );
}
