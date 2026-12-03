type Props = {
  fonte: string | null | undefined;
};

export function LocalizacaoStatus({ fonte }: Props) {
  if (fonte === "osm_pedestre_aproximado" || fonte === "estimativa") {
    return (
      <div
        role="status"
        className="border-2 border-orange-600 bg-orange-50 p-3 text-orange-950 dark:bg-orange-950 dark:text-orange-100"
      >
        <p className="text-sm font-black uppercase tracking-wide">
          Atenção: localização aproximada
        </p>
        <p className="mt-1 text-xs font-semibold">
          A caminhada foi estimada pelo trecho da rua e pode variar do ponto exato do imóvel.
        </p>
      </div>
    );
  }

  if (fonte === "ponto_confirmado_proprietario") {
    return (
      <div
        role="status"
        className="border-2 border-amber-600 bg-amber-50 p-3 text-amber-950 dark:bg-amber-950 dark:text-amber-100"
      >
        <p className="text-sm font-black uppercase tracking-wide">
          Ponto marcado pelo proprietário
        </p>
        <p className="mt-1 text-xs font-semibold">
          A coordenada foi escolhida manualmente e não verificada independentemente.
        </p>
      </div>
    );
  }

  if (fonte === "osm_pedestre" || fonte === "google_osm_pedestre") {
    return (
      <div
        role="status"
        className="border border-emerald-700 bg-emerald-50 p-3 text-emerald-950 dark:bg-emerald-950 dark:text-emerald-100"
      >
        <p className="text-sm font-bold uppercase tracking-wide">
          Endereço localizado automaticamente
        </p>
        <p className="mt-1 text-xs">
          A rua e o número foram reconhecidos pelo serviço de geocodificação.
        </p>
      </div>
    );
  }

  return (
    <div role="status" className="border-2 border-muted-foreground/50 bg-muted p-3 text-foreground">
      <p className="text-sm font-black uppercase tracking-wide">Localização não confirmada</p>
      <p className="mt-1 text-xs font-semibold">
        Não há ponto confiável para calcular a caminhada até a parada.
      </p>
    </div>
  );
}
