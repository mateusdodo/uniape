import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { tipoImovel } from "./tipo-imovel";
import type { FichaConvivencia } from "./convivencia";
import { gerarTituloImovel } from "./imovel-format";
import { viaApi, LOCAL } from "./api-proxy";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/** Cliente publicável (leitura pública, sem sessão). RLS aplica-se como anon. */
function createPublicClient() {
  const SUPABASE_URL = process.env["SUPABASE_URL"];
  const SUPABASE_PUBLISHABLE_KEY = process.env["SUPABASE_PUBLISHABLE_KEY"];
  if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) {
    throw new Error("Missing Supabase server environment variables");
  }
  const key = SUPABASE_PUBLISHABLE_KEY;
  return createClient(SUPABASE_URL, key, {
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init) => {
        const h = new Headers(init?.headers);
        if (key.startsWith("sb_") && h.get("Authorization") === `Bearer ${key}`) {
          h.delete("Authorization");
        }
        h.set("apikey", key);
        return fetch(input, { ...init, headers: h });
      },
    },
  });
}

export type ImovelCard = {
  id: string;
  titulo: string;
  tipo: string;
  preco_mensal: number;
  quartos: number;
  aceita_solicitacoes: boolean;
  moradores_podem_recrutar: boolean;
  ocupado: boolean;
  bairro: string;
  imovel_pai_id: string | null;
  proximidade: string | null;
  endereco?: string | null;
  parada_ida_nome?: string | null;
  parada_ida_minutos?: number | null;
  parada_volta_nome?: string | null;
  parada_volta_minutos?: number | null;
  transporte_fonte?: string | null;
  comodidades: string[];
  fotos: string[];
  status: "disponivel" | "esgotado" | "inativo";
  media_estrelas: number;
};

export const listImoveis = createServerFn({ method: "GET" }).handler(async ({ data: __in }) => {
  {
    const r = await viaApi("listImoveis", __in);
    if (r !== LOCAL) return r as never;
  }
  const supabasePublic = createPublicClient();
  const { data, error } = await supabasePublic
    .from("imoveis")
    .select(
      "id,titulo,tipo,preco_mensal,quartos,aceita_solicitacoes,moradores_podem_recrutar,ocupado,bairro,imovel_pai_id,proximidade,comodidades,fotos,status,media_estrelas,parada_ida_nome,parada_ida_minutos,parada_volta_nome,parada_volta_minutos,transporte_fonte",
    )
    .neq("status", "inativo")
    .eq("ocupado", false)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data as ImovelCard[];
});

export type AvaliacaoDetalhe = {
  id: string;
  estrelas: number;
  comentario: string;
  created_at: string;
  avaliador: { nome: string } | null;
};

export type ImovelDetalhe = ImovelCard & {
  descricao: string;
  proprietario: {
    id: string;
    nome: string;
    verificado: boolean;
    media_estrelas: number;
    total_avaliacoes: number;
  } | null;
  avaliacoes: AvaliacaoDetalhe[];
  resumo_convivencia: FichaConvivencia;
  chamados: {
    id: string;
    mensagem: string;
    vagas_procuradas: number;
    created_at: string;
    autor: { nome: string } | null;
  }[];
};

export const getImovel = createServerFn({ method: "GET" })
  .inputValidator((data: { id: string }) => z.object({ id: z.string().uuid() }).parse(data))
  .handler(async ({ data }) => {
    {
      const r = await viaApi("getImovel", data);
      if (r !== LOCAL) return r as never;
    }
    const supabasePublic = createPublicClient();
    const { data: imovel, error } = await supabasePublic
      .from("imoveis")
      .select(
        "id,titulo,tipo,preco_mensal,quartos,aceita_solicitacoes,moradores_podem_recrutar,ocupado,bairro,imovel_pai_id,proximidade,comodidades,fotos,status,media_estrelas,descricao,endereco,parada_ida_nome,parada_ida_minutos,parada_volta_nome,parada_volta_minutos,transporte_fonte,proprietario:profiles!imoveis_proprietario_id_fkey(id,nome,verificado,media_estrelas,total_avaliacoes)",
      )
      .eq("id", data.id)
      .neq("status", "inativo")
      .maybeSingle();
    if (error) throw error;
    if (!imovel) return null;

    const { data: avaliacoes } = await supabasePublic
      .from("avaliacoes")
      .select(
        "id,estrelas,comentario,created_at,avaliador:profiles!avaliacoes_avaliador_id_fkey(nome)",
      )
      .eq("imovel_id", data.id)
      .eq("revelada", true)
      .order("created_at", { ascending: false });

    const { data: chamados } = await supabasePublic
      .from("chamados_moradores")
      .select(
        "id,mensagem,vagas_procuradas,created_at,autor:profiles!chamados_moradores_autor_id_fkey(nome)",
      )
      .eq("imovel_id", data.id)
      .eq("ativo", true)
      .order("created_at", { ascending: false });

    let resumo: FichaConvivencia | null = null;
    if (!process.env["SUPABASE_SERVICE_ROLE_KEY"]) {
      console.warn(
        "Resumo de convivência indisponível: SUPABASE_SERVICE_ROLE_KEY não está configurada.",
      );
    } else {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { data: resumoData, error: erroResumo } = await supabaseAdmin.rpc(
        "resumo_convivencia_imovel",
        {
          _imovel: data.id,
        },
      );
      if (erroResumo) {
        console.warn("Não foi possível carregar o resumo de convivência do imóvel.", erroResumo);
      } else {
        resumo = (resumoData ?? {}) as FichaConvivencia;
      }
    }
    return {
      resumo_convivencia: resumo ?? ({} as FichaConvivencia),
      ...(imovel as unknown as Omit<
        ImovelDetalhe,
        "avaliacoes" | "chamados" | "resumo_convivencia"
      >),
      chamados: (chamados ?? []) as any,
      avaliacoes: (avaliacoes ?? []) as unknown as AvaliacaoDetalhe[],
    } as ImovelDetalhe;
  });

export type Divulgacao = {
  id: string;
  imovel_id: string;
  mensagem: string;
  vagas_procuradas: number;
  imovel: { titulo: string; bairro: string; fotos: string[]; preco_mensal: number } | null;
};

export const listDivulgacoes = createServerFn({ method: "GET" }).handler(async ({ data }) => {
  {
    const r = await viaApi("listDivulgacoes", data);
    if (r !== LOCAL) return r as Divulgacao[];
  }
  const { data: rows, error } = await createPublicClient()
    .from("chamados_moradores")
    .select(
      "id,imovel_id,mensagem,vagas_procuradas,imovel:imoveis(titulo,bairro,fotos,preco_mensal)",
    )
    .eq("ativo", true)
    .eq("aprovado", true)
    .order("created_at", { ascending: false })
    .limit(60);
  if (error) throw error;
  return (rows ?? []) as unknown as Divulgacao[];
});

export const getDivulgacao = createServerFn({ method: "GET" })
  .inputValidator((data) => z.object({ id: z.string().uuid() }).parse(data))
  .handler(async ({ data }) => {
    {
      const r = await viaApi("getDivulgacao", data);
      if (r !== LOCAL) return r as Divulgacao | null;
    }
    const { data: row, error } = await createPublicClient()
      .from("chamados_moradores")
      .select(
        "id,imovel_id,mensagem,vagas_procuradas,imovel:imoveis(titulo,bairro,fotos,preco_mensal)",
      )
      .eq("id", data.id)
      .eq("ativo", true)
      .eq("aprovado", true)
      .maybeSingle();
    if (error) throw error;
    return row as unknown as Divulgacao | null;
  });

export const listarImoveisParaQuartoCompartilhado = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: vinculos, error: vinculosError } = await context.supabase
      .from("moradia_moradores")
      .select("moradia_id")
      .eq("morador_id", context.userId);
    if (vinculosError) throw vinculosError;
    const moradiaIds = (vinculos ?? []).map((v) => v.moradia_id);
    if (moradiaIds.length === 0) return [];

    const { data: moradias, error } = await context.supabase
      .from("moradias")
      .select(
        "id,imovel_id,imovel:imoveis!moradias_imovel_id_fkey(id,titulo,bairro,endereco,moradores_podem_recrutar)",
      )
      .in("id", moradiaIds)
      .neq("status", "encerrada");
    if (error) throw error;

    return (moradias ?? [])
      .map(
        (moradia) =>
          moradia.imovel as unknown as {
            id: string;
            titulo: string;
            bairro: string;
            endereco: string;
            moradores_podem_recrutar: boolean;
          } | null,
      )
      .filter((imovel): imovel is NonNullable<typeof imovel> =>
        Boolean(imovel?.moradores_podem_recrutar),
      )
      .map(({ id, titulo, bairro, endereco }) => ({ id, titulo, bairro, endereco }));
  });

export const createImovel = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) =>
    z
      .object({
        titulo: z.string().max(120).optional().default(""),
        complemento_titulo: z.string().max(100).default(""),
        descricao: z.string().max(2000).default(""),
        tipo: tipoImovel,
        preco_mensal: z.number().positive(),
        quartos: z.number().int().min(1).max(20),
        aceita_solicitacoes: z.boolean().default(true),
        moradores_podem_recrutar: z.boolean().default(false),
        whatsapp_grupo_url: z.string().url().max(300).nullable().default(null),
        contato_whatsapp: z.string().max(30).nullable().default(null),
        imovel_pai_id: z.string().uuid().nullable().default(null),
        bairro: z.string().trim().min(1).max(80),
        proximidade: z.string().max(120).default(""),
        comodidades: z.array(z.string()).default([]),
        fotos: z.array(z.string().url()).max(5).default([]),
        localizacao_modo: z.enum(["aproximada", "mapa"]).default("aproximada"),
        latitude: z.number().min(-5.1).max(-4.85).optional(),
        longitude: z.number().min(-39.15).max(-38.9).optional(),
        endereco: z
          .string()
          .trim()
          .min(5)
          .max(200)
          .refine((endereco) => /,\s*\d+\b/.test(endereco), {
            message: "Informe o nome da rua e o número predial, separados por vírgula.",
          }),
      })
      .refine(
        ({ latitude, longitude }) => (latitude === undefined) === (longitude === undefined),
        "Informe latitude e longitude juntas.",
      )
      .transform(({ complemento_titulo, ...data }) => ({
        ...data,
        complemento_titulo,
        titulo: gerarTituloImovel(data.tipo, data.bairro, complemento_titulo),
      }))
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    const { complemento_titulo, ...dadosImovel } = data;
    const { localizacao_modo, latitude, longitude, ...dadosPersistidos } = dadosImovel;
    const registroImovel = {
      ...dadosPersistidos,
      titulo: gerarTituloImovel(data.tipo, data.bairro, complemento_titulo),
    };
    {
      const r = await viaApi("createImovel", {
        ...registroImovel,
        complemento_titulo,
        localizacao_modo,
        latitude,
        longitude,
      });
      if (r !== LOCAL) return r as ResultadoCriacaoImovel;
    }
    const { data: perfil, error: perfilError } = await context.supabase
      .from("profiles")
      .select("tipo_conta")
      .eq("id", context.userId)
      .maybeSingle();
    if (perfilError) throw perfilError;

    if (data.tipo === "quarto_compartilhado") {
      if (perfil?.tipo_conta !== "comum") {
        throw new Error("Somente inquilinos podem anunciar quartos compartilhados.");
      }
      if (!data.imovel_pai_id) {
        throw new Error("Selecione o imóvel onde você mora.");
      }
      const { data: imovelPai, error: paiError } = await context.supabase
        .from("imoveis")
        .select("bairro")
        .eq("id", data.imovel_pai_id)
        .maybeSingle();
      if (paiError) throw paiError;
      if (!imovelPai) throw new Error("Imóvel de origem não encontrado.");

      const { data: id, error } = await context.supabase.rpc("criar_anuncio_quarto_compartilhado", {
        _imovel_pai: data.imovel_pai_id,
        _criado_por: context.userId,
        _titulo: gerarTituloImovel(data.tipo, imovelPai.bairro, complemento_titulo),
        _descricao: data.descricao,
        _preco_mensal: data.preco_mensal,
        _comodidades: data.comodidades,
      });
      if (error) throw new Error(error.message);
      if (!id) throw new Error("Não foi possível criar o anúncio compartilhado.");
      return { id, localizacao_precisao: null };
    }

    if (perfil?.tipo_conta !== "proprietario") {
      throw new Error(
        "Só contas de proprietário podem anunciar. Mude o tipo da conta no seu perfil.",
      );
    }
    let transporte: Record<string, unknown> = {};
    let localizacaoPrecisao:
      "osm_pedestre" | "osm_pedestre_aproximado" | "ponto_confirmado_proprietario" | null = null;
    if (data.endereco.length > 3) {
      const { geocodificar, calcularParadas } = await import("./transporte.server");
      const geocodificacao =
        latitude !== undefined && longitude !== undefined
          ? null
          : await geocodificar(data.endereco, data.bairro);
      if (localizacao_modo === "mapa" && latitude === undefined && longitude === undefined) {
        if (!geocodificacao || geocodificacao.aproximada) {
          return {
            needs_location_confirmation: true as const,
            suggested_coordinates: geocodificacao
              ? {
                  latitude: geocodificacao.coordenada.lat,
                  longitude: geocodificacao.coordenada.lon,
                }
              : null,
          };
        }
      }

      const coord =
        latitude !== undefined && longitude !== undefined
          ? { lat: latitude, lon: longitude }
          : geocodificacao?.coordenada;
      if (coord) {
        localizacaoPrecisao =
          latitude !== undefined
            ? "ponto_confirmado_proprietario"
            : geocodificacao?.aproximada
              ? "osm_pedestre_aproximado"
              : "osm_pedestre";
        const { data: paradas, error: erroParadas } = await context.supabase
          .from("paradas_onibus")
          .select("id,nome,endereco,sentido,latitude,longitude")
          .order("ordem")
          .limit(32);
        if (erroParadas) throw erroParadas;
        if (paradas && paradas.length > 0) {
          const calculo = await calcularParadas(
            coord,
            paradas as unknown as import("./transporte.server").Parada[],
          );
          transporte = {
            latitude: coord.lat,
            longitude: coord.lon,
            ...calculo,
            transporte_fonte: localizacaoPrecisao,
          };
        } else {
          transporte = {
            latitude: coord.lat,
            longitude: coord.lon,
            transporte_fonte: localizacaoPrecisao,
          };
        }
      }
    }

    const { data: imovel, error } = await context.supabase
      .from("imoveis")
      .insert({
        ...registroImovel,
        ...transporte,
        vagas_total: registroImovel.quartos,
        vagas_disponiveis: registroImovel.quartos,
        proprietario_id: context.userId,
        criado_por: context.userId,
        imovel_pai_id: null,
        status: "disponivel",
      })
      .select("id")
      .single();
    if (error) throw error;
    return {
      id: imovel.id,
      localizacao_precisao: localizacaoPrecisao,
    };
  });

type ResultadoCriacaoImovel =
  | {
      needs_location_confirmation: true;
      suggested_coordinates: { latitude: number; longitude: number } | null;
    }
  | {
      id: string;
      localizacao_precisao:
        "osm_pedestre" | "osm_pedestre_aproximado" | "ponto_confirmado_proprietario" | null;
    };

export const createSolicitacao = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) =>
    z
      .object({
        imovel_id: z.string().uuid(),
        tipo_solicitante: z.enum(["individual", "grupo"]),
        grupo_id: z.string().uuid().nullable().default(null),
        mensagem: z.string().max(1000).default(""),
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    {
      const r = await viaApi("createSolicitacao", data);
      if (r !== LOCAL) return r as never;
    }
    const { data: perfil } = await context.supabase
      .from("profiles")
      .select("tipo_conta")
      .eq("id", context.userId)
      .single();
    if (perfil?.tipo_conta === "proprietario")
      throw new Error("Proprietários não enviam solicitações de moradia.");
    const { data: imovel } = await context.supabase
      .from("imoveis")
      .select("aceita_solicitacoes,proprietario_id,ocupado")
      .eq("id", data.imovel_id)
      .maybeSingle();
    if (!imovel?.aceita_solicitacoes)
      throw new Error("Este anúncio não está recebendo solicitações agora.");
    if (imovel.proprietario_id === context.userId) throw new Error("Você é o dono deste imóvel.");
    if (imovel.ocupado) throw new Error("Este imóvel já está ocupado.");
    const { data: solicitacao, error } = await context.supabase
      .from("solicitacoes")
      .insert({ ...data, solicitante_id: context.userId, status: "pendente" })
      .select("id")
      .single();
    if (error) throw error;
    return solicitacao as { id: string };
  });

export const atualizarLocalizacao = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        id: z.string().uuid(),
        latitude: z.number().min(-5.1).max(-4.85),
        longitude: z.number().min(-39.15).max(-38.9),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    {
      const r = await viaApi("atualizarLocalizacao", data);
      if (r !== LOCAL) return r as { id: string };
    }
    const { data: imovel, error: leitura } = await context.supabase
      .from("imoveis")
      .select("id")
      .eq("id", data.id)
      .eq("proprietario_id", context.userId)
      .maybeSingle();
    if (leitura) throw leitura;
    if (!imovel) throw new Error("Somente o proprietário pode confirmar a localização.");
    const { data: paradas, error: paradasError } = await context.supabase
      .from("paradas_onibus")
      .select("id,nome,endereco,sentido,latitude,longitude")
      .order("ordem")
      .limit(32);
    if (paradasError) throw paradasError;
    const { calcularParadas } = await import("./transporte.server");
    const transporte = await calcularParadas(
      { lat: data.latitude, lon: data.longitude },
      paradas ?? [],
    );
    const { error } = await context.supabase
      .from("imoveis")
      .update({
        latitude: data.latitude,
        longitude: data.longitude,
        ...transporte,
      })
      .eq("id", data.id)
      .eq("proprietario_id", context.userId);
    if (error) throw error;
    return { id: data.id };
  });

export const atualizarEnderecoImovel = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) =>
    z
      .object({
        imovel_id: z.string().uuid(),
        endereco: z
          .string()
          .trim()
          .min(5)
          .max(200)
          .refine(
            (value) => /,\s*\d+\b/.test(value),
            "Informe rua e número, separados por vírgula.",
          ),
        latitude: z.number().min(-5.1).max(-4.85).optional(),
        longitude: z.number().min(-39.15).max(-38.9).optional(),
      })
      .refine(
        ({ latitude, longitude }) => (latitude === undefined) === (longitude === undefined),
        "Informe latitude e longitude juntas.",
      )
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    const r = await viaApi("atualizarEnderecoImovel", data);
    if (r !== LOCAL) return r as ResultadoAtualizacaoEndereco;

    const { data: imovel, error: erroImovel } = await context.supabase
      .from("imoveis")
      .select("id,bairro,proprietario_id")
      .eq("id", data.imovel_id)
      .maybeSingle();
    if (erroImovel) throw erroImovel;
    if (!imovel || imovel.proprietario_id !== context.userId) {
      throw new Error("Somente o proprietário pode atualizar o endereço deste anúncio.");
    }

    const { geocodificar, calcularParadas } = await import("./transporte.server");
    const geocodificacao = await geocodificar(data.endereco, imovel.bairro);
    if (data.latitude === undefined && (!geocodificacao || geocodificacao.aproximada)) {
      return {
        ok: true as const,
        needs_location_confirmation: true as const,
        suggested_coordinates: geocodificacao
          ? {
              latitude: geocodificacao.coordenada.lat,
              longitude: geocodificacao.coordenada.lon,
            }
          : null,
      };
    }
    const coord =
      data.latitude !== undefined && data.longitude !== undefined
        ? { lat: data.latitude, lon: data.longitude }
        : geocodificacao?.coordenada;
    if (!coord) throw new Error("Não foi possível confirmar a localização deste imóvel.");
    const { data: paradas, error: erroParadas } = await context.supabase
      .from("paradas_onibus")
      .select("id,nome,endereco,sentido,latitude,longitude")
      .order("ordem")
      .limit(32);
    if (erroParadas) throw erroParadas;
    if (!paradas?.length) throw new Error("As paradas do ônibus da UFC não estão configuradas.");

    const transporte = await calcularParadas(
      coord,
      paradas as unknown as import("./transporte.server").Parada[],
    );
    const fonteTransporte =
      data.latitude !== undefined
        ? "ponto_confirmado_proprietario"
        : geocodificacao?.aproximada
          ? "osm_pedestre_aproximado"
          : "osm_pedestre";
    const { error: erroAtualizacao } = await context.supabase
      .from("imoveis")
      .update({
        endereco: data.endereco,
        latitude: coord.lat,
        longitude: coord.lon,
        ...transporte,
        transporte_fonte: fonteTransporte,
      })
      .eq("id", data.imovel_id)
      .eq("proprietario_id", context.userId);
    if (erroAtualizacao) throw erroAtualizacao;
    return {
      ok: true as const,
      needs_location_confirmation: false as const,
      ponto_confirmado_proprietario: data.latitude !== undefined,
      rota_calculada:
        transporte.parada_ida_minutos !== null || transporte.parada_volta_minutos !== null,
    };
  });

type ResultadoAtualizacaoEndereco =
  | {
      ok: true;
      needs_location_confirmation: true;
      suggested_coordinates: { latitude: number; longitude: number } | null;
    }
  | {
      ok: true;
      needs_location_confirmation: false;
      ponto_confirmado_proprietario: boolean;
      rota_calculada: boolean;
    };

export type MeuPerfil = {
  id: string;
  nome: string;
  telefone: string | null;
  tipo: "estudante" | "trabalhador" | "proprietario";
  tipo_conta: "comum" | "proprietario";
  verificado: boolean;
  documento_url: string | null;
  avatar_url: string | null;
  status_moradia: string | null;
  ficha_convivencia: FichaConvivencia;
};

export const getMeuPerfil = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ data: __in, context }) => {
    {
      const r = await viaApi("getMeuPerfil", __in);
      if (r !== LOCAL) return r as never;
    }
    const { data, error } = await context.supabase.rpc("meu_perfil");
    if (error) throw error;
    return (data ?? null) as MeuPerfil | null;
  });
