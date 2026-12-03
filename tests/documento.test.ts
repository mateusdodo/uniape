import { describe, expect, test } from "bun:test";
import { validarDocumento } from "../src/lib/documento";

describe("validação básica de documentos", () => {
  test("rejeita um arquivo de zero bytes", async () => {
    expect(validarDocumento(new File([], "vazio.pdf", { type: "application/pdf" }))).rejects.toThrow(
      "documento está vazio",
    );
  });

  test("rejeita conteúdo que apenas finge ser PDF", async () => {
    const arquivo = new File(["isto não é um pdf"], "falso.pdf", { type: "application/pdf" });
    expect(validarDocumento(arquivo, arquivo.name)).rejects.toThrow("não corresponde");
  });

  test("aceita um PDF com assinatura válida", async () => {
    const arquivo = new File(["%PDF-1.4\nconteúdo\n%%EOF"], "comprovante.pdf", {
      type: "application/pdf",
    });
    expect(validarDocumento(arquivo, arquivo.name)).resolves.toBeUndefined();
  });

  test("aceita uma imagem PNG com assinatura válida", async () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
    const arquivo = new File([png], "comprovante.png", { type: "image/png" });
    expect(validarDocumento(arquivo, arquivo.name)).resolves.toBeUndefined();
  });
});
