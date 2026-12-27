// Apartados de las notas de una receta («## Título»), cada uno en su propio bloque.
export interface Apartado { titulo: string; lineas: string[] }

export function apartados(lineas: string[]): Apartado[] {
  const lista: Apartado[] = [];
  for (const l of lineas) {
    if (l.startsWith("## ")) lista.push({ titulo: l.slice(3), lineas: [] });
    else if (lista.length) lista[lista.length - 1].lineas.push(l);
    else lista.push({ titulo: "", lineas: [l] });
  }
  return lista;
}

// «Refrigerado (0–4 °C): 7 a 10 días. Explicación» → condición, duración y explicación.
const CONDICION = /^([^:]+):\s*(.+?)(?:\.\s+(.*)|\.?)$/;

export default function Bloques({ notas }: { notas: string[] }) {
  return (
    <>
      {apartados(notas).map((ap, k) => {
        const conserva = /^conservaci/i.test(ap.titulo);
        return (
          <section key={k} className="rounded-2xl border border-stone-200 p-4">
            {ap.titulo && <h3 className="mb-3 border-b-2 border-bosque-800 pb-2 text-lg font-bold">{ap.titulo}</h3>}
            <div className="space-y-3">
              {ap.lineas.map((l, n) => {
                const c = conserva ? CONDICION.exec(l) : null;
                const num = /^(\d+)\.\s*(.*)$/.exec(l);
                if (c)
                  return (
                    <div key={n} className="rounded-xl border border-bosque-200 bg-bosque-50 p-3 text-bosque-900">
                      <p className="text-sm font-bold">{c[1]}</p>
                      <p className="text-lg font-bold first-letter:uppercase">{c[2]}</p>
                      {c[3] && <p className="mt-1 text-sm leading-relaxed">{c[3]}</p>}
                    </div>
                  );
                return (
                  <div key={n} className="flex gap-3 rounded-xl bg-stone-100 p-3 text-sm leading-relaxed">
                    {num && <span className="font-bold text-cobre-700">{num[1]}</span>}
                    <span>{num ? num[2] : l}</span>
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}
    </>
  );
}
