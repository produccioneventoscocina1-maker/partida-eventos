// Calculadora del aliño de garbanzo: se eligen los kilos y da el aliño y los limones.
export default function CalculadoraGarbanzo({ kilos, gramosAlino, limones, alCambiar }: {
  kilos: string; gramosAlino: string; limones: string; alCambiar: (t: string) => void;
}) {
  const n = Number(kilos.replace(",", ".")) || 0;
  const poner = (v: number) => alCambiar(String(Math.max(0, Math.round(v * 100) / 100)).replace(".", ","));
  const paso = "flex h-14 w-14 shrink-0 items-center justify-center rounded-full border border-white/30 bg-white/10 text-3xl font-bold leading-none active:bg-white/25";
  return (
    <section className="overflow-hidden rounded-3xl bg-bosque-800 text-crema shadow-lg print:hidden">
      <div className="p-5 text-center">
        <h3 className="text-xs font-bold uppercase tracking-[0.18em] text-cobre-300">Calculadora de aliño</h3>
        <label htmlFor="kilos-garbanzo" className="mt-2 block text-sm text-bosque-200">Garbanzo escurrido (kg)</label>
        <div className="mt-3 flex items-center justify-center gap-3">
          <button type="button" className={paso} onClick={() => poner(n - 1)} aria-label="Un kilo menos">−</button>
          <input
            id="kilos-garbanzo" type="text" inputMode="decimal" value={kilos}
            onChange={(e) => alCambiar(e.target.value)} onFocus={(e) => e.target.select()}
            className="h-20 w-32 rounded-2xl border-0 bg-white text-center text-4xl font-bold tabular-nums text-bosque-900"
          />
          <button type="button" className={paso} onClick={() => poner(n + 1)} aria-label="Un kilo más">+</button>
        </div>
        <div className="mt-4 flex justify-center gap-2">
          {[1, 5, 10, 20].map((v) => (
            <button
              key={v} type="button" onClick={() => poner(v)} aria-pressed={n === v}
              className={`min-h-10 rounded-full px-4 text-sm font-bold ${n === v ? "bg-cobre-100 text-cobre-700" : "bg-white/10"}`}
            >
              {v} kg
            </button>
          ))}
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
