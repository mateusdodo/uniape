import { OPCOES_CONVIVENCIA, type FichaConvivencia } from "@/lib/convivencia";
export function FichaConvivenciaResumo({ ficha, coletivo = false }: { ficha?: FichaConvivencia | null; coletivo?: boolean }) {
  if (!ficha || Object.keys(ficha).length === 0) return <p className="text-sm text-muted-foreground">{coletivo ? "Resumo coletivo ainda indisponível." : "Ficha de convivência não preenchida."}</p>;
  return <div className="space-y-3">
    <dl className="grid gap-3 sm:grid-cols-2">
      {Object.entries(OPCOES_CONVIVENCIA).map(([key, op]) => {
        const value = ficha[key as keyof FichaConvivencia];
        const label = value ? (op.valores as Record<string, string>)[value] : null;
        return label ? <div key={key}><dt className="font-mono text-[10px] uppercase text-muted-foreground">{op.label}</dt><dd className="text-sm">{label}</dd></div> : null;
      })}
    </dl>
    {!coletivo && ficha.bio && <p className="break-words text-sm">{ficha.bio}</p>}
  </div>;
}