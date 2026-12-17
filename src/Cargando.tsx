import { Marca } from "./ui";

export default function Cargando() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 text-sm text-stone-500">
      <Marca className="h-12 w-12 animate-pulse" />
      Cargando…
    </div>
  );
}
