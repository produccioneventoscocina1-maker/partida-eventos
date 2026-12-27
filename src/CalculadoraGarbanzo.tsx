// Calculadora del aliño de garbanzo: se escribe el garbanzo, en gramos o kilos, y da el aliño y los limones.
import { useState } from "react";

type Medida = "g" | "kg";
const factor = (m: Medida) => (m === "kg" ? 1000 : 1);
// En gramos el punto es de millares («2.500»); en kilos es el decimal.
const leer = (t: string, m: Medida) => Math.max(0, Number((m === "g" ? t.replace(/\.(?=\d{3}(\D|$))/g, "") : t).replace(",", ".")) || 0) * factor(m);
const escribir = (gramos: number, m: Medida) => String(Math.round((gramos / factor(m)) * 1000) / 1000).replace(".", ",");

export default function CalculadoraGarbanzo({ gramos, gramosAlino, limones, alCambiar }: {
  gramos: number; gramosAlino: string; limones: string; alCambiar: (gramos: number) => void;
}) {
  const [medida, setMedida] = useState<Medida>("g");
  const [texto, setTexto] = useState<string | null>(null);
  // Se respeta lo escrito mientras siga valiendo lo mismo; si la cantidad cambia desde fuera, se enseña la nueva.
  const valor = texto !== null && Math.abs(leer(texto, medida) - gramos) < 0.1 ? texto : escribir(gramos, medida);
  const poner = (g: number) => {
    const v = Math.max(0, Math.round(g));
    setTexto(escribir(v, medida));
    alCambiar(v);
  };
  const paso = "flex h-14 w-14 shrink-0 items-center justify-center rounded-full border border-white/30 bg-white/10 text-3xl font-bold leading-none active:bg-white/25";
  return (
    <section className="overflow-hidden rounded-3xl bg-bosque-800 text-crema shadow-lg print:hidden">
      <div className="p-5 text-center">
        <h3 className="text-xs font-bold uppercase tracking-[0.18em] text-cobre-300">Calculadora de aliño</h3>
        <p className="mt-3 text-sm text-bosque-200">Garbanzo escurrido</p>
        <div className="mx-auto mt-2 flex w-48 gap-1 rounded-full bg-white/10 p-1" aria-label="Unidad del garbanzo">
          {(["g", "kg"] as const).map((m) => (
            <button
              key={m} type="button" aria-pressed={medida === m}
              onClick={() => { setMedida(m); setTexto(null); }}
              className={`min-h-10 flex-1 rounded-full text-sm font-bold ${medida === m ? "bg-crema text-bosque-900" : ""}`}
            >
              {m === "g" ? "Gramos" : "Kilos"}
            </button>
          ))}
        </div>
        <div className="mt-4 flex items-center justify-center gap-3">
          <button type="button" className={paso} onClick={() => poner(gramos - 100)} aria-label="100 gramos menos">−</button>
          <input
            type="text" inputMode="decimal" value={valor} aria-label={`Garbanzo escurrido (${medida})`}
            onChange={(e) => { setTexto(e.target.value); alCambiar(leer(e.target.value, medida)); }}
            onFocus={(e) => e.target.select()}
            className="h-20 w-40 rounded-2xl border-0 bg-white text-center text-4xl font-bold tabular-nums text-bosque-900"
          />
          <button type="button" className={paso} onClick={() => poner(gramos + 100)} aria-label="100 gramos más">+</button>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 bg-crema p-4 text-bosque-900">
        <div className="rounded-2xl bg-white p-3 text-center shadow-sm">
          <p className="text-2xl" aria-hidden="true">🫒</p>
          <p className="text-3xl font-bold tabular-nums">{gramosAlino}<span className="ml-1 text-base font-normal">g</span></p>
          <p className="text-xs font-bold uppercase tracking-wide text-stone-500">Aliño</p>
        </div>
        <div className="rounded-2xl bg-white p-3 text-center shadow-sm">
          <p className="text-2xl" aria-hidden="true">🍋</p>
          <p className="text-3xl font-bold tabular-nums">{limones}</p>
          <p className="text-xs font-bold uppercase tracking-wide text-stone-500">Limones (ralladura)</p>
        </div>
      </div>
    </section>
  );
}
