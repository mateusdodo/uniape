const TIPO_LABELS: Record<string, string> = {
  quarto: "Quarto individual",
  quarto_compartilhado: "Quarto compartilhado",
  casa: "Casa",
  kitnet: "Kitnet",
  apartamento: "Apartamento",
};

export function gerarTituloImovel(tipo: string, bairro: string, complemento?: string): string {
  const tipoLabel = TIPO_LABELS[tipo] ?? "Imóvel";
  const titulo = `${tipoLabel} em ${bairro.trim()}`;
  const detalhe = complemento?.trim();
  const detalheLimitado = detalhe?.slice(0, Math.max(0, 120 - titulo.length - 3)).trim();
  return detalheLimitado ? `${titulo} — ${detalheLimitado}` : titulo;
}
