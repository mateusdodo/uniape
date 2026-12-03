import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { Button } from "@/components/ui/button";
import { FichaConvivenciaResumo } from "@/components/ficha-convivencia";
import { Estrelas } from "@/components/estrelas";
import { AvisoProprietarioNaoVerificado } from "@/components/verificacao-proprietario";
import { formatPreco, whatsappLink } from "@/lib/imovel-format";
import { getPerfilPublico } from "@/lib/usuarios.functions";
import {
  cancelarSolicitacao,
  cancelarAcordoInicial,
  listSolicitacoes,
  responderSolicitacao,
  type SolicitacaoItem,
} from "@/lib/painel.functions";

export const Route = createFileRoute("/_authenticated/solicitacoes")({
  head: () => ({
    meta: [
      { title: "Solicitações de moradia — UniApê" },
      {
        name: "description",
        content:
          "Acompanhe pedidos de vaga recebidos e enviados, veja as estrelas de cada candidato e aceite quem combina com a casa.",
      },
      { property: "og:title", content: "Solicitações de moradia — UniApê" },
      {
        property: "og:description",
        content: "Aceite ou recuse pedidos de vaga com base na reputação de cada estudante.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: SolicitacoesPage,
});

const STATUS_LABEL: Record<string, string> = {
  pendente: "Aguardando resposta",
  aceita: "Aceita",
  recusada: "Recusada",
  cancelada: "Cancelada",
};

function StatusTag({ status }: { status: string }) {
  const cor =
    status === "aceita"
      ? "bg-accent text-accent-foreground"
      : status === "pendente"
        ? "bg-muted text-foreground"
        : "bg-foreground text-background";
  return (
    <span className={`px-2 py-1 font-mono text-[10px] uppercase tracking-wider ${cor}`}>
      {STATUS_LABEL[status] ?? status}
    </span>
  );
}

function SolicitacaoCard({
  s,
  modo,
  onResponder,
  onCancelar,
  onCancelarAcordoInicial,
}: {
  s: SolicitacaoItem;
  modo: "recebida" | "enviada";
  onResponder: (decisao: "aceita" | "recusada", whatsapp?: string) => void;
  onCancelar: () => void;
  onCancelarAcordoInicial: () => void;
}) {
  const [grupoWa, setGrupoWa] = useState("");
  const tituloImovel = s.imovel?.titulo ?? "vaga";
  const mensagemWhatsApp =
    s.tipo_solicitante === "grupo"
      ? modo === "recebida"
        ? `Olá! Aceitei o pedido do grupo para "${tituloImovel}" no UniApê. Vamos combinar os contatos dos integrantes e criar o grupo do WhatsApp?`
        : `Olá! Minha solicitação em grupo para "${tituloImovel}" foi aceita no UniApê. Podemos combinar a entrada dos integrantes e criar o grupo do WhatsApp?`
      : undefined;
  const wa = s.contato?.telefone_outro_lado
    ? whatsappLink(s.contato.telefone_outro_lado, tituloImovel, mensagemWhatsApp)
    : null;
  const perfilDono = useQuery({
    queryKey: ["perfil-publico", s.imovel?.proprietario_id],
    queryFn: () => (s.imovel ? getPerfilPublico({ data: { id: s.imovel.proprietario_id } }) : null),
    enabled:
      modo === "enviada" &&
      s.status === "aceita" &&
      Boolean(s.imovel?.proprietario_id) &&
      s.imovel?.proprietario_verificado == null,
  });
  const proprietarioVerificado =
    s.imovel?.proprietario_verificado ?? perfilDono.data?.usuario.verificado ?? false;
  const diasAcordoInicial = s.acordo_inicial_ate
    ? Math.max(0, Math.ceil((new Date(s.acordo_inicial_ate).getTime() - Date.now()) / 86400000))
    : 0;

  return (
    <article className="border border-border p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-display text-xl uppercase tracking-tight">
            {s.imovel?.titulo ?? "Imóvel"}
          </h3>
          <p className="font-mono text-xs uppercase text-muted-foreground">
            {s.imovel?.bairro} · {s.imovel ? formatPreco(Number(s.imovel.preco_mensal)) : ""}/mês ·{" "}
            {s.tipo_solicitante === "grupo" ? "pedido em grupo" : "pedido individual"}
          </p>
        </div>
        <StatusTag status={s.status} />
      </div>

      {modo === "recebida" && s.solicitante && (
        <div className="mt-4 bg-muted/40 p-3">
          <p className="text-sm font-medium">{s.solicitante.nome}</p>
          <Estrelas
            valor={s.solicitante.total_avaliacoes >= 1 ? Number(s.solicitante.media_estrelas) : 0}
          />
          {s.solicitante.total_avaliacoes < 1 && (
            <span className="font-mono text-[10px] uppercase text-muted-foreground">novo</span>
          )}
          <div className="mt-3">
            <FichaConvivenciaResumo ficha={s.solicitante.ficha_convivencia} />
          </div>
          {s.grupo && (
            <p className="mt-2 font-mono text-[10px] uppercase text-muted-foreground">
              Grupo: {s.grupo.nome_grupo}
            </p>
          )}
          {s.grupo_membros.length > 0 && (
            <ul className="mt-1 space-y-1">
              {s.grupo_membros.map((m) => (
                <li key={m.nome} className="flex items-center gap-2 text-sm">
                  <span>{m.nome}</span>
                  <Estrelas valor={m.media_estrelas} size="text-xs" />
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {s.mensagem && <p className="mt-3 text-sm text-muted-foreground">“{s.mensagem}”</p>}

      {s.status === "aceita" && diasAcordoInicial > 0 && (
        <div className="mt-4 border-l-4 border-primary bg-muted/40 p-3">
          <p className="text-sm">
            Período de ajuste inicial: restam {diasAcordoInicial} dia(s). Nesse prazo, qualquer
            participante pode cancelar o acordo sem aviso prévio nem avaliação final.
          </p>
          <Button
            onClick={() => {
              if (
                window.confirm(
                  "Cancelar o acordo inicial? A moradia será encerrada agora, o imóvel ficará livre e não haverá avaliação final.",
                )
              ) {
                onCancelarAcordoInicial();
              }
            }}
            className="mt-3 border border-destructive px-4 py-2 text-xs font-bold uppercase text-destructive"
          >
            Cancelar acordo inicial
          </Button>
        </div>
      )}

      {modo === "enviada" && s.status === "aceita" && (wa || s.contato?.whatsapp_grupo) && (
        <AvisoProprietarioNaoVerificado verificado={proprietarioVerificado} className="mt-4" />
      )}

      <div className="mt-4 flex flex-wrap gap-3">
        {modo === "recebida" && s.status === "pendente" && (
          <>
            <input
              value={grupoWa}
              onChange={(e) => setGrupoWa(e.target.value)}
              placeholder="Link do grupo de WhatsApp (opcional)"
              className="w-full border border-input bg-transparent px-3 py-2 text-sm"
            />
            <p className="w-full font-mono text-[10px] uppercase text-muted-foreground">
              Grupos não são criados automaticamente. Sem link, após o aceite o líder poderá falar
              com você pelo WhatsApp para combinar os contatos e criar o grupo manualmente. Se já
              houver um grupo, cole o link de convite aqui.
            </p>
            <Button
              onClick={() => onResponder("aceita", grupoWa.trim() || undefined)}
              className="bg-primary px-5 py-2 text-xs font-bold uppercase tracking-tighter text-primary-foreground transition-colors hover:bg-foreground"
            >
              Aceitar
            </Button>
            <Button
              onClick={() => onResponder("recusada")}
              className="border border-foreground px-5 py-2 text-xs font-bold uppercase tracking-tighter transition-colors hover:bg-foreground hover:text-background"
            >
              Recusar
            </Button>
          </>
        )}
        {s.status === "aceita" && s.contato?.whatsapp_grupo && (
          <a
            href={s.contato.whatsapp_grupo}
            target="_blank"
            rel="noreferrer"
            className="bg-whatsapp px-5 py-2 text-xs font-bold uppercase tracking-tighter text-white"
          >
            Entrar no grupo
          </a>
        )}
        {s.status === "aceita" && wa && (
          <a
            href={wa}
            target="_blank"
            rel="noreferrer"
            className="border border-foreground px-5 py-2 text-xs font-bold uppercase tracking-tighter"
          >
            {s.tipo_solicitante === "grupo"
              ? modo === "recebida"
                ? "Falar com líder do grupo"
                : "Combinar grupo com proprietário"
              : "Entrar em contato"}
          </a>
        )}
        {modo === "enviada" && s.status === "pendente" && (
          <Button
            onClick={onCancelar}
            className="font-mono text-[10px] uppercase text-muted-foreground hover:text-destructive"
          >
            cancelar pedido
          </Button>
        )}
        {s.imovel && (
          <Link
            to="/imoveis/$id"
            params={{ id: s.imovel.id }}
            className="font-mono text-[10px] uppercase text-primary underline-offset-4 hover:underline"
          >
            ver imóvel
          </Link>
        )}
      </div>
    </article>
  );
}

function SolicitacoesPage() {
  const queryClient = useQueryClient();
  const carregar = useServerFn(listSolicitacoes);
  const responder = useServerFn(responderSolicitacao);
  const cancelar = useServerFn(cancelarSolicitacao);
  const cancelarAcordo = useServerFn(cancelarAcordoInicial);
  const [aba, setAba] = useState<"recebidas" | "enviadas">("enviadas");

  const q = useQuery({ queryKey: ["solicitacoes"], queryFn: () => carregar({}) });
  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ["solicitacoes"] });
    void queryClient.invalidateQueries({ queryKey: ["moradias"] });
  };

  const souProprietario = q.data?.sou_proprietario === true;
  const abaAtual = souProprietario ? "recebidas" : aba;
  const lista = abaAtual === "recebidas" ? (q.data?.recebidas ?? []) : (q.data?.enviadas ?? []);

  return (
    <div className="min-h-screen">
      <SiteHeader />
      <main className="mx-auto max-w-4xl px-6 py-12">
        <p className="font-mono text-xs uppercase tracking-[0.3em] text-primary">
          Quem entra na casa
        </p>
        <h1 className="mt-2 font-display text-4xl uppercase tracking-tight md:text-6xl">
          Solicitações
        </h1>

        <div className="mt-6 flex gap-2">
          {(souProprietario ? (["recebidas"] as const) : (["enviadas"] as const)).map((k) => (
            <Button
              key={k}
              onClick={() => setAba(k)}
              className={`px-5 py-2 text-xs font-bold uppercase tracking-tighter transition-colors ${
                abaAtual === k
                  ? "bg-foreground text-background"
                  : "border border-border hover:border-foreground"
              }`}
            >
              {k === "recebidas" ? "Recebidas (meus imóveis)" : "Enviadas por mim"}
            </Button>
          ))}
        </div>
        {souProprietario && (
          <p className="mt-3 font-mono text-[10px] uppercase text-muted-foreground">
            Solicitações recebidas ordenadas por reputação, ficha completa e data mais antiga.
          </p>
        )}

        <div className="mt-8 space-y-5">
          {q.isLoading && <p className="text-muted-foreground">Carregando…</p>}
          {!q.isLoading && lista.length === 0 && (
            <p className="border border-dashed border-border p-8 text-center text-muted-foreground">
              Nada por aqui ainda.
            </p>
          )}
          {lista.map((s) => (
            <SolicitacaoCard
              key={s.id}
              s={s}
              modo={abaAtual === "recebidas" ? "recebida" : "enviada"}
              onResponder={async (decisao, whatsapp) => {
                try {
                  await responder({
                    data: { solicitacao_id: s.id, decisao, whatsapp_url: whatsapp ?? null },
                  });
                  toast.success(
                    decisao === "aceita"
                      ? "Aceita! A moradia foi registrada."
                      : "Solicitação recusada.",
                  );
                  invalidate();
                } catch {
                  toast.error("Não foi possível responder agora.");
                }
              }}
              onCancelar={async () => {
                try {
                  await cancelar({ data: { solicitacao_id: s.id } });
                  invalidate();
                } catch {
                  toast.error("Não foi possível cancelar.");
                }
              }}
              onCancelarAcordoInicial={async () => {
                if (!s.moradia_id) return;
                try {
                  await cancelarAcordo({ data: { moradia_id: s.moradia_id } });
                  toast.success("Acordo inicial cancelado. O imóvel está livre novamente.");
                  invalidate();
                } catch (error) {
                  toast.error(
                    error instanceof Error ? error.message : "Não foi possível cancelar o acordo.",
                  );
                }
              }}
            />
          ))}
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
