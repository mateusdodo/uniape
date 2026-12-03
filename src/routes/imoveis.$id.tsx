import { createFileRoute, Link, notFound, useRouter } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { FichaConvivenciaResumo } from "@/components/ficha-convivencia";
import { LocalizacaoMapa } from "@/components/localizacao-mapa";
import type { CoordenadaMapa } from "@/components/localizacao-mapa";
import { LocalizacaoStatus } from "@/components/localizacao-status";
import { z } from "zod";
import { toast } from "sonner";
import { atualizarEnderecoImovel, getImovel, createSolicitacao } from "@/lib/moradia.functions";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import {
  AvisoProprietarioNaoVerificado,
  SeloProprietario,
} from "@/components/verificacao-proprietario";
import { TIPO_LABELS, formatPreco } from "@/lib/imovel-format";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/imoveis/$id")({
  loader: async ({ params }) => {
    if (!z.string().uuid().safeParse(params.id).success) throw notFound();
    const imovel = await getImovel({ data: { id: params.id } });
    if (!imovel) throw notFound();
    return imovel;
  },
  head: ({ loaderData }) => {
    if (!loaderData) {
      return {
        meta: [{ title: "Imóvel não encontrado — UniApê" }, { name: "robots", content: "noindex" }],
      };
    }
    return {
      meta: [
        { title: `${loaderData.titulo} — UniApê` },
        {
          name: "description",
          content: `${loaderData.titulo} no bairro ${loaderData.bairro}, Quixadá. ${loaderData.quartos} quarto(s), combinável, a ${formatPreco(Number(loaderData.preco_mensal))}/mês.`,
        },
        { property: "og:title", content: `${loaderData.titulo} — UniApê` },
        {
          property: "og:description",
          content: `${loaderData.quartos} quarto(s) a ${formatPreco(Number(loaderData.preco_mensal))}/mês • ${loaderData.bairro}, Quixadá`,
        },
        { property: "og:type", content: "website" },
        { name: "twitter:card", content: "summary_large_image" },
        ...(loaderData.fotos[0]?.startsWith("https://")
          ? [
              { property: "og:image", content: loaderData.fotos[0] },
              { name: "twitter:image", content: loaderData.fotos[0] },
            ]
          : []),
      ],
    };
  },
  notFoundComponent: ImovelNaoEncontrado,
  errorComponent: ImovelErro,
  component: ImovelDetalhe,
});

function ImovelNaoEncontrado() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4 px-6 text-center">
      <h1 className="font-display text-4xl uppercase">Essa vaga saiu do mural</h1>
      <p className="text-sm text-muted-foreground">
        O imóvel pode ter sido alugado ou removido pelo proprietário.
      </p>
      <Link
        to="/"
        className="bg-primary px-6 py-3 font-bold uppercase tracking-widest text-primary-foreground hover:brightness-110"
      >
        Ver outras vagas
      </Link>
    </div>
  );
}

function ImovelErro() {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
        <h1 className="font-display text-4xl uppercase">Não carregou</h1>
        <p className="text-sm text-muted-foreground">Tente novamente em instantes.</p>
        <Link
          to="/"
          className="bg-primary px-6 py-3 font-bold uppercase tracking-widest text-primary-foreground hover:brightness-110"
        >
          Voltar ao mural
        </Link>
      </main>
      <SiteFooter />
    </div>
  );
}

function ImovelDetalhe() {
  const imovel = Route.useLoaderData();
  const router = useRouter();
  const enviarSolicitacao = useServerFn(createSolicitacao);
  const atualizarEndereco = useServerFn(atualizarEnderecoImovel);
  const [fotoAtiva, setFotoAtiva] = useState(0);
  const [souProprietario, setSouProprietario] = useState(false);
  const [session, setSession] = useState<{ userId: string } | null>(null);
  const [identidadeCarregada, setIdentidadeCarregada] = useState(false);
  const [erroIdentidade, setErroIdentidade] = useState(false);
  const [tipo, setTipo] = useState<"individual" | "grupo">("individual");
  const [grupoId, setGrupoId] = useState<string>("");
  const [meusGrupos, setMeusGrupos] = useState<{ id: string; nome_grupo: string }[]>([]);
  const [mensagem, setMensagem] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [enviado, setEnviado] = useState(false);
  const [enderecoNovo, setEnderecoNovo] = useState(imovel.endereco ?? "");
  const [atualizandoEndereco, setAtualizandoEndereco] = useState(false);
  const [mostrarSeletorMapa, setMostrarSeletorMapa] = useState(false);
  const [centroMapa, setCentroMapa] = useState<CoordenadaMapa | null>(null);
  const [localizacaoEscolhida, setLocalizacaoEscolhida] = useState<CoordenadaMapa | null>(null);

  useEffect(() => {
    let ativo = true;
    async function carregarIdentidade() {
      try {
        const { data } = await supabase.auth.getSession();
        const usuario = data.session?.user;
        if (!ativo) return;
        if (!usuario) {
          setSession(null);
          setIdentidadeCarregada(true);
          return;
        }

        setSession({ userId: usuario.id });
        if (usuario.id === imovel.proprietario?.id) {
          setSouProprietario(true);
          setIdentidadeCarregada(true);
        }

        const [{ data: perfil, error: erroPerfil }, { data: grupos, error: erroGrupos }] =
          await Promise.all([
            supabase.from("profiles").select("tipo_conta").eq("id", usuario.id).single(),
            supabase.from("grupos").select("id,nome_grupo"),
          ]);
        if (!ativo) return;
        if (erroPerfil) throw erroPerfil;
        if (erroGrupos) throw erroGrupos;
        setSouProprietario(
          usuario.id === imovel.proprietario?.id || perfil.tipo_conta === "proprietario",
        );
        setMeusGrupos(grupos ?? []);
      } catch (error) {
        console.error("Não foi possível verificar a conta para solicitar o imóvel.", error);
        if (ativo) setErroIdentidade(true);
      } finally {
        if (ativo) setIdentidadeCarregada(true);
      }
    }
    void carregarIdentidade();
    return () => {
      ativo = false;
    };
  }, [imovel.proprietario?.id]);

  async function solicitar() {
    if (!session) return;
    setEnviando(true);
    try {
      await enviarSolicitacao({
        data: {
          imovel_id: imovel.id,
          tipo_solicitante: tipo,
          mensagem,
          grupo_id: tipo === "grupo" && grupoId ? grupoId : null,
        },
      });
      toast.success("Solicitação enviada!", {
        description: "O proprietário vai responder em breve.",
      });
      setEnviado(true);
      setMensagem("");
    } catch (err) {
      console.error(err);
      const mensagemErro =
        err instanceof Error
          ? err.message
          : typeof err === "object" &&
              err !== null &&
              "message" in err &&
              typeof err.message === "string"
            ? err.message
            : "Tente novamente em alguns minutos.";
      toast.error("Não foi possível enviar a solicitação.", {
        description: mensagemErro,
      });
    } finally {
      setEnviando(false);
    }
  }

  async function salvarEndereco(e: React.FormEvent) {
    e.preventDefault();
    if (mostrarSeletorMapa && !localizacaoEscolhida) {
      toast.info("Clique no mapa para selecionar o ponto do imóvel.");
      return;
    }
    setAtualizandoEndereco(true);
    try {
      const resultado = await atualizarEndereco({
        data: {
          imovel_id: imovel.id,
          endereco: enderecoNovo,
          ...(localizacaoEscolhida ?? {}),
        },
      });
      if (resultado.needs_location_confirmation) {
        setCentroMapa(resultado.suggested_coordinates);
        setLocalizacaoEscolhida(null);
        setMostrarSeletorMapa(true);
        toast.info("Confirme o ponto do imóvel no mapa para calcular a caminhada.");
        return;
      }

      setMostrarSeletorMapa(false);
      setLocalizacaoEscolhida(null);
      if (resultado.ponto_confirmado_proprietario && resultado.rota_calculada) {
        toast.success("Localização confirmada e caminhada calculada.");
      } else if (resultado.ponto_confirmado_proprietario) {
        toast.warning("Localização confirmada, mas o roteador não encontrou uma rota pedestre.");
      } else if (resultado.rota_calculada) {
        toast.success("Endereço e rota atualizados.");
      } else {
        toast.warning("Endereço salvo, mas o roteador não confirmou uma rota até as paradas.");
      }
      await router.invalidate();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível calcular a rota.");
    } finally {
      setAtualizandoEndereco(false);
    }
  }

  const foto = imovel.fotos?.[fotoAtiva] ?? imovel.fotos?.[0];

  return (
    <div className="min-h-screen">
      <SiteHeader />

      <main className="mx-auto max-w-7xl px-6 py-10">
        <Link
          to="/"
          className="font-mono text-xs uppercase tracking-widest text-secondary/60 hover:text-primary"
        >
          ← Voltar ao mural
        </Link>

        <div className="mt-6 grid grid-cols-1 gap-12 lg:grid-cols-[1.6fr_1fr]">
          {/* Coluna principal */}
          <div className="animate-reveal">
            <div className="relative aspect-[4/3] overflow-hidden bg-muted">
              {foto ? (
                <img
                  src={foto}
                  alt={`Foto do imóvel ${imovel.titulo}`}
                  width={1024}
                  height={768}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="grid h-full place-items-center font-mono text-xs uppercase text-muted-foreground">
                  Sem foto
                </div>
              )}
              <div className="absolute left-3 top-3 bg-primary px-2 py-1 font-mono text-[10px] font-bold text-primary-foreground">
                {imovel.quartos} QUARTO(S) · SUGESTÃO {imovel.quartos} PESSOA(S), COMBINÁVEL
              </div>
              {imovel.ocupado && (
                <div className="absolute right-3 top-3 bg-accent px-2 py-1 font-mono text-[10px] font-bold text-accent-foreground">
                  OCUPADO
                </div>
              )}
            </div>

            {imovel.fotos.length > 1 && (
              <div className="mt-3 grid grid-cols-5 gap-2">
                {imovel.fotos.slice(0, 5).map((url, i) => (
                  <Button
                    key={url}
                    variant="outline"
                    aria-label={`Ver foto ${i + 1}`}
                    aria-pressed={i === fotoAtiva}
                    onClick={() => setFotoAtiva(i)}
                    className={`h-auto aspect-[4/3] overflow-hidden p-0 ${i === fotoAtiva ? "ring-2 ring-primary" : ""}`}
                  >
                    <img src={url} alt={`Foto ${i + 1}`} className="h-full w-full object-cover" />
                  </Button>
                ))}
              </div>
            )}
            <div className="mt-6 flex flex-wrap items-start justify-between gap-4">
              <div>
                <h1 className="font-display text-4xl uppercase leading-tight md:text-5xl">
                  {imovel.titulo}
                </h1>
                <p className="mt-2 font-mono text-sm text-secondary/60">
                  {imovel.bairro}
                  {imovel.proximidade ? ` • ${imovel.proximidade}` : ""} •{" "}
                  {TIPO_LABELS[imovel.tipo] ?? imovel.tipo}
                </p>
                {imovel.endereco && (
                  <p className="mt-2 break-words text-sm text-secondary/80">
                    {imovel.endereco} · {imovel.bairro}, Quixadá — CE
                  </p>
                )}
                {imovel.imovel_pai_id && (
                  <Link
                    to="/imoveis/$id"
                    params={{ id: imovel.imovel_pai_id }}
                    className="mt-2 inline-block text-sm text-primary underline-offset-4 hover:underline"
                  >
                    Ver o anúncio do imóvel original
                  </Link>
                )}
              </div>
              <div className="text-right">
                <p className="font-display text-3xl text-primary">
                  {formatPreco(Number(imovel.preco_mensal))}
                </p>
                <p className="text-[10px] font-bold uppercase text-secondary/40">por mês</p>
              </div>
            </div>

            <section className="mt-10 border-t border-border pt-8">
              <h2 className="font-display text-2xl uppercase">Sobre o lugar</h2>
              <p className="mt-4 max-w-[65ch] leading-relaxed text-secondary/80">
                {imovel.descricao || "Sem descrição fornecida pelo proprietário."}
              </p>
            </section>

            <section className="mt-10 border-t border-border pt-8">
              <h2 className="font-display text-2xl uppercase">Localização</h2>
              <p className="mt-4 break-words text-secondary/80">
                {imovel.endereco || "Endereço não informado"} · {imovel.bairro}, Quixadá — CE
              </p>
              <div className="mt-4 max-w-xl">
                <LocalizacaoStatus fonte={imovel.transporte_fonte} />
              </div>
              {session?.userId === imovel.proprietario?.id &&
                (!imovel.endereco ||
                  (imovel.parada_ida_minutos == null && imovel.parada_volta_minutos == null) ||
                  imovel.transporte_fonte === "osm_pedestre_aproximado") && (
                  <form
                    onSubmit={salvarEndereco}
                    className="mt-5 max-w-xl border border-border p-4"
                  >
                    <label
                      htmlFor="endereco-rota"
                      className="font-mono text-[10px] uppercase text-muted-foreground"
                    >
                      {mostrarSeletorMapa
                        ? "Confirme a localização do imóvel no mapa"
                        : imovel.endereco
                          ? "Confirme o endereço para calcular a caminhada"
                          : "Complete o endereço para calcular a caminhada"}
                    </label>
                    <input
                      id="endereco-rota"
                      value={enderecoNovo}
                      onChange={(event) => {
                        setEnderecoNovo(event.target.value);
                        setLocalizacaoEscolhida(null);
                        setMostrarSeletorMapa(false);
                      }}
                      placeholder="Rua José de Queiroz Pessoa, 2268"
                      required
                      className="mt-2 w-full border-b border-border bg-transparent py-2 focus:border-primary focus:outline-none"
                    />
                    {mostrarSeletorMapa && (
                      <div className="mt-4 space-y-3">
                        <p className="text-sm text-muted-foreground">
                          {centroMapa
                            ? "O mapa não confirmou o número da casa. O marcador indica um trecho próximo da rua; mova-o até o imóvel e clique para selecionar."
                            : "O mapa não encontrou uma posição para este endereço. Navegue até o imóvel em Quixadá e toque ou clique no mapa para selecionar o ponto."}{" "}
                          A coordenada só será salva após sua confirmação.
                        </p>
                        <LocalizacaoMapa
                          centroInicial={centroMapa}
                          onSelecionar={setLocalizacaoEscolhida}
                        />
                        {localizacaoEscolhida && (
                          <p className="font-mono text-xs text-muted-foreground">
                            Ponto selecionado: {localizacaoEscolhida.latitude.toFixed(5)},{" "}
                            {localizacaoEscolhida.longitude.toFixed(5)}
                          </p>
                        )}
                      </div>
                    )}
                    <Button
                      type="submit"
                      disabled={
                        atualizandoEndereco || (mostrarSeletorMapa && !localizacaoEscolhida)
                      }
                      className="mt-3"
                    >
                      {atualizandoEndereco
                        ? "Calculando..."
                        : mostrarSeletorMapa
                          ? "Confirmar localização e calcular rota"
                          : "Salvar endereço e calcular rota"}
                    </Button>
                  </form>
                )}
            </section>

            <section className="mt-10 border-t border-border pt-8">
              <h2 className="font-display text-2xl uppercase">
                Ônibus da UFC (exclusivo do Campus)
              </h2>
              <p className="mt-2 text-sm text-muted-foreground">
                Rota oficial · Rodoviária ↔ Campus UFC Quixadá
              </p>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                {imovel.parada_ida_minutos != null && (
                  <div className="border-l-4 border-primary bg-card p-5 shadow-sm">
                    <p className="font-mono text-[10px] uppercase text-secondary/50">
                      Para ir à UFC
                    </p>
                    <p className="mt-2 font-display text-3xl text-primary">
                      {imovel.parada_ida_minutos} min a pé
                    </p>
                    <p className="mt-1 text-sm text-secondary/70">até {imovel.parada_ida_nome}</p>
                  </div>
                )}
                {imovel.parada_volta_minutos != null && (
                  <div className="border-l-4 border-accent bg-card p-5 shadow-sm">
                    <p className="font-mono text-[10px] uppercase text-secondary/50">
                      Para voltar da UFC
                    </p>
                    <p className="mt-2 font-display text-3xl text-primary">
                      {imovel.parada_volta_minutos} min a pé
                    </p>
                    <p className="mt-1 text-sm text-secondary/70">
                      da parada {imovel.parada_volta_nome}
                    </p>
                  </div>
                )}
                {imovel.parada_ida_minutos == null && imovel.parada_volta_minutos == null && (
                  <p className="text-sm text-secondary/80 sm:col-span-2">
                    Tempo a pé indisponível: não foi possível confirmar uma rota pedestre confiável
                    para este endereço.
                  </p>
                )}
              </div>
              {(imovel.parada_ida_minutos != null || imovel.parada_volta_minutos != null) && (
                <p className="mt-3 font-mono text-[10px] uppercase text-secondary/40">
                  Caminhada pelas ruas · OpenStreetMap · ritmo médio de 80 m/min
                </p>
              )}
            </section>

            {imovel.comodidades?.length > 0 && (
              <section className="mt-10 border-t border-border pt-8">
                <h2 className="font-display text-2xl uppercase">O que tem de casa</h2>
                <ul className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-3">
                  {imovel.comodidades.map((c) => (
                    <li
                      key={c}
                      className="flex items-center gap-2 border border-border bg-card px-3 py-2 font-mono text-xs uppercase"
                    >
                      <span className="text-primary">+</span>
                      {c}
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {imovel.chamados.length > 0 && (
              <section className="mt-10 border-t border-border pt-8">
                <h2 className="font-display text-2xl uppercase">Moradores procuram</h2>
                <div className="mt-4 border-b border-border pb-4">
                  <Link
                    to="/imoveis/$id"
                    params={{ id: imovel.id }}
                    className="flex items-center gap-3"
                  >
                    {imovel.fotos[0] && (
                      <img
                        src={imovel.fotos[0]}
                        alt="Imóvel original"
                        className="aspect-square w-20 object-cover"
                      />
                    )}
                    <div>
                      <p className="font-bold">{imovel.titulo}</p>
                      <p className="text-sm text-muted-foreground">
                        {imovel.endereco || imovel.bairro} ·{" "}
                        {formatPreco(Number(imovel.preco_mensal))}/mês
                      </p>
                    </div>
                  </Link>
                </div>
                <h3 className="mb-3 mt-4 font-mono text-xs uppercase text-muted-foreground">
                  Convivência da casa · tendências coletivas
                </h3>
                <FichaConvivenciaResumo ficha={imovel.resumo_convivencia} coletivo />
                <ul className="mt-4 space-y-3">
                  {imovel.chamados.map((c) => (
                    <li
                      key={c.id}
                      className="border-l-4 border-accent bg-card p-4 text-sm shadow-sm"
                    >
                      “{c.mensagem}” — {c.autor?.nome ?? "morador"} ·{" "}
                      <span className="font-mono text-[10px] uppercase">
                        {c.vagas_procuradas} pessoa(s)
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <section className="mt-10 border-t border-border pt-8">
              <h2 className="font-display text-2xl uppercase">
                Avaliações ({imovel.avaliacoes.length})
              </h2>
              <div className="mt-6 space-y-6">
                {imovel.avaliacoes.length === 0 && (
                  <p className="text-sm text-muted-foreground">
                    Ainda sem avaliações para este imóvel.
                  </p>
                )}
                {imovel.avaliacoes.map((a) => (
                  <article key={a.id} className="border-t-4 border-accent bg-card p-6 shadow-sm">
                    <div className="flex items-center justify-between">
                      <span className="font-medium">{a.avaliador?.nome ?? "Morador"}</span>
                      <span className="font-mono text-sm">
                        <span className="text-primary">{"★".repeat(a.estrelas)}</span>
                        <span className="text-border">{"★".repeat(5 - a.estrelas)}</span>
                      </span>
                    </div>
                    <p className="mt-3 text-pretty text-sm text-secondary/80">{a.comentario}</p>
                  </article>
                ))}
              </div>
            </section>
          </div>

          {/* Sidebar — proprietário + solicitação */}
          <aside className="space-y-6">
            <div className="border-t-4 border-primary bg-card p-6 shadow-xl">
              <h3 className="font-display text-xl uppercase">Proprietário</h3>
              <div className="mt-4 flex items-center gap-4">
                <div className="grid size-12 place-items-center bg-primary/10 font-display text-xl text-primary">
                  {(imovel.proprietario?.nome ?? "?").charAt(0).toUpperCase()}
                </div>
                <div>
                  <p className="font-medium">{imovel.proprietario?.nome ?? "Anunciante"}</p>
                  <p className="font-mono text-xs text-secondary/50">
                    {imovel.media_estrelas.toFixed(1)} ★ média do imóvel
                  </p>
                </div>
              </div>
              <div className="mt-3">
                <SeloProprietario verificado={imovel.proprietario?.verificado ?? false} />
                <AvisoProprietarioNaoVerificado
                  verificado={imovel.proprietario?.verificado ?? false}
                  className="mt-3"
                />
              </div>
              <p className="mt-3 font-mono text-[10px] uppercase text-secondary/50">
                O contato do proprietário é liberado quando sua solicitação for aceita.
              </p>
            </div>

            <div className="border-t-4 border-accent bg-card p-6 shadow-xl">
              <h3 className="font-display text-xl uppercase">Solicitar moradia</h3>
              {!identidadeCarregada ? (
                <p className="mt-4 text-sm text-muted-foreground">Verificando sua conta...</p>
              ) : erroIdentidade ? (
                <p className="mt-4 text-sm text-destructive">
                  Não foi possível verificar sua conta. Atualize a página antes de solicitar.
                </p>
              ) : !session ? (
                <div className="mt-4">
                  <p className="text-sm text-secondary/70">
                    Entre na sua conta para enviar uma solicitação de moradia — individual ou em
                    grupo.
                  </p>
                  <Link
                    to="/auth"
                    search={{ redirect: `/imoveis/${imovel.id}` }}
                    className="mt-4 block bg-foreground py-3 text-center font-bold uppercase tracking-widest text-background transition-colors hover:bg-primary"
                  >
                    Entrar para solicitar
                  </Link>
                </div>
              ) : souProprietario ? (
                <p className="mt-4 text-sm text-muted-foreground">
                  Contas de proprietário não enviam solicitações de moradia.
                </p>
              ) : imovel.ocupado ? (
                <p className="mt-4 text-sm text-muted-foreground">
                  Este imóvel está ocupado e não recebe novas solicitações no momento.
                </p>
              ) : !imovel.aceita_solicitacoes ? (
                <p className="mt-4 text-sm text-muted-foreground">
                  Este anúncio não está recebendo solicitações.
                </p>
              ) : enviado ? (
                <div className="mt-4">
                  <p className="font-mono text-sm text-secondary/70">
                    ✔ Solicitação registrada. Seu contato será liberado somente após o aceite.
                  </p>
                  <Button
                    onClick={() => setEnviado(false)}
                    className="mt-4 w-full border border-foreground py-3 text-center font-bold uppercase tracking-widest transition-colors hover:bg-foreground hover:text-background"
                  >
                    Enviar outra
                  </Button>
                  <p className="mt-3 font-mono text-[10px] uppercase text-muted-foreground">
                    Limite: até 3 solicitações por anúncio a cada 7 dias.
                  </p>
                </div>
              ) : (
                <form
                  className="mt-4 space-y-4"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void solicitar();
                  }}
                >
                  <div>
                    <label
                      htmlFor="tipo-solicitante"
                      className="mb-1 block font-mono text-[10px] uppercase text-secondary/50"
                    >
                      Como você quer morar?
                    </label>
                    <select
                      id="tipo-solicitante"
                      value={tipo}
                      onChange={(e) => setTipo(e.target.value as "individual" | "grupo")}
                      className="w-full border-b border-border bg-transparent py-2 focus:border-primary focus:outline-none"
                    >
                      <option value="individual">Sozinho (individual)</option>
                      <option value="grupo">Com meu grupo de amigos</option>
                    </select>
                  </div>
                  {tipo === "grupo" && (
                    <div>
                      <label
                        htmlFor="grupo-solicitante"
                        className="mb-1 block font-mono text-[10px] uppercase text-secondary/50"
                      >
                        Qual grupo?
                      </label>
                      {meusGrupos.length === 0 ? (
                        <p className="text-sm text-secondary/70">
                          Você ainda não tem grupo.{" "}
                          <Link to="/grupos" className="underline">
                            Criar um grupo
                          </Link>
                        </p>
                      ) : (
                        <select
                          id="grupo-solicitante"
                          value={grupoId}
                          onChange={(e) => setGrupoId(e.target.value)}
                          className="w-full border-b border-border bg-transparent py-2 focus:border-primary focus:outline-none"
                        >
                          <option value="">Selecione o grupo</option>
                          {meusGrupos.map((g) => (
                            <option key={g.id} value={g.id}>
                              {g.nome_grupo}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                  )}
                  <div>
                    <label
                      htmlFor="mensagem-solicitacao"
                      className="mb-1 block font-mono text-[10px] uppercase text-secondary/50"
                    >
                      Mensagem (opcional)
                    </label>
                    <textarea
                      id="mensagem-solicitacao"
                      value={mensagem}
                      onChange={(e) => setMensagem(e.target.value)}
                      rows={3}
                      placeholder="Oi! Procuro uma vaga a partir do próximo mês..."
                      className="w-full border border-input bg-transparent p-3 text-sm focus:border-primary focus:outline-none"
                    />
                  </div>
                  <p className="font-mono text-[10px] uppercase text-muted-foreground">
                    Limite: até 3 solicitações por anúncio a cada 7 dias, incluindo pedidos
                    cancelados ou recusados.
                  </p>
                  <Button
                    type="submit"
                    disabled={enviando}
                    className="w-full bg-primary py-3 font-bold uppercase tracking-widest text-primary-foreground transition-all hover:brightness-110 disabled:opacity-50"
                  >
                    {enviando ? "Enviando..." : "Enviar solicitação"}
                  </Button>
                </form>
              )}
            </div>
          </aside>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
