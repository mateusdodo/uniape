import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { classificacao } from "@/lib/convivencia";
import { FichaConvivenciaResumo } from "@/components/ficha-convivencia";
import { Estrelas } from "@/components/estrelas";
import { Avatar } from "@/components/avatar-pessoa";
import {
  AvisoProprietarioNaoVerificado,
  SeloProprietario,
} from "@/components/verificacao-proprietario";
import { getPerfilPublico } from "@/lib/usuarios.functions";

const perfilQuery = (id: string) =>
  queryOptions({ queryKey: ["perfil-publico", id], queryFn: () => getPerfilPublico({ data: { id } }) });

export const Route = createFileRoute("/perfil/$id")({
  loader: async ({ context, params }) => {
    const p = await context.queryClient.ensureQueryData(perfilQuery(params.id));
    if (!p) throw notFound();
    return { nome: p.usuario.nome };
  },
  head: ({ loaderData }) => {
    const t = loaderData ? `${loaderData.nome} — UniApê` : "Perfil — UniApê";
    return {
      meta: [
        { title: t },
        { name: "description", content: "Perfil público com avaliações e imóveis no UniApê." },
        { property: "og:title", content: t },
        { property: "og:description", content: "Avaliações e contato no UniApê." },
        { property: "og:type", content: "profile" },
        { name: "twitter:card", content: "summary" },
      ],
    };
  },
  errorComponent: ({ error }) => <div className="p-10">Erro: {error instanceof Error ? error.message : String(error)}</div>,
  notFoundComponent: () => (
    <div className="p-10">
      Perfil não encontrado. <Link to="/usuarios" search={{ q: "", tipo: "todos" }} className="underline">Voltar</Link>
    </div>
  ),
  component: PerfilPage,
});

function PerfilPage() {
  const { id } = Route.useParams();
  const { data } = useSuspenseQuery(perfilQuery(id));
  if (!data) return null;
  const { usuario: u, avaliacoes, imoveis } = data;
  const souProp = u.tipo_conta === "proprietario";

  return (
    <div className="min-h-screen">
      <SiteHeader />
      <main className="mx-auto max-w-4xl px-6 py-12">
        <div className="flex flex-col items-start gap-6 sm:flex-row sm:items-center">
          <Avatar nome={u.nome} url={u.avatar_url} grande />
          <div className="flex-1">
            <h1 className="font-display text-4xl uppercase">{u.nome}</h1>
            <p className="mt-1 font-mono text-xs uppercase text-muted-foreground">
              {classificacao(u)}
              {u.status_moradia === "morando" && " · mora em um imóvel"}
            </p>
            <div className="mt-2">
              <Estrelas valor={u.total_avaliacoes >= 1 ? Number(u.media_estrelas) : 0} size="text-xl" />
              <span className="ml-2 text-xs text-muted-foreground">{u.total_avaliacoes} avaliações</span>
            </div>
            {souProp && (
              <div className="mt-3">
                <SeloProprietario verificado={u.verificado} />
              </div>
            )}
          </div>
          <span className="max-w-52 text-sm text-muted-foreground">
            O WhatsApp é liberado em Solicitações depois que uma solicitação é aceita.
          </span>
        </div>

        {souProp && (
          <AvisoProprietarioNaoVerificado verificado={u.verificado} className="mt-6" />
        )}

        {!souProp && <section className="mt-8 border-t border-border pt-6"><h2 className="mb-4 font-display text-2xl uppercase">Ficha de convivência</h2><FichaConvivenciaResumo ficha={u.ficha_convivencia} /></section>}

        {imoveis.length > 0 && (
          <section className="mt-12">
            <h2 className="font-display text-2xl uppercase">Imóveis</h2>
            <ul className="mt-4 grid gap-3 sm:grid-cols-2">
              {imoveis.map((i) => (
                <li key={i.id}>
                  <Link to="/imoveis/$id" params={{ id: i.id }} className="block border border-border p-4 hover:border-primary">
                    <p className="font-bold">{i.titulo}</p>
                    <p className="text-sm text-muted-foreground">
                      {i.bairro} · R$ {i.preco_mensal.toLocaleString("pt-BR")}/mês {i.ocupado && "· ocupado"}
                    </p>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="mt-12">
          <h2 className="font-display text-2xl uppercase">Avaliações</h2>
          {avaliacoes.length === 0 ? (
            <p className="mt-3 text-muted-foreground">Ainda sem avaliações publicadas.</p>
          ) : (
            <ul className="mt-4 space-y-3">
              {avaliacoes.map((a) => (
                <li key={a.id} className="border border-border p-4">
                  <div className="flex justify-between">
                    <Estrelas valor={a.estrelas} />
                    <span className="font-mono text-[10px] text-muted-foreground">
                      {new Date(a.created_at).toLocaleDateString("pt-BR")}
                    </span>
                  </div>
                  {a.comentario && <p className="mt-2 text-sm">“{a.comentario}”</p>}
                  <p className="mt-1 text-xs text-muted-foreground">— {a.avaliador_nome}</p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
