import { describe, expect, test } from "bun:test";
import {
  consultaEndereco,
  coordenadaEndereco,
  coordenadaGoogle,
  coordenadaTrechoRua,
  minutosCaminhada,
} from "../src/lib/transporte";

describe("caminhada até o Ônibus da UFC", () => {
  test("900 metros levam 12 minutos a 80 m/min, não um minuto de carro", () => {
    expect(minutosCaminhada(900)).toBe(12);
  });
  test("400 metros levam cinco minutos", () => {
    expect(minutosCaminhada(400)).toBe(5);
  });
  test("arredonda para cima a fração de minuto", () => {
    expect(minutosCaminhada(401)).toBe(6);
  });
  test("distância inválida não vira zero minutos", () => {
    expect(minutosCaminhada(-1)).toBeNull();
    expect(minutosCaminhada(NaN)).toBeNull();
  });
  test("consulta inclui rua, número e bairro do imóvel", () => {
    expect(consultaEndereco("Rua José de Queiroz Pessoa, 2036", "Planalto Universitário")).toBe(
      "Rua José de Queiroz Pessoa, 2036, Planalto Universitário, Quixadá, Ceará, Brasil",
    );
  });
  test("trecho de rua sem número não é a localização exata da casa", () => {
    expect(
      coordenadaEndereco(
        [
          {
            lat: "-4.9685587",
            lon: "-39.0236267",
            address: { town: "Quixadá", road: "Rua José de Queiroz Pessoa" },
          },
        ],
        "Rua José de Queiroz Pessoa, 2036",
      ),
    ).toBeNull();
  });
  test("aceita ponto aproximado apenas para a rua e bairro correspondentes", () => {
    const rows = [
      {
        lat: "-4.9677970",
        lon: "-39.0273881",
        address: {
          town: "Quixadá",
          suburb: "Planalto Universitário",
          road: "Rua José de Queiroz Pessoa",
        },
      },
      {
        lat: "-4.9685587",
        lon: "-39.0236267",
        address: {
          town: "Quixadá",
          suburb: "Planalto Universitário",
          road: "Rua José de Queiroz Pessoa",
        },
      },
      {
        lat: "-4.9685590",
        lon: "-39.0195838",
        address: { town: "Quixadá", suburb: "Herval", road: "Rua José de Queiroz Pessoa" },
      },
    ];
    expect(
      coordenadaTrechoRua(rows, "Rua José de Queiroz Pessoa, 2036", "Planalto Universitário"),
    ).toEqual({ lat: -4.967797, lon: -39.0273881 });
    expect(coordenadaTrechoRua(rows, "Rua José de Queiroz Pessoa, 2036", "Centro")).toBeNull();
    expect(
      coordenadaTrechoRua(rows, "Rua Basílio Emiliano Pinto, 2036", "Planalto Universitário"),
    ).toBeNull();
  });
  test("não aceita trecho que o mapa já associou a outro número", () => {
    expect(
      coordenadaTrechoRua(
        [
          {
            lat: "-4.9685587",
            lon: "-39.0236267",
            address: {
              town: "Quixadá",
              suburb: "Planalto Universitário",
              road: "Rua José de Queiroz Pessoa",
              house_number: "100",
            },
          },
        ],
        "Rua José de Queiroz Pessoa, 2036",
        "Planalto Universitário",
      ),
    ).toBeNull();
  });
  test("aceita apenas correspondência única com o número solicitado", () => {
    const row = {
      lat: "-4.9685587",
      lon: "-39.0236267",
      address: {
        town: "Quixadá",
        road: "Rua José de Queiroz Pessoa",
        house_number: "2036",
      },
    };
    expect(coordenadaEndereco([row], "Rua José de Queiroz Pessoa, 2036")).toEqual({
      lat: -4.9685587,
      lon: -39.0236267,
    });
    expect(coordenadaEndereco([row, row], "Rua José de Queiroz Pessoa, 2036")).toBeNull();
    expect(
      coordenadaEndereco(
        [{ ...row, address: { ...row.address, road: "Rua Basílio Emiliano Pinto" } }],
        "Rua José de Queiroz Pessoa, 2036",
      ),
    ).toBeNull();
  });
  test("Google exige número correspondente, precisão confiável e coordenada em Quixadá", () => {
    const response = {
      status: "OK",
      results: [
        {
          geometry: { location: { lat: -4.9705, lng: -39.0201 }, location_type: "ROOFTOP" },
          address_components: [
            { long_name: "2268", types: ["street_number"] },
            { long_name: "Rua José de Queiroz Pessoa", types: ["route"] },
          ],
        },
      ],
    };
    expect(coordenadaGoogle(response, "Rua José de Queiroz Pessoa, 2268")).toEqual({
      lat: -4.9705,
      lon: -39.0201,
    });
    expect(coordenadaGoogle(response, "Rua José de Queiroz Pessoa, 100")).toBeNull();
    expect(
      coordenadaGoogle(
        {
          ...response,
          results: [
            {
              ...response.results[0],
              geometry: {
                location: { lat: -4.9705, lng: -39.0201 },
                location_type: "GEOMETRIC_CENTER",
              },
            },
          ],
        },
        "Rua José de Queiroz Pessoa, 2268",
      ),
    ).toBeNull();
    expect(
      coordenadaGoogle(
        {
          ...response,
          results: [
            {
              ...response.results[0],
              geometry: { location: { lat: -5.2, lng: -39.0201 }, location_type: "ROOFTOP" },
            },
          ],
        },
        "Rua José de Queiroz Pessoa, 2268",
      ),
    ).toBeNull();
  });
});
