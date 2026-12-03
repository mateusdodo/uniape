export const TIPO_LABELS: Record<string, string> = {
  quarto: "Quarto individual",
  quarto_compartilhado: "Quarto compartilhado",
  casa: "Casa",
  republica: "Casa",
  kitnet: "Kitnet",
  apartamento: "Apartamento",
};

export const TIPO_BADGES: Record<string, string> = {
  quarto: "QUARTO INDIVIDUAL",
  quarto_compartilhado: "QUARTO COMPARTILHADO",
  casa: "CASA",
  republica: "CASA",
  kitnet: "KITNET",
  apartamento: "APARTAMENTO",
};

export const BAIRROS_QUIXADA = [
  "Alto da Boa Vista",
  "Alto São Francisco",
  "Baviera",
  "Bôto",
  "Campo Novo",
  "Campo Velho",
  "Carrascal",
  "Cedro",
  "Centro",
  "Cohab",
  "Combate",
  "Curicaca",
  "Herval",
  "Irajá",
  "Jardim dos Monólitos",
  "Monte Alegre",
  "Nova Jerusalém",
  "Planalto Renascer",
  "Planalto Universitário",
  "Putiú",
  "São João",
  "Triângulo",
];

export function gerarTituloImovel(tipo: string, bairro: string, complemento?: string): string {
  const tipoLabel = TIPO_LABELS[tipo] ?? "Imóvel";
  const titulo = `${tipoLabel} em ${bairro.trim()}`;
  const detalhe = complemento?.trim();
  const detalheLimitado = detalhe?.slice(0, Math.max(0, 120 - titulo.length - 3)).trim();
  return detalheLimitado ? `${titulo} — ${detalheLimitado}` : titulo;
}

export function formatPreco(valor: number): string {
  return valor.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  });
}

export function whatsappLink(
  telefone: string | null,
  titulo: string,
  mensagem?: string,
): string | null {
  if (!telefone) return null;
  const digits = telefone.replace(/\D/g, "");
  if (digits.length < 10 || digits.length > 13) return null;
  const numero = digits.startsWith("55") ? digits : `55${digits}`;
  const msg = encodeURIComponent(
    mensagem ?? `Olá! Vi "${titulo}" no UniApê e gostaria de saber mais sobre a vaga.`,
  );
  return `https://wa.me/${numero}?text=${msg}`;
}
