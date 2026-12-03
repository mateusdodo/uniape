import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import {
  AvisoProprietarioNaoVerificado,
  SeloProprietario,
} from "@/components/verificacao-proprietario";
import { Button } from "@/components/ui/button";
import { AVISO_DIAS } from "@/lib/convivencia";
import { whatsappLink } from "@/lib/imovel-format";
import { getPerfilPublico } from "@/lib/usuarios.functions";
import {
  avaliarMoradia,
  cancelarAcordoInicial,
  confirmarEncerramento,
  contestarEncerramento,
  criarChamado,
  listMinhasMoradias,
  pedirEncerramento,
  forcarEncerramento,
  type MoradiaItem,
} from "@/lib/painel.functions";

export const Route = createFileRoute("/_authenticated/moradia")({
  head: () => ({
    meta: [
      { title: "Minha moradia — UniApê" },
      {
        name: "description",
        content:
          "Veja onde você mora, quem mora nos seus imóveis, encerre moradias e avalie o outro lado.",
      },
      { property: "og:title", content: "Minha moradia — UniApê" },
      {
        property: "og:description",
        content: "Moradias ativas, saídas confirmadas e avaliações justas.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: MoradiaPage,
});

const STATUS: Record<MoradiaItem["status"], string> = {
  ativa: "Morando",
  encerramento_solicitado: "Em aviso prévio",
  encerrada: "Encerrada",
};

function dias(iso: string | null, soma: number) {
  if (!iso) return 0;
  const alvo = new Date(iso).getTime() + soma * 86400000;
  return Math.max(0, Math.ceil((alvo - Date.now()) / 86400000));
}

function MoradiaCard({
  m,
  meuId,
  onChange,
}: {
  m: MoradiaItem;
  meuId: string | null;
  onChange: () => void;
}) {
  const forcar = useServerFn(forcarEncerramento);
  const [motivo, setMotivo] = useState("");
  const [registrandoUnilateral, setRegistrandoUnilateral] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const pedir = useServerFn(pedirEncerramento);
  const confirmar = useServerFn(confirmarEncerramento);
  const contestar = useServerFn(contestarEncerramento);
  const avaliar = useServerFn(avaliarMoradia);
  const cancelarAcordo = useServerFn(cancelarAcordoInicial);
  const chamar = useServerFn(criarChamado);

  const [estrelas, setEstrelas] = useState(5);
  const [comentario, setComentario] = useState("");
  const [selecionados, setSelecionados] = useState<string[]>([]);
  const [chamadoTxt, setChamadoTxt] = useState("");
  const [chamadoVagas, setChamadoVagas] = useState("1");

  const acao = async (fn: () => Promise<unknown>, ok: string) => {
    if (ocupado) return;
    setOcupado(true);
    try {
      await fn();
      toast.success(ok);
      onChange();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível agora.");
    } finally {
      setOcupado(false);
    }
  };

  const pediuEu = m.encerramento_pedido_por === meuId;
  const outroLado = m.sou_proprietario ? m.moradores : m.proprietario ? [m.proprietario] : [];
  const faltaAvaliar = outroLado.filter((p) => !m.ja_avaliei.includes(p.id));
  const janela = m.janela ?? null;
  const janelaAberta = Boolean(janela && dias(janela.fim, 0) > 0);
  const podeEncerrar = m.sou_proprietario || m.sou_responsavel;
  const diasAcordoInicial = dias(m.criado_em, 5);
  const contatos = outroLado.filter((p) => p.telefone);
  const perfilDono = useQuery({
    queryKey: ["perfil-publico", m.proprietario?.id],
    queryFn: () => (m.proprietario ? getPerfilPublico({ data: { id: m.proprietario.id } }) : null),
    enabled:
      !m.sou_proprietario &&
      m.status !== "encerrada" &&
      Boolean(m.proprietario?.id) &&
      m.proprietario?.verificado == null,
  });
  const proprietarioVerificado =
    m.proprietario?.verificado ?? perfilDono.data?.usuario.verificado ?? false;

  return (
    <article className="border border-border p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl uppercase">{m.imovel?.titulo ?? "Imóvel"}</h2>
          <p className="font-mono text-xs uppercase text-muted-foreground">
            {m.imovel?.bairro} · desde {new Date(m.inicio).toLocaleDateString("pt-BR")}
            {m.fim ? ` até ${new Date(m.fim).toLocaleDateString("pt-BR")}` : ""} ·{" "}
            {m.sou_proprietario ? "você é o dono" : "você mora aqui"}
          </p>
        </div>
        <span className="bg-muted px-2 py-1 font-mono text-[10px] uppercase">
          {STATUS[m.status]}
        </span>
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <div>
          <p className="font-mono text-[10px] uppercase text-muted-foreground">Proprietário</p>
          <p className="text-sm">{m.proprietario?.nome}</p>
          <div className="mt-2">
            <SeloProprietario verificado={proprietarioVerificado} />
          </div>
        </div>
        <div>
          <p className="font-mono text-[10px] uppercase text-muted-foreground">Moradores</p>
          <p className="text-sm">{m.moradores.map((p) => p.nome).join(", ") || "—"}</p>
        </div>
      </div>

      {!m.sou_proprietario &&
        m.status !== "encerrada" &&
        (m.whatsapp_url || contatos.length > 0) && (
          <AvisoProprietarioNaoVerificado verificado={proprietarioVerificado} className="mt-5" />
        )}

      {m.status !== "encerrada" && (
        <div className="mt-5 flex flex-wrap gap-3">
          {m.whatsapp_url && (
            <a
              href={m.whatsapp_url}
              target="_blank"
              rel="noreferrer"
              className="bg-whatsapp px-5 py-2 text-xs font-bold uppercase text-primary-foreground"
            >
              Grupo da casa no WhatsApp
            </a>
          )}
          {contatos.slice(0, 1).map((p) => (
            <a
              key={p.id}
              href={whatsappLink(p.telefone, m.imovel?.titulo ?? "moradia") ?? "#"}
              target="_blank"
              rel="noreferrer"
              className="border border-foreground px-5 py-2 text-xs font-bold uppercase"
            >
              Entrar em contato
            </a>
          ))}
        </div>
      )}

      {m.status !== "encerrada" && diasAcordoInicial > 0 && (
        <div className="mt-5 border-l-4 border-primary bg-muted/40 p-4">
          <p className="text-sm">
            <strong>Período de ajuste inicial — restam {diasAcordoInicial} dia(s).</strong> Após
            esse prazo, para sair será necessário iniciar o aviso prévio de 15 dias.
          </p>
          {(m.sou_proprietario || m.sou_morador) && (
            <Button
              variant="outline"
              disabled={ocupado}
              className="mt-3 border-destructive text-destructive"
              onClick={() => {
                if (
                  window.confirm(
                    "Cancelar o acordo inicial? A moradia será encerrada sem avaliação final e o imóvel ficará livre.",
                  )
                ) {
                  void acao(
                    () => cancelarAcordo({ data: { moradia_id: m.id } }),
                    "Acordo inicial cancelado. O imóvel está livre novamente.",
                  );
                }
              }}
            >
              Cancelar acordo inicial
            </Button>
          )}
        </div>
      )}

      <div className="mt-6 border-t border-border pt-4">
        {m.status === "ativa" && podeEncerrar && (
          <Button
            variant="outline"
            disabled={ocupado}
            onClick={() => {
              if (
                window.confirm(
                  `Iniciar aviso prévio de ${AVISO_DIAS} dias? O outro lado verá o pedido no painel.`,
                )
              )
                void acao(
                  () => pedir({ data: { moradia_id: m.id } }),
                  "Aviso prévio de 15 dias iniciado.",
                );
            }}
          >
            Solicitar encerramento
          </Button>
        )}
        {m.status === "encerramento_solicitado" && (
          <div className="space-y-3">
            <p className="text-sm">
              <strong>Em aviso prévio · {dias(m.encerramento_previsto_em, 0)} dia(s)</strong>
            </p>
            <p className="text-sm text-muted-foreground">
              {pediuEu ? "Você iniciou o aviso." : "O outro lado iniciou o aviso."} Saída prevista:{" "}
              {m.encerramento_previsto_em
                ? new Date(m.encerramento_previsto_em).toLocaleDateString("pt-BR")
                : "—"}
              . O prazo de 15 dias permanece até acordo entre as partes.
            </p>
            {m.contestacao && <p className="text-sm text-destructive">{m.contestacao}</p>}
            {podeEncerrar && !pediuEu && (
              <div className="flex flex-wrap gap-3">
                <Button
                  disabled={ocupado}
                  onClick={() => {
                    if (
                      window.confirm(
                        "Concorda com o encerramento imediato? Isso abrirá as avaliações finais.",
                      )
                    )
                      void acao(
                        () => confirmar({ data: { moradia_id: m.id } }),
                        "Encerrada por acordo mútuo. Avaliações liberadas.",
                      );
                  }}
                >
                  Concordar com saída imediata
                </Button>
                <Button
                  variant="outline"
                  disabled={ocupado}
                  onClick={() =>
                    acao(
                      () => contestar({ data: { moradia_id: m.id } }),
                      "Discordância registrada; aviso prévio mantido.",
                    )
                  }
                >
                  Não concordo com saída imediata
                </Button>
              </div>
            )}
            {podeEncerrar && pediuEu && (
              <>
                <Button
                  variant="link"
                  disabled={ocupado}
                  onClick={() => setRegistrandoUnilateral((v) => !v)}
                >
                  Registrar saída unilateral antes do prazo
                </Button>
                {registrandoUnilateral && (
                  <div className="space-y-3 border-l-4 border-destructive pl-4">
                    <p className="text-sm text-destructive">
                      Este registro não autoriza despejo nem altera direitos legais. A iniciativa e
                      o motivo ficam no histórico, e o outro lado poderá avaliar.
                    </p>
                    <textarea
                      aria-label="Motivo da saída unilateral"
                      maxLength={600}
                      value={motivo}
                      onChange={(e) => setMotivo(e.target.value)}
                      className="w-full border border-input bg-transparent p-3 text-sm"
                      placeholder="Descreva o motivo da saída"
                    />
                    <Button
                      variant="destructive"
                      disabled={ocupado || motivo.trim().length < 5}
                      onClick={() => {
                        if (
                          window.confirm(
                            "Registrar encerramento unilateral? O outro lado verá a iniciativa e poderá avaliar.",
                          )
                        )
                          void acao(
                            () => forcar({ data: { moradia_id: m.id, motivo: motivo.trim() } }),
                            "Saída unilateral registrada no histórico.",
                          );
                      }}
                    >
                      Confirmar registro unilateral
                    </Button>
                  </div>
                )}
              </>
            )}
          </div>
        )}
        {m.status === "encerrada" && (
          <div className="space-y-1 text-sm text-muted-foreground">
            <p>
              {m.encerramento_modalidade === "unilateral"
                ? "Encerramento unilateral"
                : m.encerramento_modalidade === "acordo_mutuo"
                  ? "Contrato concluído por acordo mútuo"
                  : m.encerramento_modalidade === "cancelamento_inicial"
                    ? "Acordo inicial cancelado"
                    : "Contrato concluído após aviso prévio"}
            </p>
            {m.encerramento_modalidade === "unilateral" && (
              <p>
                Iniciativa:{" "}
                {m.encerramento_pedido_por === m.proprietario?.id
                  ? "proprietário"
                  : "morador principal"}
                .
              </p>
            )}
            {m.encerramento_motivo && (
              <p className="break-words">Motivo: {m.encerramento_motivo}</p>
            )}
          </div>
        )}
      </div>

      {/* Chamado por novos moradores */}
      {m.sou_responsavel && m.status === "ativa" && m.imovel?.moradores_podem_recrutar && (
        <div className="mt-6 border-t border-border pt-4">
          <p className="font-mono text-[10px] uppercase text-muted-foreground">
            Divulgação · só o morador principal publica · defina o limite de vagas (aprovação do
            proprietário)
          </p>
          <div className="mt-2 flex flex-col gap-2 sm:flex-row">
            <input
              value={chamadoTxt}
              onChange={(e) => setChamadoTxt(e.target.value)}
              placeholder="Ex.: procuramos uma pessoa tranquila"
              className="flex-1 border border-input bg-transparent px-3 py-2 text-sm"
            />
            <input
              value={chamadoVagas}
              onChange={(e) => setChamadoVagas(e.target.value)}
              inputMode="numeric"
              aria-label="Limite máximo de vagas"
              title="Limite máximo de vagas"
              className="w-20 border border-input bg-transparent px-3 py-2 text-sm"
            />
            <Button
              onClick={() =>
                acao(
                  () =>
                    chamar({
                      data: {
                        moradia_id: m.id,
                        mensagem: chamadoTxt,
                        vagas_procuradas: Number(chamadoVagas) || 1,
                      },
                    }).then(() => setChamadoTxt("")),
                  "Enviado! Aparece no anúncio quando o proprietário aprovar.",
                )
              }
              className="bg-foreground px-5 py-2 text-xs font-bold uppercase text-background"
            >
              Publicar
            </Button>
          </div>
        </div>
      )}

      {/* Avaliação às cegas */}
      {(janelaAberta || m.status === "encerrada" || m.recebidas.length > 0) && (
        <div className="mt-6 border-t border-border pt-4">
          {janelaAberta && faltaAvaliar.length > 0 ? (
            <div className="space-y-3">
              <p className="text-sm">
                {janela?.ciclo === 0
                  ? "Avaliação final (peso 2). "
                  : `Avaliação trimestral · ciclo ${janela?.ciclo}. `}
                Avalie {m.sou_proprietario ? "os moradores" : "o proprietário"} — faltam{" "}
                {dias(janela?.fim ?? null, 0)} dia(s). A nota fica oculta até a avaliação recíproca
                deste ciclo ou por 14 dias.
              </p>
              {m.sou_proprietario && (
                <div className="flex flex-wrap gap-2">
                  {faltaAvaliar.map((p) => (
                    <label
                      key={p.id}
                      className="flex items-center gap-2 border border-border px-3 py-1 text-sm"
                    >
                      <input
                        type="checkbox"
                        checked={selecionados.includes(p.id)}
                        onChange={(e) =>
                          setSelecionados((s) =>
                            e.target.checked ? [...s, p.id] : s.filter((x) => x !== p.id),
                          )
                        }
                      />
                      {p.nome}
                    </label>
                  ))}
                  <Button
                    onClick={() => setSelecionados(faltaAvaliar.map((p) => p.id))}
                    className="font-mono text-[10px] uppercase text-primary"
                  >
                    todos (mesma nota)
                  </Button>
                </div>
              )}
              <div className="flex gap-1 text-2xl" role="radiogroup" aria-label="Estrelas">
                {[1, 2, 3, 4, 5].map((n) => (
                  <Button
                    key={n}
                    type="button"
                    aria-label={`${n} estrelas`}
                    onClick={() => setEstrelas(n)}
                    className={n <= estrelas ? "text-primary" : "text-border"}
                  >
                    ★
                  </Button>
                ))}
              </div>
              <textarea
                value={comentario}
                onChange={(e) => setComentario(e.target.value)}
                rows={2}
                placeholder="Como foi a convivência?"
                className="w-full border border-input bg-transparent p-3 text-sm"
              />
              <Button
                onClick={() =>
                  acao(
                    () =>
                      avaliar({
                        data: {
                          moradia_id: m.id,
                          avaliados: m.sou_proprietario
                            ? selecionados
                            : faltaAvaliar.map((p) => p.id),
                          estrelas,
                          ciclo: janela?.ciclo ?? 0,
                          comentario,
                        },
                      }).then(() => {
                        setSelecionados([]);
                        setComentario("");
                      }),
                    "Avaliação enviada!",
                  )
                }
                className="bg-primary px-5 py-2 text-xs font-bold uppercase text-primary-foreground"
              >
                Enviar avaliação
              </Button>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              {faltaAvaliar.length === 0 ? "Você já avaliou." : "O prazo para avaliar terminou."}
            </p>
          )}

          <div className="mt-4">
            <p className="font-mono text-[10px] uppercase text-muted-foreground">
              Avaliações que você recebeu
            </p>
            {m.recebidas.map((a, i) => (
              <p key={i} className="mt-1 text-sm">
                <span className="text-primary">{"★".repeat(a.estrelas)}</span> {a.avaliador_nome}
                {a.comentario ? ` — “${a.comentario}”` : ""}
              </p>
            ))}
            {m.recebidas_ocultas > 0 && (
              <p className="mt-1 text-sm text-muted-foreground">
                {m.recebidas_ocultas} avaliação(ões) oculta(s) — avalie para ver, ou aguarde o fim
                do prazo.
              </p>
            )}
            {m.recebidas.length === 0 && m.recebidas_ocultas === 0 && (
              <p className="mt-1 text-sm text-muted-foreground">Nenhuma ainda.</p>
            )}
          </div>
        </div>
      )}
    </article>
  );
}

function MoradiaPage() {
  const qc = useQueryClient();
  const carregar = useServerFn(listMinhasMoradias);
  const q = useQuery({ queryKey: ["moradias"], queryFn: () => carregar() });
  const { user } = Route.useRouteContext() as { user?: { id: string } };
  const lista = q.data ?? [];

  return (
    <div className="min-h-screen">
      <SiteHeader />
      <main className="mx-auto max-w-4xl px-6 py-12">
        <p className="font-mono text-xs uppercase tracking-[0.3em] text-primary">
          Onde eu moro · quem mora no que é meu
        </p>
        <h1 className="mt-2 font-display text-4xl uppercase md:text-6xl">Minha moradia</h1>
        <div className="mt-8 space-y-6">
          {q.isLoading && <p className="text-muted-foreground">Carregando…</p>}
          {!q.isLoading && lista.length === 0 && (
            <p className="border border-dashed border-border p-8 text-center text-muted-foreground">
              Nenhuma moradia ainda. Quando uma solicitação for aceita, ela aparece aqui.{" "}
              <Link to="/" className="text-primary underline">
                Ver imóveis
              </Link>
            </p>
          )}
          {lista.map((m) => (
            <MoradiaCard
              key={m.id}
              m={m}
              meuId={user?.id ?? null}
              onChange={() => void qc.invalidateQueries({ queryKey: ["moradias"] })}
            />
          ))}
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
