import { z } from "zod";

export const OPCOES_CONVIVENCIA = {
  rotina: { label: "Rotina / horários", valores: { diurna: "Diurna (cedo)", noturna: "Noturna (tarde)", variada: "Variada" } },
  ocupacao: { label: "Ocupação diária", valores: { fora: "Fora o dia todo", casa: "Trabalho/estudo em casa", misto: "Misto" } },
  fumo: { label: "Fumo", valores: { nao: "Não fumo", fora: "Apenas fora de casa", fumante: "Fumante" } },
  pets: { label: "Pets", valores: { nao: "Não tenho", tenho: "Tenho pet", convivo: "Convivo bem" } },
  social: { label: "Social / visitas", valores: { silencioso: "Silencioso / poucas visitas", moderado: "Moderado aos fins de semana", movimentada: "Gosto de casa movimentada" } },
} as const;
export const fichaSchema = z.object({
  rotina: z.enum(["diurna", "noturna", "variada"]).optional(),
  ocupacao: z.enum(["fora", "casa", "misto"]).optional(),
  fumo: z.enum(["nao", "fora", "fumante"]).optional(),
  pets: z.enum(["nao", "tenho", "convivo"]).optional(),
  social: z.enum(["silencioso", "moderado", "movimentada"]).optional(),
  bio: z.string().max(140).optional(),
}).strict();
export type FichaConvivencia = z.infer<typeof fichaSchema>;
export function classificacao(p: { tipo_conta: string; status_moradia?: string | null }) {
  return p.tipo_conta === "proprietario" ? "Proprietário" : p.status_moradia === "morando" ? "Inquilino" : "";
}
export const AVISO_DIAS = 15;
export const MAX_FOTOS = 5;
export function validarFotos(files: readonly { type: string; size: number }[], existentes = 0) {
  if (files.length + existentes > MAX_FOTOS) throw new Error("Escolha no máximo 5 imagens.");
  for (const file of files) {
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size === 0) throw new Error("Escolha imagens JPG, PNG ou WebP válidas.");
    if (file.size > 5 * 1024 * 1024) throw new Error("Cada imagem deve ter até 5 MB.");
  }
}