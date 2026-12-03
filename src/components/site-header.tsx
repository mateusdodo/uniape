import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { LogoMarca } from "@/components/logo";
import { Menu } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";

export function SiteHeader() {
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const queryClient = useQueryClient();
  const [session, setSession] = useState<{
    id: string;
    nome: string;
    prop: boolean;
    statusMoradia: string | null;
    temImoveis: boolean;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [menuAberto, setMenuAberto] = useState(false);
  const [solicitacoesPendentes, setSolicitacoesPendentes] = useState(0);

  useEffect(() => {
    let ativo = true;
    let intervalo: ReturnType<typeof setInterval> | undefined;

    supabase.auth.getSession().then(async ({ data }) => {
      if (data.session) {
        const { data: perfil } = await supabase
          .from("profiles")
          .select("nome,tipo_conta,status_moradia")
          .eq("id", data.session.user.id)
          .maybeSingle();
        setSession({
          id: data.session.user.id,
          nome: perfil?.nome ?? "Minha conta",
          prop: perfil?.tipo_conta === "proprietario",
          statusMoradia: perfil?.status_moradia ?? null,
          temImoveis: Boolean(
            (
              await supabase
                .from("imoveis")
                .select("id", { head: true, count: "exact" })
                .eq("proprietario_id", data.session.user.id)
            ).count,
          ),
        });

        if (perfil?.tipo_conta === "proprietario") {
          const carregarPendentes = async () => {
            const { count, error } = await supabase
              .from("solicitacoes")
              .select("id", { count: "exact", head: true })
              .eq("status", "pendente");
            if (error) {
              console.error("Não foi possível carregar as solicitações pendentes.", error);
              return;
            }
            if (ativo) setSolicitacoesPendentes(count ?? 0);
          };

          await carregarPendentes();
          if (ativo) intervalo = setInterval(() => void carregarPendentes(), 30_000);
        }
      } else {
        setSession(null);
        setSolicitacoesPendentes(0);
      }
      if (ativo) setLoading(false);
    });

    return () => {
      ativo = false;
      if (intervalo) clearInterval(intervalo);
    };
  }, []);

  async function handleSignOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    navigate({ to: "/", replace: true });
  }

  return (
    <nav className="sticky top-0 z-50 border-b border-border bg-background/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-4">
        <Link to="/" aria-label="UniApê — início" className="shrink-0 md:-translate-x-10">
          <LogoMarca />
        </Link>
        <div className="mr-4 hidden items-center gap-8 text-sm font-medium uppercase tracking-wider md:mr-6 md:flex">
          <Link
            to="/"
            aria-current={pathname === "/" ? "page" : undefined}
            className={`relative py-2 transition-colors hover:text-primary ${pathname === "/" ? "text-primary" : ""}`}
          >
            Explorar
            {pathname === "/" && (
              <span aria-hidden="true" className="absolute inset-x-0 -bottom-4 h-1 bg-primary" />
            )}
          </Link>
          <Link
            to="/usuarios"
            search={{ q: "", tipo: "todos" }}
            aria-current={pathname.startsWith("/usuarios") ? "page" : undefined}
            className={`relative py-2 transition-colors hover:text-primary ${pathname.startsWith("/usuarios") ? "text-primary" : ""}`}
          >
            Pessoas
            {pathname.startsWith("/usuarios") && (
              <span aria-hidden="true" className="absolute inset-x-0 -bottom-4 h-1 bg-primary" />
            )}
          </Link>
          {session &&
            linksPorPapel(session, solicitacoesPendentes).map((l) => {
              const ativa = rotaAtiva(pathname, l.to);
              return (
                <Link
                  key={l.label}
                  to={l.to}
                  params={l.params as never}
                  aria-current={ativa ? "page" : undefined}
                  className={`relative flex items-center gap-2 py-2 transition-colors hover:text-primary ${ativa ? "text-primary" : ""} ${l.to === "/meus-imoveis" && session.temImoveis ? "menu-imoveis" : ""}`}
                >
                  {l.label}
                  {l.badge ? (
                    <span
                      aria-label={`${l.badge} solicitação(ões) pendente(s)`}
                      className="grid size-5 place-items-center rounded-full bg-primary font-mono text-[10px] font-bold text-primary-foreground"
                    >
                      {l.badge > 9 ? "9+" : l.badge}
                    </span>
                  ) : null}
                  {ativa && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-0 -bottom-4 h-1 bg-primary"
                    />
                  )}
                </Link>
              );
            })}
        </div>
        <div className="flex items-center gap-3">
          <Sheet open={menuAberto} onOpenChange={setMenuAberto}>
            <SheetTrigger asChild>
              <button aria-label="Abrir menu" className="p-2 md:hidden">
                <Menu className="size-6" />
              </button>
            </SheetTrigger>
            <SheetContent side="right" className="w-72">
              <SheetHeader>
                <SheetTitle className="font-display uppercase">UniApê</SheetTitle>
              </SheetHeader>
              <div
                className="mt-6 flex flex-col gap-1 px-4 text-sm font-medium uppercase tracking-wider"
                onClick={() => setMenuAberto(false)}
              >
                <Link
                  to="/"
                  aria-current={pathname === "/" ? "page" : undefined}
                  className={`border-b py-3 ${pathname === "/" ? "border-primary text-primary" : "border-border"}`}
                >
                  Início
                </Link>
                <Link
                  to="/usuarios"
                  search={{ q: "", tipo: "todos" }}
                  aria-current={pathname.startsWith("/usuarios") ? "page" : undefined}
                  className={`border-b py-3 ${pathname.startsWith("/usuarios") ? "border-primary text-primary" : "border-border"}`}
                >
                  Pessoas
                </Link>
                {session ? (
                  <>
                    {linksPorPapel(session, solicitacoesPendentes).map((l) => {
                      const ativa = rotaAtiva(pathname, l.to);
                      return (
                        <Link
                          key={l.label}
                          to={l.to}
                          params={l.params as never}
                          aria-current={ativa ? "page" : undefined}
                          className={`flex items-center justify-between border-b py-3 ${ativa ? "border-primary text-primary" : "border-border"}`}
                        >
                          {l.label}
                          {l.badge ? (
                            <span
                              aria-label={`${l.badge} solicitação(ões) pendente(s)`}
                              className="grid size-5 place-items-center rounded-full bg-primary font-mono text-[10px] font-bold text-primary-foreground"
                            >
                              {l.badge > 9 ? "9+" : l.badge}
                            </span>
                          ) : null}
                        </Link>
                      );
                    })}
                    <button
                      onClick={handleSignOut}
                      className="py-3 text-left uppercase text-primary"
                    >
                      Sair
                    </button>
                  </>
                ) : (
                  <Link to="/auth" search={{}} className="py-3 text-primary">
                    Entrar
                  </Link>
                )}
              </div>
            </SheetContent>
          </Sheet>
          {loading ? (
            <div className="h-9 w-24 animate-pulse bg-muted" />
          ) : session ? (
            <>
              <span className="hidden text-sm font-medium text-muted-foreground sm:block">
                Olá, {session.nome.split(" ")[0]}{" "}
                {session.prop
                  ? "(proprietário)"
                  : session.statusMoradia === "morando"
                    ? "(inquilino)"
                    : "(novato)"}
              </span>
              <button
                onClick={handleSignOut}
                className="hidden md:block px-5 py-2 bg-foreground text-sm font-bold uppercase tracking-tighter text-background transition-colors hover:bg-primary"
              >
                Sair
              </button>
            </>
          ) : (
            <Link
              to="/auth"
              search={{}}
              className="px-5 py-2 bg-foreground text-sm font-bold uppercase tracking-tighter text-background transition-colors hover:bg-primary"
            >
              Entrar
            </Link>
          )}
        </div>
      </div>
    </nav>
  );
}

type LinkMenu = {
  label: string;
  to:
    | "/meus-imoveis"
    | "/anunciar"
    | "/solicitacoes"
    | "/perfil/$id"
    | "/moradia"
    | "/grupos"
    | "/conta";
  params?: { id: string };
  badge?: number;
};

function linksPorPapel(
  s: { id: string; prop: boolean },
  solicitacoesPendentes: number,
): LinkMenu[] {
  return s.prop
    ? [
        { label: "Meus imóveis", to: "/meus-imoveis" },
        { label: "Anunciar", to: "/anunciar" },
        {
          label: "Solicitações",
          to: "/solicitacoes",
          badge: solicitacoesPendentes,
        },
        { label: "Meu perfil", to: "/conta" },
      ]
    : [
        { label: "Meus anúncios", to: "/meus-imoveis" },
        { label: "Anunciar quarto", to: "/anunciar" },
        { label: "Minha moradia", to: "/moradia" },
        { label: "Grupos", to: "/grupos" },
        { label: "Solicitações", to: "/solicitacoes" },
        { label: "Meu perfil", to: "/conta" },
      ];
}

function rotaAtiva(pathname: string, to: LinkMenu["to"]): boolean {
  if (to === "/perfil/$id") return pathname.startsWith("/perfil/");
  return pathname === to || pathname.startsWith(`${to}/`);
}
