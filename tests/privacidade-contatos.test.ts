import { describe, expect, test } from "bun:test";
import { createClient } from "@supabase/supabase-js";
import { loadEnv } from "vite";

const env = loadEnv("development", process.cwd(), "");
const url = env["SUPABASE_URL"] ?? env["VITE_SUPABASE_URL"];
const key = env["SUPABASE_PUBLISHABLE_KEY"] ?? env["VITE_SUPABASE_PUBLISHABLE_KEY"];
const supabase = createClient(url!, key!, {
  auth: { persistSession: false, autoRefreshToken: false, storage: undefined },
});

describe("privacidade dos contatos para visitantes", () => {
  test("um visitante não pode consultar telefones diretamente no banco", async () => {
    const { data, error } = await supabase.from("profiles").select("telefone").limit(1);
    expect(data).toBeNull();
    expect(error).not.toBeNull();
  });

  test("um visitante não pode consultar os contatos dos anúncios", async () => {
    const { data, error } = await supabase
      .from("imoveis")
      .select("contato_whatsapp,whatsapp_grupo_url")
      .limit(1);
    expect(data).toBeNull();
    expect(error).not.toBeNull();
  });

  test("um visitante não pode consultar o endereço do documento do proprietário", async () => {
    const { data, error } = await supabase.from("profiles").select("documento_url").limit(1);
    expect(data).toBeNull();
    expect(error).not.toBeNull();
  });
});
