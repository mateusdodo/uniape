export function SeloProprietario({ verificado }: { verificado: boolean }) {
  return (
    <p
      className={`inline-block px-2 py-1 font-mono text-[10px] font-bold uppercase ${
        verificado
          ? "bg-accent text-accent-foreground"
          : "border border-accent/50 bg-accent/15 text-accent-foreground"
      }`}
    >
      {verificado ? "✓ Proprietário verificado" : "⚠️ Proprietário não verificado"}
    </p>
  );
}

export function AvisoProprietarioNaoVerificado({
  verificado,
  className = "",
}: {
  verificado: boolean;
  className?: string;
}) {
  if (verificado) return null;

  return (
    <div
      role="note"
      aria-label="Aviso de segurança sobre anunciante não verificado"
      className={`border-l-4 border-accent bg-accent/10 p-3 text-xs leading-relaxed text-secondary ${className}`}
    >
      <strong>Atenção:</strong> Este anunciante ainda não verificou documentos. Nunca faça
      transferências ou pagamentos antecipados antes de visitar o imóvel pessoalmente.
    </div>
  );
}
