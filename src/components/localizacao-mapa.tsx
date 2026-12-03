import { useEffect, useRef, useState } from "react";
import "leaflet/dist/leaflet.css";
import type { CircleMarker, Map as LeafletMap } from "leaflet";

export type CoordenadaMapa = {
  latitude: number;
  longitude: number;
};

type Props = {
  centroInicial: CoordenadaMapa | null;
  onSelecionar: (coordenada: CoordenadaMapa) => void;
};

const CENTRO_QUIXADA: CoordenadaMapa = { latitude: -4.971, longitude: -39.017 };

export function LocalizacaoMapa({ centroInicial, onSelecionar }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const selecaoRef = useRef(onSelecionar);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState(false);

  useEffect(() => {
    selecaoRef.current = onSelecionar;
  }, [onSelecionar]);

  const latitudeInicial = centroInicial?.latitude ?? CENTRO_QUIXADA.latitude;
  const longitudeInicial = centroInicial?.longitude ?? CENTRO_QUIXADA.longitude;

  useEffect(() => {
    let ativo = true;
    let mapa: LeafletMap | undefined;

    void import("leaflet")
      .then((L) => {
        if (!ativo || !containerRef.current) return;

        const centro: [number, number] = [latitudeInicial, longitudeInicial];
        mapa = L.map(containerRef.current, {
          maxBounds: L.latLngBounds(L.latLng(-5.1, -39.15), L.latLng(-4.85, -38.9)),
          maxBoundsViscosity: 1,
          minZoom: 12,
          scrollWheelZoom: false,
        }).setView(centro, 17);
        L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
          attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
          maxZoom: 19,
        }).addTo(mapa);

        const marcador: CircleMarker = L.circleMarker(centro, {
          radius: 9,
          color: "#c2410c",
          weight: 3,
          fillColor: "#f97316",
          fillOpacity: 0.9,
        }).addTo(mapa);
        mapa.on("click", (evento) => {
          marcador.setLatLng(evento.latlng);
          selecaoRef.current({
            latitude: evento.latlng.lat,
            longitude: evento.latlng.lng,
          });
        });
        setCarregando(false);
      })
      .catch((cause: unknown) => {
        console.error("Não foi possível carregar o mapa de localização.", cause);
        if (ativo) {
          setErro(true);
          setCarregando(false);
        }
      });

    return () => {
      ativo = false;
      mapa?.remove();
    };
  }, [latitudeInicial, longitudeInicial]);

  return (
    <div>
      <div
        ref={containerRef}
        className="relative z-0 h-80 w-full overflow-hidden border border-border bg-muted"
        aria-label="Mapa para confirmar a localização do imóvel"
      />
      {carregando && <p className="mt-2 text-sm text-muted-foreground">Carregando mapa...</p>}
      {erro && (
        <p role="alert" className="mt-2 text-sm text-destructive">
          Não foi possível carregar o mapa. Tente novamente ou atualize a página.
        </p>
      )}
    </div>
  );
}
