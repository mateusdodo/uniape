/** Geocodificação privada e rotas pedestres OpenStreetMap. */
import {
  consultaEndereco,
  coordenadaEndereco,
  coordenadaGoogle,
  coordenadaQuixadaValida,
  coordenadaTrechoRua,
  minutosCaminhada,
} from "./transporte";
import type { Coord } from "./transporte";
export type { Coord } from "./transporte";

const NOMINATIM = "https://nominatim.openstreetmap.org/search";
const OSRM_FOOT = "https://routing.openstreetmap.de/routed-foot/route/v1/foot";

export type Geocodificacao = {
  coordenada: Coord;
  aproximada: boolean;
};

export type Parada = {
  id: string;
  nome: string;
  endereco: string;
  sentido: "ida" | "volta";
  latitude: number;
  longitude: number;
};
export type ResultadoTransporte = {
  latitude: number | null;
  longitude: number | null;
  parada_ida_nome: string | null;
  parada_ida_minutos: number | null;
  parada_volta_nome: string | null;
  parada_volta_minutos: number | null;
  transporte_fonte: "osm_pedestre" | "google_osm_pedestre" | null;
};

async function obterJson(url: string): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: { "User-Agent": "UniApe/1.0 (moradia em Quixada)", Accept: "application/json" },
    });
    if (!response.ok) return null;
    return await response.json();
  } catch {
    console.warn("Falha ao consultar serviço de geocodificação/rota.");
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function geocodificar(
  endereco: string,
  bairro: string,
): Promise<Geocodificacao | null> {
  const googleKey = process.env["GOOGLE_MAPS_API_KEY"];
  if (googleKey) {
    const params = new URLSearchParams({
      address: `${endereco.trim()}, ${bairro.trim()}, Quixadá - CE, Brasil`,
      region: "br",
      key: googleKey,
    });
    const respostaGoogle = await obterJson(
      `https://maps.googleapis.com/maps/api/geocode/json?${params}`,
    );
    const coordenada = coordenadaGoogle(respostaGoogle, endereco);
    if (coordenada) return { coordenada, aproximada: false };
    const status =
      typeof respostaGoogle === "object" &&
      respostaGoogle !== null &&
      "status" in respostaGoogle &&
      typeof respostaGoogle.status === "string"
        ? respostaGoogle.status
        : "resposta inválida";
    console.warn(`Google Geocoding não confirmou o endereço (${status}); tentando OpenStreetMap.`);
  }

  return geocodificarOpenStreetMap(endereco, bairro);
}

async function geocodificarOpenStreetMap(
  endereco: string,
  bairro: string,
): Promise<Geocodificacao | null> {
  const params = new URLSearchParams({
    format: "json",
    limit: "5",
    countrycodes: "br",
    addressdetails: "1",
    q: consultaEndereco(endereco, bairro),
  });
  const rows = await obterJson(`${NOMINATIM}?${params}`);
  if (!Array.isArray(rows)) return null;
  const coordenadaExata = coordenadaEndereco(rows, endereco);
  if (coordenadaExata) return { coordenada: coordenadaExata, aproximada: false };

  const coordenadaAproximada = coordenadaTrechoRua(rows, endereco, bairro);
  if (coordenadaAproximada) {
    console.warn("OpenStreetMap confirmou apenas o trecho da rua; a rota será aproximada.");
    return { coordenada: coordenadaAproximada, aproximada: true };
  }
  console.warn("OpenStreetMap não encontrou a rua no bairro informado.");
  return null;
}

export async function calcularParadas(
  imovel: Coord,
  paradas: Parada[],
): Promise<Omit<ResultadoTransporte, "latitude" | "longitude">> {
  if (!coordenadaQuixadaValida(imovel)) throw new Error("Coordenadas do imóvel inválidas.");
  const validas = paradas.filter((p) =>
    coordenadaQuixadaValida({ lat: Number(p.latitude), lon: Number(p.longitude) }),
  );
  if (validas.length > 32) throw new Error("Limite de 32 paradas por cálculo.");
  const medidos: { parada: Parada; minutos: number }[] = [];
  // No máximo duas chamadas simultâneas; cada parada consultada uma vez.
  for (let i = 0; i < validas.length; i += 2) {
    const lote = await Promise.all(
      validas.slice(i, i + 2).map(async (parada) => {
        const ponto = { lat: Number(parada.latitude), lon: Number(parada.longitude) };
        const [origem, destino] = parada.sentido === "ida" ? [imovel, ponto] : [ponto, imovel];
        const json = (await obterJson(
          `${OSRM_FOOT}/${origem.lon},${origem.lat};${destino.lon},${destino.lat}?overview=false`,
        )) as {
          code?: string;
          routes?: { distance?: number }[];
          waypoints?: { distance?: number }[];
        } | null;
        const metros = json?.routes?.[0]?.distance;
        const rotaValida =
          json?.code === "Ok" &&
          json.waypoints?.length === 2 &&
          json.waypoints.every((p) => typeof p.distance === "number" && p.distance <= 100);
        const minutos = rotaValida && typeof metros === "number" ? minutosCaminhada(metros) : null;
        return minutos === null ? null : { parada, minutos };
      }),
    );
    medidos.push(
      ...lote.filter((medido): medido is { parada: Parada; minutos: number } => medido !== null),
    );
  }
  const melhor = (sentido: "ida" | "volta") =>
    medidos.filter((m) => m.parada.sentido === sentido).sort((a, b) => a.minutos - b.minutos)[0];
  const ida = melhor("ida"),
    volta = melhor("volta");
  return {
    parada_ida_nome: ida ? `${ida.parada.nome} — ${ida.parada.endereco}` : null,
    parada_ida_minutos: ida?.minutos ?? null,
    parada_volta_nome: volta ? `${volta.parada.nome} — ${volta.parada.endereco}` : null,
    parada_volta_minutos: volta?.minutos ?? null,
    transporte_fonte: !ida && !volta ? null : "osm_pedestre",
  };
}
