import { LogoSimbolo } from "@/components/logo";
import { createFileRoute, Link } from "@tanstack/react-router";
import { BAIRROS_QUIXADA } from "@/lib/imovel-format";
import { useMemo, useRef, useState } from "react";
import { listImoveis, listDivulgacoes } from "@/lib/moradia.functions";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { TIPO_LABELS, formatPreco } from "@/lib/imovel-format";

export const Route = createFileRoute("/")({
  loader: async () => {
    const [imoveis, divulgacoes] = await Promise.all([listImoveis(), listDivulgacoes()]);
    return { imoveis, divulgacoes };
  },
  head: () => ({
    meta: [
      {
        title: "UniApê — Casas, quartos e kitnets para estudantes",
      },
      {
        name: "description",
        content:
          "Encontre sua vaga em Quixadá: casas, quartos e kitnets perto da UFC, Unicatólica e IFCE. Solicite moradia individual ou em grupo.",
      },
      {
        property: "og:title",
        content: "UniApê — Casas, quartos e kitnets para estudantes",
      },
      {
        property: "og:description",
        content:
          "A plataforma feita por universitários para universitários em Quixadá. Do Cedro ao Planalto, sua nova casa está aqui.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Home,
});

type Filtros = {
  bairro: string;
  tipo: string;
  ate600: boolean;
  pertoUfc: boolean;
};

function Home() {
  const { imoveis, divulgacoes } = Route.useLoaderData();
  const gridRef = useRef<HTMLDivElement>(null);
  const [filtros, setFiltros] = useState<Filtros>({
    bairro: "todos",
    tipo: "todos",
    ate600: false,
    pertoUfc: false,
  });

  const bairros = useMemo(
    () => Array.from(new Set([...BAIRROS_QUIXADA, ...imoveis.map((i) => i.bairro)])),
    [imoveis],
  );

  const filtrados = useMemo(
    () =>
      imoveis.filter((i) => {
        if (filtros.bairro !== "todos" && i.bairro !== filtros.bairro) return false;
        if (filtros.tipo !== "todos" && i.tipo !== filtros.tipo) return false;
        if (filtros.ate600 && i.preco_mensal > 600) return false;
        if (filtros.pertoUfc && !(i.proximidade ?? "").toLowerCase().includes("ufc")) return false;
        return true;
      }),
    [imoveis, filtros],
  );

  function verDisponiveis() {
    gridRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  return (
    <div className="min-h-screen">
      <SiteHeader />

      {/* Hero — mural */}
      <header className="relative mx-auto max-w-7xl px-6 py-12 md:py-24">
        <div className="flex flex-col items-end gap-12 md:flex-row">
          <div className="flex-1 space-y-6 animate-reveal">
            <h1 className="font-display text-6xl uppercase leading-[0.9] text-balance md:text-8xl">
              Encontre sua <span className="text-primary">vaga</span> no coração do Ceará
            </h1>
            <p className="max-w-[45ch] text-lg text-pretty text-secondary/80">
              A plataforma feita por universitários para universitários em Quixadá. Do Cedro ao
              Planalto, sua nova casa está aqui.
            </p>
          </div>

          {/* Busca rápida — nota de mural */}
          <div className="w-full animate-pin border-t-4 border-primary bg-white p-6 shadow-xl [animation-delay:300ms] md:w-96">
            <h3 className="mb-4 font-display text-xl uppercase">Busca Rápida</h3>
            <div className="space-y-4">
              <div>
                <label
                  htmlFor="filtro-bairro"
                  className="mb-1 block font-mono text-[10px] uppercase text-secondary/50"
                >
                  Onde você quer morar?
                </label>
                <select
                  id="filtro-bairro"
                  value={filtros.bairro}
                  onChange={(e) => setFiltros((f) => ({ ...f, bairro: e.target.value }))}
                  className="w-full border-b border-border bg-transparent py-2 focus:border-primary focus:outline-none"
                >
                  <option value="todos">Todos os bairros</option>
                  {bairros.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="filtro-tipo"
                  className="mb-1 block font-mono text-[10px] uppercase text-secondary/50"
                >
                  Tipo de moradia
                </label>
                <select
                  id="filtro-tipo"
                  value={filtros.tipo}
                  onChange={(e) => setFiltros((f) => ({ ...f, tipo: e.target.value }))}
                  className="w-full border-b border-border bg-transparent py-2 focus:border-primary focus:outline-none"
                >
                  <option value="todos">Qualquer tipo</option>
                  <option value="quarto">Quarto individual</option>
                  <option value="quarto_compartilhado">Quarto compartilhado</option>
                  <option value="casa">Casa</option>
                  <option value="kitnet">Kitnet</option>
                </select>
              </div>
              <button
                onClick={verDisponiveis}
                className="w-full bg-primary py-4 font-bold uppercase tracking-widest text-primary-foreground transition-all hover:brightness-110"
              >
                Ver Disponíveis
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Chips de filtro */}
      <section className="border-y border-border px-6 py-8">
        <div className="no-scrollbar mx-auto flex max-w-7xl gap-3 overflow-x-auto pb-2">
          <Chip
            ativo={true}
            onClick={() =>
              setFiltros({ bairro: "todos", tipo: "todos", ate600: false, pertoUfc: false })
            }
          >
            Tudo
          </Chip>
          <Chip
            ativo={filtros.pertoUfc}
            onClick={() => setFiltros((f) => ({ ...f, pertoUfc: !f.pertoUfc }))}
          >
            Próximo à UFC
          </Chip>
          <Chip
            ativo={filtros.ate600}
            onClick={() => setFiltros((f) => ({ ...f, ate600: !f.ate600 }))}
            destacado
          >
            Até R$ 600
          </Chip>
          <Chip
            ativo={filtros.tipo === "quarto"}
            onClick={() =>
              setFiltros((f) => ({ ...f, tipo: f.tipo === "quarto" ? "todos" : "quarto" }))
            }
          >
            Individual
          </Chip>
          <Chip
            ativo={filtros.tipo === "casa"}
            onClick={() =>
              setFiltros((f) => ({
                ...f,
                tipo: f.tipo === "casa" ? "todos" : "casa",
              }))
            }
          >
            Casa
          </Chip>
          <Chip
            ativo={filtros.tipo === "kitnet"}
            onClick={() =>
              setFiltros((f) => ({ ...f, tipo: f.tipo === "kitnet" ? "todos" : "kitnet" }))
            }
          >
            Kitnet
          </Chip>
        </div>
      </section>

      {/* Grid de imóveis */}
      <main className="mx-auto max-w-7xl px-6 py-12">
        <div
          ref={gridRef}
          className="grid grid-cols-1 gap-8 md:grid-cols-2 md:gap-y-16 lg:grid-cols-3"
        >
          {filtrados.map((imovel, idx) => (
            <ImovelCard key={imovel.id} imovel={imovel} delay={400 + idx * 100} />
          ))}
        </div>
        {filtrados.length === 0 && (
          <div className="border-t-4 border-primary bg-white p-10 text-center shadow-md">
            <h3 className="font-display text-2xl uppercase">Nenhuma vaga por aqui</h3>
            <p className="mt-2 text-sm text-muted-foreground">
              Tente outro bairro ou limpe os filtros no chip "Tudo".
            </p>
          </div>
        )}

        {divulgacoes.filter(
          (d) => d.imovel && (filtros.bairro === "todos" || d.imovel.bairro === filtros.bairro),
        ).length > 0 && (
          <section className="mt-12 border-t border-border pt-8">
            <h2 className="mb-6 font-display text-3xl uppercase">Moradores procuram colegas</h2>
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {divulgacoes
                .filter(
                  (d) =>
                    d.imovel && (filtros.bairro === "todos" || d.imovel.bairro === filtros.bairro),
                )
                .map((d) => (
                  <Link
                    key={d.id}
                    to="/divulgacoes/$id"
                    params={{ id: d.id }}
                    className="group border border-border"
                  >
                    {d.imovel?.fotos[0] && (
                      <img
                        src={d.imovel.fotos[0]}
                        alt={d.imovel.titulo}
                        loading="lazy"
                        className="aspect-[4/3] w-full object-cover"
                      />
                    )}
                    <div className="p-4">
                      <p className="font-mono text-xs text-primary">
                        {d.vagas_procuradas} vaga(s) · divulgação de moradores
                      </p>
                      <h3 className="mt-2 font-display text-xl uppercase group-hover:text-primary">
                        {d.imovel?.titulo}
                      </h3>
                      <p className="mt-1 text-sm text-muted-foreground">{d.imovel?.bairro}</p>
                      <p className="mt-3 line-clamp-3 break-words text-sm">{d.mensagem}</p>
                    </div>
                  </Link>
                ))}
            </div>
          </section>
        )}

        {/* CTA do anfitrião */}
        <section className="mt-24 flex flex-col items-center gap-12 bg-secondary p-8 text-background md:flex-row md:p-16">
          <div className="flex-1 space-y-6">
            <h2 className="font-display text-4xl uppercase leading-[0.9] md:text-6xl">
              Tem um quarto sobrando em <span className="text-accent">Quixadá</span>?
            </h2>
            <p className="max-w-[40ch] text-stone-300">
              Ajude a comunidade universitária. Publique seu anúncio em menos de 5 minutos com a
              opção "Quarto Compartilhado".
            </p>
            <Link
              to="/anunciar"
              className="inline-block bg-primary px-8 py-4 font-bold uppercase tracking-widest text-primary-foreground transition-all hover:bg-accent hover:text-accent-foreground"
            >
              Publicar Imóvel Agora
            </Link>
          </div>
          <div className="relative grid aspect-square w-full place-items-center border border-white/10 bg-white/5 md:w-1/3">
            <LogoSimbolo className="size-2/3 opacity-90" />
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}

function Chip({
  ativo,
  destacado,
  children,
  onClick,
}: {
  ativo?: boolean;
  destacado?: boolean;
  children: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={
        ativo
          ? "whitespace-nowrap rounded-full border border-foreground bg-foreground px-4 py-1.5 text-xs font-bold text-background"
          : destacado
            ? "whitespace-nowrap rounded-full border border-border px-4 py-1.5 text-xs font-medium text-primary transition-colors hover:border-foreground"
            : "whitespace-nowrap rounded-full border border-border px-4 py-1.5 text-xs font-medium transition-colors hover:border-foreground"
      }
    >
      {children}
    </button>
  );
}

function badge(imovel: {
  status: string;
  quartos: number;
  ocupado: boolean;
  aceita_solicitacoes: boolean;
}): { texto: string; classe: string } {
  if (imovel.status !== "disponivel" || !imovel.aceita_solicitacoes)
    return { texto: "FECHADO", classe: "bg-secondary text-background" };
  if (imovel.ocupado) return { texto: "OCUPADO", classe: "bg-accent text-accent-foreground" };
  return {
    texto: `${imovel.quartos} QUARTO(S) · SUGESTÃO ${imovel.quartos} PESSOA(S)`,
    classe: "bg-primary text-primary-foreground",
  };
}

function ImovelCard({
  imovel,
  delay,
}: {
  imovel: {
    id: string;
    titulo: string;
    tipo: string;
    preco_mensal: number;
    bairro: string;
    proximidade: string | null;
    fotos: string[];
    status: string;
    quartos: number;
    ocupado: boolean;
    aceita_solicitacoes: boolean;
    media_estrelas: number;
  };
  delay: number;
}) {
  const b = badge(imovel);
  const foto = imovel.fotos?.[0];
  return (
    <Link
      to="/imoveis/$id"
      params={{ id: imovel.id }}
      className="group animate-reveal block"
      style={{ animationDelay: `${delay}ms` }}
    >
      <div className="relative mb-4 aspect-[4/3] overflow-hidden bg-muted">
        {foto ? (
          <img
            src={foto}
            alt={`Foto do imóvel ${imovel.titulo}`}
            loading="lazy"
            width={1024}
            height={768}
            className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
          />
        ) : (
          <div className="grid h-full w-full place-items-center font-mono text-xs uppercase text-muted-foreground">
            Sem foto
          </div>
        )}
        <div
          className={`absolute left-3 top-3 px-2 py-1 font-mono text-[10px] font-bold ${b.classe}`}
        >
          {b.texto}
        </div>
        <div className="absolute bottom-3 right-3 flex items-center gap-1 bg-background/90 px-3 py-1">
          <span className="text-primary">★</span>
          <span className="text-xs font-bold">{imovel.media_estrelas.toFixed(1)}</span>
        </div>
      </div>
      <div className="flex items-start justify-between">
        <div>
          <h3 className="font-display text-xl uppercase leading-tight transition-colors group-hover:text-primary">
            {imovel.titulo}
          </h3>
          <p className="font-mono text-sm text-secondary/60">
            {imovel.bairro}
            {imovel.proximidade ? ` • ${imovel.proximidade}` : ""}
          </p>
        </div>
        <div className="text-right">
          <p className="font-display text-xl text-primary">
            {formatPreco(Number(imovel.preco_mensal))}
          </p>
          <p className="text-[10px] font-bold uppercase text-secondary/40">/ mensal</p>
        </div>
      </div>
      <p className="mt-1 font-mono text-[10px] uppercase text-secondary/40">
        {TIPO_LABELS[imovel.tipo] ?? imovel.tipo}
      </p>
    </Link>
  );
}
