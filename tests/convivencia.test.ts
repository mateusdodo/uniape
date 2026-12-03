import { describe, test, expect } from "bun:test";
import { classificacao, fichaSchema, validarFotos } from "../src/lib/convivencia";

describe("convivência universal", () => {
  test("usuário comum não recebe tag de inquilino", () => {
    expect(classificacao({ tipo_conta: "comum", status_moradia: "procurando" })).toBe("");
  });
  test("moradia ativa identifica inquilino", () => {
    expect(classificacao({ tipo_conta: "comum", status_moradia: "morando" })).toBe("Inquilino");
  });
  test("proprietário mantém sua classificação", () => {
    expect(classificacao({ tipo_conta: "proprietario", status_moradia: "morando" })).toBe("Proprietário");
  });
  test("bio permite 140 caracteres e rejeita 141", () => {
    expect(fichaSchema.safeParse({ bio: "a".repeat(140) }).success).toBe(true);
    expect(fichaSchema.safeParse({ bio: "a".repeat(141) }).success).toBe(false);
  });
  test("ficha não exige curso nem instituição", () => {
    expect(fichaSchema.parse({ rotina: "diurna", ocupacao: "fora" })).toEqual({ rotina: "diurna", ocupacao: "fora" });
  });
  test("anúncio aceita cinco fotos e rejeita a sexta", () => {
    const foto = { type: "image/jpeg", size: 100 };
    expect(() => validarFotos(Array(5).fill(foto))).not.toThrow();
    expect(() => validarFotos(Array(6).fill(foto))).toThrow("5 imagens");
    expect(() => validarFotos([foto], 5)).toThrow("5 imagens");
  });
});