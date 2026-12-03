import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { getDivulgacao, getImovel } from "@/lib/moradia.functions";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { FichaConvivenciaResumo } from "@/components/ficha-convivencia";
import { Button } from "@/components/ui/button";
import { formatPreco } from "@/lib/imovel-format";
import { AvisoProprietarioNaoVerificado, SeloProprietario } from "@/components/verificacao-proprietario";

export const Route = createFileRoute("/divulgacoes/$id")({
  loader: async ({ params }) => {
    const divulgacao = await getDivulgacao({ data: { id: params.id } });
    if (!divulgacao) throw notFound();
    const imovel = await getImovel({ data: { id: divulgacao.imovel_id } });
    if (!imovel) throw notFound();
    return { divulgacao, imovel };
  },
  head: ({ loaderData }) => {
    const title = loaderData ? `Buscar colega · ${loaderData.imovel.titulo} — UniApê` : "Divulgação de moradores — UniApê";
    const description = loaderData ? `${loaderData.divulgacao.vagas_procuradas} vaga(s) em ${loaderData.imovel.bairro}, Quixadá. Conheça o imóvel e a convivência da casa.` : "Vagas divulgadas pelos moradores de Quixadá no UniApê.";
    const image = loaderData?.imovel.fotos[0];
    return { meta: [{ title }, { name: "description", content: description }, { property: "og:title", content: title }, { property: "og:description", content: description }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }, ...(image?.startsWith("https://") ? [{ property: "og:image", content: image }, { name: "twitter:image", content: image }] : [])] };
  },
  component: DivulgacaoPage,
});

function DivulgacaoPage() {
  const { divulgacao: d, imovel: i } = Route.useLoaderData();
  return <div className="min-h-screen"><SiteHeader /><main className="mx-auto max-w-4xl px-6 py-12">
    <Link to="/" className="text-sm text-primary">← Voltar ao mural</Link>
    <p className="mt-8 font-mono text-xs uppercase text-muted-foreground">Moradores procuram · {d.vagas_procuradas} vaga(s)</p>
    <h1 className="mt-2 font-display text-4xl uppercase md:text-5xl">Buscar colega · {i.titulo}</h1>
    <p className="mt-4 break-words text-lg">{d.mensagem}</p>
    <section className="mt-8 border-y border-border py-6">
      <h2 className="mb-4 font-display text-2xl uppercase">Imóvel original</h2>
      <Link to="/imoveis/$id" params={{ id: i.id }} className="grid gap-5 sm:grid-cols-[220px_1fr]">
        {i.fotos[0] && <img src={i.fotos[0]} alt={i.titulo} className="aspect-[4/3] w-full object-cover" />}
        <div><h3 className="font-display text-2xl uppercase">{i.titulo}</h3><p className="mt-2 text-muted-foreground">{i.endereco || i.bairro}</p><p className="mt-2 font-bold text-primary">{formatPreco(Number(i.preco_mensal))}/mês</p><p className="mt-2 text-sm">{i.descricao}</p></div>
      </Link>
      {i.comodidades.length > 0 && <p className="mt-4 text-sm text-muted-foreground">{i.comodidades.join(" · ")}</p>}
    </section>
    <section className="mt-8"><h2 className="mb-4 font-display text-2xl uppercase">Convivência da casa</h2><FichaConvivenciaResumo ficha={i.resumo_convivencia} coletivo /></section>
    <section className="mt-8 border-t border-border pt-6"><p className="mb-3 text-sm">Proprietário: {i.proprietario?.nome}</p><SeloProprietario verificado={i.proprietario?.verificado ?? false} /><AvisoProprietarioNaoVerificado verificado={i.proprietario?.verificado ?? false} className="mt-4" /></section>
    <Button asChild className="mt-8"><Link to="/imoveis/$id" params={{ id: i.id }}>Ver imóvel e solicitar moradia</Link></Button>
  </main><SiteFooter /></div>;
}