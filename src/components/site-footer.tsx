import { Link } from "@tanstack/react-router";
import { LogoMarca } from "@/components/logo";

export function SiteFooter() {
  return (
    <footer className="bg-secondary px-6 py-12 text-background/50">
      <div className="mx-auto flex max-w-7xl flex-col justify-between gap-12 border-t border-white/10 pt-12 md:flex-row">
        <div>
          <div className="mb-4">
            <LogoMarca claro />
          </div>
          <p className="max-w-[30ch] font-mono text-xs">
            Conectando a nova geração acadêmica de Quixadá. Feito com orgulho no
            Sertão Central.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-8 font-mono text-[10px] uppercase tracking-widest md:grid-cols-2">
          <div className="flex flex-col gap-3">
            <span className="mb-2 font-bold text-background">Plataforma</span>
            <Link to="/" className="hover:text-primary">Explorar</Link>
            <Link to="/usuarios" search={{ q: "", tipo: "todos" }} className="hover:text-primary">Pessoas</Link>
            <Link to="/anunciar" className="hover:text-primary">Anunciar</Link>
          </div>
          <div className="flex flex-col gap-3">
            <span className="mb-2 font-bold text-background">Comunidade</span>
            <span className="opacity-80">UFC Quixadá</span>
            <span className="opacity-80">Unicatólica</span>
            <span className="opacity-80">IFCE</span>
          </div>
        </div>
      </div>
      <div className="mx-auto mt-12 max-w-7xl font-mono text-[10px] md:text-left">
        &copy; {new Date().getFullYear()} UNIAPÊ • FEITO NO SERTÃO CENTRAL
      </div>
    </footer>
  );
}
