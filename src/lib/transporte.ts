export type Coord = { lat: number; lon: number };

export function coordenadaQuixadaValida(c: Coord): boolean {
  return (
    coordenadaValida(c) && c.lat >= -5.1 && c.lat <= -4.85 && c.lon >= -39.15 && c.lon <= -38.9
  );
}

export function coordenadaValida(c: Coord): boolean {
  return (
    Number.isFinite(c.lat) &&
    Number.isFinite(c.lon) &&
    Math.abs(c.lat) <= 90 &&
    Math.abs(c.lon) <= 180
  );
}

export function minutosCaminhada(metros: number): number | null {
  if (!Number.isFinite(metros) || metros < 0) return null;
  return Math.max(1, Math.ceil(metros / 80));
}

export function consultaEndereco(endereco: string, bairro: string): string {
  return `${endereco.trim()}, ${bairro.trim()}, Quixadá, Ceará, Brasil`;
}

type ResultadoGeocode = {
  lat: string;
  lon: string;
  address?: {
    house_number?: string;
    road?: string;
    neighbourhood?: string;
    suburb?: string;
    city?: string;
    town?: string;
  };
};

function logradouroNormalizado(valor: string): string {
  return valor
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/^(rua|r\.?|avenida|av\.?|travessa|tv\.?)\s+/, "")
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Nunca trata o centro de um trecho de rua como o número exato da casa. */
export function coordenadaEndereco(rows: ResultadoGeocode[], endereco: string): Coord | null {
  const numero = endereco.match(/,\s*(\d+)\b/)?.[1];
  const logradouro = endereco.split(",")[0]?.trim();
  if (!numero) return null;
  if (!logradouro) return null;
  const exatos = rows.filter(
    (r) =>
      typeof r === "object" &&
      r !== null &&
      typeof r.address === "object" &&
      r.address !== null &&
      r.address?.house_number === numero &&
      typeof r.address.road === "string" &&
      logradouroNormalizado(r.address.road) === logradouroNormalizado(logradouro) &&
      (r.address.city ?? r.address.town)
        ?.normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase() === "quixada",
  );
  if (exatos.length !== 1) return null;
  const row = exatos[0];
  if (!row) return null;
  const coord = { lat: Number(row.lat), lon: Number(row.lon) };
  return coordenadaQuixadaValida(coord) ? coord : null;
}

function textoNormalizado(valor: string): string {
  return valor
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Returns a road-level location only when both street and neighborhood match. */
export function coordenadaTrechoRua(
  rows: ResultadoGeocode[],
  endereco: string,
  bairro: string,
): Coord | null {
  const logradouro = endereco.split(",")[0]?.trim();
  if (!logradouro || !bairro.trim()) return null;

  const resultado = rows.find((row) => {
    if (typeof row !== "object" || row === null || typeof row.address !== "object") return false;
    const address = row.address;
    const bairroResultado = address?.suburb ?? address?.neighbourhood;
    return (
      !address?.house_number &&
      typeof address?.road === "string" &&
      logradouroNormalizado(address.road) === logradouroNormalizado(logradouro) &&
      typeof bairroResultado === "string" &&
      textoNormalizado(bairroResultado) === textoNormalizado(bairro) &&
      (address.city ?? address.town)
        ?.normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase() === "quixada"
    );
  });
  if (!resultado) return null;

  const coord = { lat: Number(resultado.lat), lon: Number(resultado.lon) };
  return coordenadaQuixadaValida(coord) ? coord : null;
}

type GoogleResultado = {
  partial_match?: boolean;
  geometry?: {
    location?: { lat?: number; lng?: number };
    location_type?: string;
  };
  address_components?: { long_name?: string; types?: string[] }[];
};

export function coordenadaGoogle(response: unknown, endereco: string): Coord | null {
  if (
    !response ||
    typeof response !== "object" ||
    !("status" in response) ||
    !("results" in response)
  ) {
    return null;
  }
  const dados = response as { status?: unknown; results?: unknown };
  if (dados.status !== "OK" || !Array.isArray(dados.results)) return null;
  const numero = endereco.match(/,\s*(\d+)\b/)?.[1];
  const logradouro = endereco.split(",")[0]?.trim();
  if (!numero) return null;
  if (!logradouro) return null;

  const candidatos = (dados.results as unknown[])
    .filter(
      (resultado): resultado is GoogleResultado =>
        typeof resultado === "object" && resultado !== null,
    )
    .filter((resultado) => {
      if (resultado.partial_match) return false;
      const tipoLocalizacao = resultado.geometry?.location_type;
      if (tipoLocalizacao !== "ROOFTOP" && tipoLocalizacao !== "RANGE_INTERPOLATED") return false;
      const componentes = Array.isArray(resultado.address_components)
        ? resultado.address_components
        : [];
      const numeroResultado = componentes.find(
        (componente) =>
          typeof componente === "object" &&
          componente !== null &&
          Array.isArray(componente.types) &&
          componente.types.includes("street_number"),
      )?.long_name;
      const ruaResultado = componentes.find(
        (componente) =>
          typeof componente === "object" &&
          componente !== null &&
          Array.isArray(componente.types) &&
          componente.types.includes("route"),
      )?.long_name;
      const localizacao = resultado.geometry?.location;
      return (
        numeroResultado === numero &&
        typeof ruaResultado === "string" &&
        logradouroNormalizado(ruaResultado) === logradouroNormalizado(logradouro) &&
        typeof localizacao?.lat === "number" &&
        typeof localizacao.lng === "number" &&
        coordenadaQuixadaValida({ lat: localizacao.lat, lon: localizacao.lng })
      );
    });
  if (candidatos.length !== 1) return null;

  const localizacao = candidatos[0]?.geometry?.location;
  if (typeof localizacao?.lat !== "number" || typeof localizacao.lng !== "number") return null;
  return { lat: localizacao.lat, lon: localizacao.lng };
}
