import { beforeAll, afterAll, describe, test, expect } from "bun:test";
import { createClient } from "@supabase/supabase-js";
import { loadEnv } from "vite";

const env = loadEnv("development", process.cwd(), "");
const url = process.env["SUPABASE_URL"] ?? env["SUPABASE_URL"] ?? env["VITE_SUPABASE_URL"];
const key = process.env["SUPABASE_PUBLISHABLE_KEY"] ?? env["SUPABASE_PUBLISHABLE_KEY"] ?? env["VITE_SUPABASE_PUBLISHABLE_KEY"];
const secret = process.env["SUPABASE_SERVICE_ROLE_KEY"] ?? env["SUPABASE_SERVICE_ROLE_KEY"];
if (!url || !key || !secret) throw new Error("Configure as credenciais de teste no ambiente do servidor.");
const auth = { persistSession: false, autoRefreshToken: false };
const admin = createClient(url, secret, { auth });
const sb = createClient(url, key, { auth });
let dono = "";
let morador = "";
let imovel = "";
const moradias: string[] = [];
async function exigir<T>(result: { data: T; error: { message: string } | null }): Promise<T> {
  if (result.error) throw new Error(result.error.message);
  return result.data;
}
async function novaMoradia(inicio?: string) {
  const m = await exigir(await admin.from("moradias").insert({ imovel_id: imovel, proprietario_id: dono, responsavel_id: morador, ...(inicio ? { inicio } : {}) }).select("id").single());
  moradias.push(m.id);
  await exigir(await admin.from("moradia_moradores").insert({ moradia_id: m.id, morador_id: morador }));
  return m.id as string;
}
beforeAll(async () => {
  const password = crypto.randomUUID();
  const d = await exigir(await admin.auth.admin.createUser({ email: `teste-dono-${crypto.randomUUID()}@example.com`, password, email_confirm: true, user_metadata: { nome: "Teste técnico proprietário", tipo_conta: "proprietario" } }));
  dono = d.user.id;
  const a = await exigir(await admin.auth.admin.createUser({ email: `teste-morador-${crypto.randomUUID()}@example.com`, password, email_confirm: true, user_metadata: { nome: "Teste técnico morador", tipo_conta: "comum" } }));
  morador = a.user.id;
  if (!a.user.email) throw new Error("Conta de teste sem email.");
  await exigir(await sb.auth.signInWithPassword({ email: a.user.email, password }));
  const i = await exigir(await admin.from("imoveis").insert({ proprietario_id: dono, titulo: "Imóvel temporário de testes", bairro: "Centro", preco_mensal: 500 }).select("id").single());
  imovel = i.id;
}, 30000);
afterAll(async () => {
  if (imovel) await admin.from("imoveis").delete().eq("id", imovel);
  if (dono) await admin.auth.admin.deleteUser(dono);
  if (morador) await admin.auth.admin.deleteUser(morador);
}, 30000);

describe("regras de moradia no banco real", () => {
  test("aviso prévio dura exatamente 15 dias", async () => {
    const id = await novaMoradia();
    await exigir(await admin.rpc("encerrar_moradia", { _id: id, _acao: "pedir", _usuario: dono }));
    const m = await exigir(await admin.from("moradias").select("status,encerramento_pedido_em,encerramento_previsto_em").eq("id", id).single());
    expect(m.status).toBe("encerramento_solicitado");
    expect(new Date(m.encerramento_previsto_em).getTime() - new Date(m.encerramento_pedido_em).getTime()).toBe(15 * 86400000);
  });
  test("autor não pode confirmar o próprio pedido", async () => {
    const id = await novaMoradia();
    await exigir(await admin.rpc("encerrar_moradia", { _id: id, _acao: "pedir", _usuario: dono }));
    const { error } = await admin.rpc("encerrar_moradia", { _id: id, _acao: "acordo", _usuario: dono });
    expect(error).not.toBeNull();
    await exigir(await admin.rpc("encerrar_moradia", { _id: id, _acao: "acordo", _usuario: morador }));
    const m = await exigir(await admin.from("moradias").select("status,encerramento_modalidade").eq("id", id).single());
    expect(m.status).toBe("encerrada");
    expect(m.encerramento_modalidade).toBe("acordo_mutuo");
  });
  test("primeira avaliação só abre após três meses", async () => {
    const id = await novaMoradia();
    const { data } = await sb.rpc("janela_avaliacao", { _id: id });
    expect(data).toBeNull();
    const start = new Date(); start.setUTCMonth(start.getUTCMonth() - 3);
    await exigir(await admin.from("moradias").update({ inicio: start.toISOString().slice(0, 10) }).eq("id", id));
    const { data: aberta, error } = await sb.rpc("janela_avaliacao", { _id: id });
    expect(error).toBeNull();
    expect(aberta.ciclo).toBe(1);
    expect(aberta.peso).toBe(1);
  });
  test("avaliação final vale peso 2, é cega e revela após reciprocidade", async () => {
    const id = await novaMoradia();
    await exigir(await admin.rpc("encerrar_moradia", { _id: id, _acao: "pedir", _usuario: dono }));
    await exigir(await admin.rpc("encerrar_moradia", { _id: id, _acao: "acordo", _usuario: morador }));
    const base = { imovel_id: imovel, moradia_id: id, ciclo: 0, estrelas: 5 };
    await exigir(await admin.from("avaliacoes").insert({ ...base, avaliador_id: morador, avaliado_id: dono, peso: 99, revelada: true }));
    await exigir(await admin.rpc("revelar_avaliacoes", { _moradia_id: id }));
    const antes = await exigir(await admin.from("avaliacoes").select("peso,revelada,janela_fim,created_at").eq("moradia_id", id).single());
    expect(antes.peso).toBe(2);
    expect(antes.revelada).toBe(false);
    const janela = await exigir(await sb.rpc("janela_avaliacao", { _id: id }));
    const m = await exigir(await admin.from("moradias").select("avaliacao_janela_fim").eq("id", id).single());
    expect(janela.fim).toBe(m.avaliacao_janela_fim);
    expect(new Date(janela.fim).getTime() - new Date(janela.abertura).getTime()).toBe(14 * 86400000);
    await exigir(await admin.from("avaliacoes").insert({ ...base, avaliador_id: dono, avaliado_id: morador, estrelas: 4 }));
    await exigir(await admin.rpc("revelar_avaliacoes", { _moradia_id: id }));
    const notas = await exigir(await admin.from("avaliacoes").select("revelada").eq("moradia_id", id));
    expect(notas.map((n) => n.revelada)).toEqual([true, true]);
  });
  test("proprietário não envia solicitações mesmo pela API direta", async () => {
    const { error } = await admin.from("solicitacoes").insert({ imovel_id: imovel, solicitante_id: dono });
    expect(error?.message).toContain("Proprietários não enviam");
  });
  test("saída unilateral registra motivo e iniciativa sem aprovação falsa", async () => {
    const id = await novaMoradia();
    await exigir(await admin.rpc("encerrar_moradia", { _id: id, _acao: "pedir", _usuario: dono }));
    await exigir(await admin.rpc("encerrar_moradia", { _id: id, _acao: "forcar", _usuario: dono, _motivo: "Saída antecipada informada para teste" }));
    const m = await exigir(await admin.from("moradias").select("encerramento_modalidade,encerramento_motivo,encerramento_pedido_por").eq("id", id).single());
    expect(m.encerramento_modalidade).toBe("unilateral");
    expect(m.encerramento_pedido_por).toBe(dono);
    expect(m.encerramento_motivo).toBe("Saída antecipada informada para teste");
    const janela = await exigir(await sb.rpc("janela_avaliacao", { _id: id }));
    expect(janela.ciclo).toBe(0);
  });
  test("aviso vence depois de 15 dias e não encerra antes disso", async () => {
    const id = await novaMoradia();
    await exigir(await admin.rpc("encerrar_moradia", { _id: id, _acao: "pedir", _usuario: dono }));
    await exigir(await admin.rpc("processar_moradias"));
    const antes = await exigir(await admin.from("moradias").select("status").eq("id", id).single());
    expect(antes.status).toBe("encerramento_solicitado");
    await exigir(await admin.from("moradias").update({ encerramento_previsto_em: new Date(Date.now() - 1000).toISOString() }).eq("id", id));
    await exigir(await admin.rpc("processar_moradias"));
    const depois = await exigir(await admin.from("moradias").select("status").eq("id", id).single());
    expect(depois.status).toBe("encerrada");
  });
  test("o banco rejeita seis fotos", async () => {
    const { error } = await admin.from("imoveis").update({ fotos: Array(6).fill("https://example.com/foto.jpg") }).eq("id", imovel);
    expect(error?.message).toContain("5 fotos");
  });
  test("usuários autenticados não podem fingir ser outra pessoa no encerramento", async () => {
    const id = await novaMoradia();
    const { error } = await sb.rpc("encerrar_moradia", { _id: id, _acao: "pedir", _usuario: dono });
    expect(error).not.toBeNull();
  });
});