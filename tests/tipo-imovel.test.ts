import { expect, test } from "bun:test";
import { tipoImovel } from "../src/lib/tipo-imovel";
import { gerarTituloImovel } from "../src/lib/imovel-format";

test("Casa substitui República completa nos novos anúncios", () => {
  expect(tipoImovel.safeParse("casa").success).toBe(true);
  expect(tipoImovel.safeParse("quarto_compartilhado").success).toBe(true);
  expect(tipoImovel.safeParse("republica").success).toBe(false);
});

test("título de anúncio é padronizado com complemento opcional", () => {
  expect(gerarTituloImovel("casa", "Planalto Universitário")).toBe(
    "Casa em Planalto Universitário",
  );
  expect(gerarTituloImovel("quarto", "Centro")).toBe("Quarto individual em Centro");
  expect(gerarTituloImovel("quarto_compartilhado", "Centro", "mobiliado")).toBe(
    "Quarto compartilhado em Centro — mobiliado",
  );
});
