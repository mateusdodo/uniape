import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  createImovel,
  getMeuPerfil,
  listarImoveisParaQuartoCompartilhado,
} from "@/lib/moradia.functions";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { FotosImovel } from "@/components/fotos-imovel";
import { Button } from "@/components/ui/button";
import { LocalizacaoMapa } from "@/components/localizacao-mapa";
import type { CoordenadaMapa } from "@/components/localizacao-mapa";
import { supabase } from "@/integrations/supabase/client";
import { BAIRROS_QUIXADA, gerarTituloImovel } from "@/lib/imovel-format";

export const Route = createFileRoute("/_authenticated/anunciar")({
  head: () => ({
    meta: [
      { title: "Anunciar imóvel — UniApê" },
      {
        name: "description",
        content:
          "Publique seu quarto, casa ou kitnet em Quixadá e alcance estudantes da UFC, Unicatólica e IFCE.",
      },
      { property: "og:title", content: "Anunciar imóvel — UniApê" },
      {
        property: "og:description",
        content: "Publique sua vaga em menos de 5 minutos no UniApê.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: AnunciarPage,
});

function AnunciarPage() {
  const navigate = useNavigate();
  const publicar = useServerFn(createImovel);
  const carregarPerfil = useServerFn(getMeuPerfil);
  const listarCompartilhadas = useServerFn(listarImoveisParaQuartoCompartilhado);
  const perfil = useQuery({ queryKey: ["meu-perfil"], queryFn: () => carregarPerfil() });
  const moradiasAutorizadas = useQuery({
    queryKey: ["imoveis-quarto-compartilhado"],
    queryFn: () => listarCompartilhadas(),
    enabled: perfil.data?.tipo_conta === "comum",
  });

  const [complementoTitulo, setComplementoTitulo] = useState("");
  const [tipo, setTipo] = useState<
    "quarto" | "quarto_compartilhado" | "casa" | "kitnet" | "apartamento"
  >("quarto");
  const [imovelPaiId, setImovelPaiId] = useState("");
  const [preco, setPreco] = useState("");
  const [quartos, setQuartos] = useState("1");
  const [aceita, setAceita] = useState(true);
  const [recrutar, setRecrutar] = useState(false);
  const [whatsGrupo, setWhatsGrupo] = useState("");
  const [contato, setContato] = useState("");
  const [bairro, setBairro] = useState("Centro");
  const [endereco, setEndereco] = useState("");
  const [localizacaoModo, setLocalizacaoModo] = useState<"mapa" | "aproximada">("mapa");
  const [mostrarMapaLocalizacao, setMostrarMapaLocalizacao] = useState(false);
  const [centroMapaLocalizacao, setCentroMapaLocalizacao] = useState<CoordenadaMapa | null>(null);
  const [coordenadaLocalizacao, setCoordenadaLocalizacao] = useState<CoordenadaMapa | null>(null);
  const [proximidade, setProximidade] = useState("");
  const [descricao, setDescricao] = useState("");
  const [comodidades, setComodidades] = useState("");
  const [fotosArquivos, setFotosArquivos] = useState<File[]>([]);
  const [fotosEnviadas, setFotosEnviadas] = useState<string[] | null>(null);
  const [salvando, setSalvando] = useState(false);
  const isInquilino = perfil.data?.tipo_conta === "comum";
  const imovelPai = moradiasAutorizadas.data?.find((imovel) => imovel.id === imovelPaiId);
  const bairroAnuncio = imovelPai?.bairro ?? bairro;

  useEffect(() => {
    setTipo((atual) =>
      perfil.data?.tipo_conta === "comum"
        ? "quarto_compartilhado"
        : atual === "quarto_compartilhado"
          ? "quarto"
          : atual,
    );
  }, [perfil.data?.tipo_conta]);

  useEffect(() => {
    const first = moradiasAutorizadas.data?.[0];
    if (!imovelPaiId && first) setImovelPaiId(first.id);
  }, [imovelPaiId, moradiasAutorizadas.data]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSalvando(true);
    try {
      const precoNum = Number(preco.replace(",", "."));
      const nQuartos = Math.max(1, Number(quartos) || 1);
      if (!Number.isFinite(precoNum) || precoNum <= 0) {
        throw new Error("Informe um preço mensal válido.");
      }
      if (!perfil.data) throw new Error("Não foi possível carregar seu perfil.");
      if (isInquilino && tipo !== "quarto_compartilhado") {
        throw new Error("Inquilinos só podem anunciar quartos compartilhados.");
      }
      if (!isInquilino && tipo === "quarto_compartilhado") {
        throw new Error("Quarto compartilhado só pode ser anunciado por um inquilino autorizado.");
      }
      if (isInquilino && (!imovelPai || !imovelPaiId)) {
        throw new Error("Selecione um imóvel onde você mora e que permita anúncios de moradores.");
      }
      let fotos: string[] = fotosEnviadas ?? [];
      if (!isInquilino && fotosEnviadas === null) {
        fotos = [];
        for (const arquivo of fotosArquivos) {
          const ext =
            arquivo.type === "image/png" ? "png" : arquivo.type === "image/webp" ? "webp" : "jpg";
          const caminho = `${perfil.data.id}/${crypto.randomUUID()}.${ext}`;
          const { error } = await supabase.storage
            .from("imoveis-fotos")
            .upload(caminho, arquivo, { contentType: arquivo.type });
          if (error) throw error;
          const { data: link, error: linkError } = await supabase.storage
            .from("imoveis-fotos")
            .createSignedUrl(caminho, 60 * 60 * 24 * 365 * 10);
          if (linkError) throw linkError;
          fotos.push(link.signedUrl);
        }
        setFotosEnviadas(fotos);
      }
      const resultado = await publicar({
        data: {
          complemento_titulo: complementoTitulo,
          descricao,
          tipo,
          preco_mensal: precoNum,
          quartos: isInquilino ? 1 : nQuartos,
          aceita_solicitacoes: aceita,
          moradores_podem_recrutar: isInquilino ? false : recrutar,
          whatsapp_grupo_url: whatsGrupo.trim() || null,
          contato_whatsapp: contato.trim() || null,
          bairro: bairroAnuncio,
          endereco: imovelPai?.endereco ?? endereco,
          proximidade: isInquilino ? "" : proximidade,
          imovel_pai_id: isInquilino ? imovelPaiId : null,
          comodidades: comodidades
            .split(",")
            .map((c) => c.trim())
            .filter(Boolean),
          fotos,
          localizacao_modo: isInquilino ? "aproximada" : localizacaoModo,
          ...(coordenadaLocalizacao ?? {}),
        },
      });
      if (!("id" in resultado)) {
        setCentroMapaLocalizacao(resultado.suggested_coordinates);
        setCoordenadaLocalizacao(null);
        setMostrarMapaLocalizacao(true);
        toast.info("Não foi possível confirmar o número automaticamente. Marque o imóvel no mapa.");
        return;
      }

      setMostrarMapaLocalizacao(false);
      setCoordenadaLocalizacao(null);
      if (resultado.localizacao_precisao === "osm_pedestre_aproximado") {
        toast.warning("Imóvel publicado com localização aproximada.", {
          description:
            "O anúncio mostrará que o tempo de caminhada é uma estimativa pelo trecho da rua.",
        });
      } else if (resultado.localizacao_precisao === "ponto_confirmado_proprietario") {
        toast.success("Imóvel publicado com a localização confirmada no mapa.");
      } else if (!resultado.localizacao_precisao && !isInquilino) {
        toast.warning(
          "Imóvel publicado, mas a localização não foi encontrada para calcular a caminhada.",
        );
      } else {
        toast.success("Imóvel publicado no mural!");
      }
      navigate({ to: "/imoveis/$id", params: { id: resultado.id } });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao publicar o imóvel.");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <div className="min-h-screen">
      <SiteHeader />
      <main className="mx-auto max-w-3xl px-6 py-12 md:py-16">
        <h1 className="animate-reveal font-display text-5xl uppercase leading-[0.9] md:text-6xl">
          {isInquilino ? (
            <>
              Divulgue um quarto <span className="text-primary">compartilhado</span>
            </>
          ) : (
            <>
              Coloque sua vaga <span className="text-primary">no mural</span>
            </>
          )}
        </h1>
        <p className="mt-4 max-w-[55ch] text-secondary/70">
          {isInquilino
            ? "Anuncie uma vaga no imóvel onde você já mora. O endereço e as fotos são herdados do anúncio original, e o proprietário precisa ter autorizado divulgações."
            : "Preencha os dados do imóvel. Depois de publicado, estudantes podem enviar solicitações e falar com você pelo WhatsApp."}
        </p>

        {perfil.isLoading ? (
          <p className="mt-10 border-t-4 border-primary bg-card p-8 text-sm text-muted-foreground">
            Carregando seu perfil...
          </p>
        ) : perfil.isError || !perfil.data ? (
          <div className="mt-10 border-t-4 border-destructive bg-card p-8">
            <p className="font-display text-2xl uppercase">Não foi possível carregar seu perfil</p>
            <p className="mt-2 text-sm text-secondary/70">
              Tente novamente antes de publicar o imóvel.
            </p>
            <Button
              type="button"
              variant="outline"
              className="mt-4"
              onClick={() => void perfil.refetch()}
            >
              Tentar novamente
            </Button>
          </div>
        ) : (
          <form
            onSubmit={submit}
            className="mt-10 animate-pin space-y-6 border-t-4 border-primary bg-card p-8 shadow-xl"
          >
            <div className="border-l-4 border-primary bg-background p-4">
              <p className="font-mono text-[10px] uppercase text-secondary/50">
                Título padronizado
              </p>
              <p className="mt-1 font-display text-xl uppercase">
                {gerarTituloImovel(tipo, bairroAnuncio, complementoTitulo)}
              </p>
            </div>
            <Campo
              id="complemento-titulo"
              label="Título do Imóvel (opcional)"
              value={complementoTitulo}
              onChange={setComplementoTitulo}
              placeholder="Ex.: Casa ampla"
            />

            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              {isInquilino ? (
                <div>
                  <label
                    htmlFor="imovel-pai"
                    className="mb-1 block font-mono text-[10px] uppercase text-secondary/50"
                  >
                    Imóvel onde você mora
                  </label>
                  <select
                    id="imovel-pai"
                    value={imovelPaiId}
                    onChange={(e) => setImovelPaiId(e.target.value)}
                    disabled={moradiasAutorizadas.isLoading || !moradiasAutorizadas.data?.length}
                    className="w-full border border-input bg-transparent px-3 py-2.5 text-sm focus:border-primary focus:outline-none"
                    required
                  >
                    <option value="">Selecione um imóvel autorizado</option>
                    {(moradiasAutorizadas.data ?? []).map((imovel) => (
                      <option key={imovel.id} value={imovel.id}>
                        {imovel.titulo} · {imovel.bairro}
                      </option>
                    ))}
                  </select>
                  {moradiasAutorizadas.isLoading ? (
                    <p className="mt-1 text-xs text-muted-foreground">
                      Verificando suas moradias...
                    </p>
                  ) : moradiasAutorizadas.isError ? (
                    <p className="mt-1 text-xs text-destructive">
                      Não foi possível verificar as autorizações. Tente novamente.
                    </p>
                  ) : !moradiasAutorizadas.data?.length ? (
                    <p className="mt-1 text-xs text-muted-foreground">
                      Nenhum imóvel ativo com autorização para anúncios de moradores.
                    </p>
                  ) : null}
                </div>
              ) : (
                <div>
                  <label
                    htmlFor="tipo"
                    className="mb-1 block font-mono text-[10px] uppercase text-secondary/50"
                  >
                    Tipo de moradia
                  </label>
                  <select
                    id="tipo"
                    value={tipo}
                    onChange={(e) => setTipo(e.target.value as typeof tipo)}
                    className="w-full border border-input bg-transparent px-3 py-2.5 text-sm focus:border-primary focus:outline-none"
                  >
                    <option value="quarto">Quarto individual</option>
                    <option value="quarto_compartilhado" disabled>
                      Quarto compartilhado (somente inquilino autorizado)
                    </option>
                    <option value="casa">Casa</option>
                    <option value="kitnet">Kitnet</option>
                    <option value="apartamento">Apartamento</option>
                  </select>
                </div>
              )}
              {!isInquilino && (
                <div>
                  <label
                    htmlFor="bairro"
                    className="mb-1 block font-mono text-[10px] uppercase text-secondary/50"
                  >
                    Bairro
                  </label>
                  <select
                    id="bairro"
                    value={bairro}
                    onChange={(e) => {
                      setBairro(e.target.value);
                      setMostrarMapaLocalizacao(false);
                      setCoordenadaLocalizacao(null);
                    }}
                    className="w-full border border-input bg-transparent px-3 py-2.5 text-sm focus:border-primary focus:outline-none"
                  >
                    {BAIRROS_QUIXADA.map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
              <Campo
                id="preco"
                label={isInquilino ? "Preço mensal da vaga (R$)" : "Preço mensal (R$)"}
                required
                value={preco}
                onChange={setPreco}
                placeholder="550"
                inputMode="decimal"
              />
              {!isInquilino && (
                <Campo
                  id="quartos"
                  label="Quartos"
                  required
                  value={quartos}
                  onChange={setQuartos}
                  placeholder="3"
                  inputMode="numeric"
                />
              )}
              {!isInquilino && (
                <p className="col-span-1 self-end pb-2 font-mono text-[10px] uppercase text-secondary/50 sm:col-span-1">
                  Sugestão para {Math.max(1, Number(quartos) || 1)} pessoa(s)
                </p>
              )}
            </div>

            {isInquilino ? (
              <div className="border border-border p-3 text-sm text-muted-foreground">
                Localização e fotos serão herdadas de{" "}
                <strong>{imovelPai?.titulo ?? "seu imóvel"}</strong>
                {imovelPai ? `, em ${imovelPai.endereco}, ${imovelPai.bairro}.` : "."}
              </div>
            ) : (
              <div className="space-y-4">
                <Campo
                  id="endereco"
                  label="Endereço (rua e número)"
                  required
                  value={endereco}
                  onChange={(value) => {
                    setEndereco(value);
                    setMostrarMapaLocalizacao(false);
                    setCoordenadaLocalizacao(null);
                  }}
                  placeholder="Ex.: Rua Basílio Emiliano Pinto, 1290"
                />
                <fieldset className="space-y-3 border border-border p-4">
                  <legend className="px-1 font-mono text-[10px] uppercase text-secondary/50">
                    Localização e caminhada
                  </legend>
                  <label className="flex cursor-pointer items-start gap-3 text-sm">
                    <input
                      type="radio"
                      name="localizacao-modo"
                      value="mapa"
                      checked={localizacaoModo === "mapa"}
                      onChange={() => {
                        setLocalizacaoModo("mapa");
                        setMostrarMapaLocalizacao(false);
                        setCoordenadaLocalizacao(null);
                      }}
                      className="mt-1 accent-primary"
                    />
                    <span>
                      <strong>Apontar no mapa se necessário</strong>
                      <span className="mt-1 block text-muted-foreground">
                        O sistema tenta localizar o endereço. Se não confirmar o número, o mapa
                        aparece antes de publicar para você escolher o ponto.
                      </span>
                    </span>
                  </label>
                  <label className="flex cursor-pointer items-start gap-3 text-sm">
                    <input
                      type="radio"
                      name="localizacao-modo"
                      value="aproximada"
                      checked={localizacaoModo === "aproximada"}
                      onChange={() => {
                        setLocalizacaoModo("aproximada");
                        setMostrarMapaLocalizacao(false);
                        setCoordenadaLocalizacao(null);
                      }}
                      className="mt-1 accent-primary"
                    />
                    <span>
                      <strong>Usar aproximação quando disponível</strong>
                      <span className="mt-1 block text-muted-foreground">
                        Se o mapa não conhecer o número, pode usar o trecho da rua no bairro. O
                        anúncio destacará que o tempo é aproximado. Se não houver um trecho
                        confiável, a caminhada ficará indisponível.
                      </span>
                    </span>
                  </label>
                  {mostrarMapaLocalizacao && (
                    <div className="space-y-3 border-t border-border pt-4">
                      <p className="text-sm font-semibold text-primary">
                        Para publicar com localização confirmada, clique no ponto exato do imóvel.
                      </p>
                      <LocalizacaoMapa
                        centroInicial={centroMapaLocalizacao}
                        onSelecionar={setCoordenadaLocalizacao}
                      />
                      {coordenadaLocalizacao && (
                        <p className="font-mono text-xs text-muted-foreground">
                          Ponto selecionado: {coordenadaLocalizacao.latitude.toFixed(5)},{" "}
                          {coordenadaLocalizacao.longitude.toFixed(5)}
                        </p>
                      )}
                    </div>
                  )}
                </fieldset>
              </div>
            )}

            {!isInquilino && (
              <Campo
                id="proximidade"
                label="Perto de quê? (opcional)"
                value={proximidade}
                onChange={setProximidade}
                placeholder="Ex.: 400m do campus da UFC"
              />
            )}

            <div>
              <label
                htmlFor="descricao"
                className="mb-1 block font-mono text-[10px] uppercase text-secondary/50"
              >
                <span className="text-orange-600 dark:text-orange-400">Descrição (opcional)</span>
              </label>
              <textarea
                id="descricao"
                rows={4}
                value={descricao}
                onChange={(e) => setDescricao(e.target.value)}
                placeholder="Conte como é a casa, o ambiente, regras..."
                className="w-full border border-input bg-transparent p-3 text-sm focus:border-primary focus:outline-none"
              />
            </div>

            <Campo
              id="comodidades"
              label="Comodidades (opcional, separadas por vírgula)"
              value={comodidades}
              onChange={setComodidades}
              placeholder="Wifi, Ar-condicionado, Lavanderia, Garagem, Água ou Energia inclusa"
            />

            {!isInquilino && (
              <FotosImovel
                files={fotosArquivos}
                onChange={(arquivos) => {
                  setFotosArquivos(arquivos);
                  setFotosEnviadas(null);
                }}
                disabled={salvando}
              />
            )}

            {!isInquilino && (
              <fieldset className="space-y-3 border border-border p-4">
                <legend className="px-1 font-mono text-[10px] uppercase text-secondary/50">
                  Opções do anúncio
                </legend>
                <Toggle
                  checked={aceita}
                  onChange={setAceita}
                  titulo="Anúncio aberto para solicitações"
                  texto="Você pode fechar e reabrir quando quiser."
                />
                <Toggle
                  checked={recrutar}
                  onChange={setRecrutar}
                  titulo="Permitir que os moradores procurem novas pessoas"
                  texto="Quem já mora aqui pode publicar “procuramos mais alguém” no anúncio."
                />
              </fieldset>
            )}

            {!isInquilino && (
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <Campo
                  id="whats-grupo"
                  label="Link do grupo de WhatsApp (opcional)"
                  value={whatsGrupo}
                  onChange={setWhatsGrupo}
                  placeholder="https://chat.whatsapp.com/..."
                />
                <Campo
                  id="contato"
                  label="Seu WhatsApp para contato (opcional)"
                  value={contato}
                  onChange={setContato}
                  placeholder="(88) 9 9999-9999"
                  inputMode="numeric"
                />
              </div>
            )}
            {!isInquilino && (
              <p className="-mt-3 font-mono text-[10px] uppercase text-secondary/40">
                Após o aceite, o link de grupo informado ou seu contato será liberado. Para pedidos
                em grupo sem link, o líder poderá falar com você pelo WhatsApp e combinar a criação
                manual. Seu número não aparece publicamente.
              </p>
            )}

            <Button
              type="submit"
              disabled={
                salvando ||
                (mostrarMapaLocalizacao && !coordenadaLocalizacao) ||
                (isInquilino &&
                  (!imovelPaiId || moradiasAutorizadas.isLoading || moradiasAutorizadas.isError))
              }
              className="h-auto w-full bg-primary py-4 font-bold uppercase tracking-widest text-primary-foreground transition-all hover:brightness-110 disabled:opacity-50"
            >
              {salvando
                ? "Verificando localização e publicando..."
                : mostrarMapaLocalizacao
                  ? "Confirmar localização e publicar"
                  : "Publicar Imóvel Agora"}
            </Button>
          </form>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}

function Campo({
  id,
  label,
  value,
  onChange,
  required,
  placeholder,
  inputMode,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  required?: boolean;
  placeholder?: string;
  inputMode?: "text" | "decimal" | "numeric";
}) {
  const opcional = label.toLowerCase().includes("(opcional)");
  return (
    <div>
      <label
        htmlFor={id}
        className={`mb-1 block font-mono text-[10px] uppercase ${
          opcional ? "text-orange-600 dark:text-orange-400" : "text-secondary/50"
        }`}
      >
        {label}
      </label>
      <input
        id={id}
        value={value}
        required={required}
        placeholder={placeholder}
        inputMode={inputMode}
        onChange={(e) => onChange(e.target.value)}
        className="w-full border border-input bg-transparent px-3 py-2.5 text-sm focus:border-primary focus:outline-none"
      />
    </div>
  );
}

function Toggle({
  checked,
  onChange,
  titulo,
  texto,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  titulo: string;
  texto: string;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-3">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-1 size-4 accent-primary"
      />
      <span>
        <span className="block text-sm font-medium">{titulo}</span>
        <span className="block text-xs text-secondary/60">{texto}</span>
      </span>
    </label>
  );
}
