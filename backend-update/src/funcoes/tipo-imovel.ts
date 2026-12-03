import { z } from "zod";

export const tipoImovel = z.enum([
  "quarto",
  "quarto_compartilhado",
  "casa",
  "kitnet",
  "apartamento",
]);
