// Calculadora del aliño de garbanzo: se escriben los gramos y da el aliño y los limones.
export default function CalculadoraGarbanzo({ garbanzo, gramosAlino, limones, alCambiar }: {
  garbanzo: string; gramosAlino: string; limones: string; alCambiar: (t: string) => void;
}) {
  const n = Number(garbanzo.replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", ".")) || 0;
  const poner = (v: number) => alCambiar(String(Math.max(0, Math.round(v * 100) / 100)).replace(".", ","));
  const paso = "flex h-14 w-14 shrink-0 items-center justify-center rounded-full border border-white/30 bg-white/10 text-3xl font-bold leading-none active:bg-white/25";
  return (
    <section className="overflow-hidden rounded-3xl bg-bosque-800 text-crema shadow-lg print:hidden">
      <div className="p-5 text-center">
        <h3 className="text-xs font-bold uppercase tracking-[0.18em] text-cobre-300">Calculadora de aliño</h3>
        <label htmlFor="gramos-garbanzo" className="mt-2 block text-sm text-bosque-200">Garbanzo escurrido (g)</label>
        <div className="mt-3 flex items-center justify-center gap-3">
          <button type="button" className={paso} onClick={() => poner(n - 100)} aria-label="100 gramos menos">−</button>
          <input
            id="gramos-garbanzo" type="text" inputMode="numeric" value={garbanzo}
            onChange={(e) => alCambiar(e.target.value)} onFocus={(e) => e.target.select()}
            className="h-20 w-40 rounded-2xl border-0 bg-white text-center text-4xl font-bold tabular-nums text-bosque-900"
          />
          <button type="button" className={paso} onClick={() => poner(n + 100)} aria-label="100 gramos más">+</button>
        </div>
        <div className="mt-4 flex justify-center gap-2">
          {[1000, 2500, 5000, 10000].map((v) => (
            <button
              key={v} type="button" onClick={() => poner(v)} aria-pressed={n === v}
              className={`min-h-10 flex-1 whitespace-nowrap rounded-full px-1 text-sm font-bold ${n === v ? "bg-cobre-100 text-cobre-700" : "bg-white/10"}`}
            >
              {v.toLocaleString("es-ES", { useGrouping: "always" })} g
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
