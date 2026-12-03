export function LogoSimbolo({ className = "size-8" }: { className?: string }) {
  return (
    <img src="/favicon.svg" alt="" aria-hidden="true" className={`object-contain ${className}`} />
  );
}

export function LogoMarca({ claro = false }: { claro?: boolean }) {
  return (
    <span className="flex items-center gap-2">
      <LogoSimbolo className="size-25 shrink-0" />
      <span className="font-display text-6xl font-extrabold tracking-normal">
        <span className={claro ? "text-background" : "text-foreground"}>Uni</span>
        <span className="text-primary">Apê</span>
      </span>
    </span>
  );
}
