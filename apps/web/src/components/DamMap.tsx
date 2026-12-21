import { useEffect, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import type { Locale } from "../i18n";
import type { ReservoirRecord } from "../types";

interface DamMapProps {
  dams: ReservoirRecord[];
  locale: Locale;
  selectedDamId: string | null;
  onSelectDam: (damId: string | null) => void;
}

const RASTER_DARK_STYLE: maplibregl.StyleSpecification = {
  version: 8,
  sources: {
    "carto-dark": {
      type: "raster",
      tiles: [
        "https://a.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}@2x.png",
        "https://b.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}@2x.png",
        "https://c.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}@2x.png",
        "https://d.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}@2x.png",
      ],
      tileSize: 256,
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>',
      maxzoom: 19,
    },
  },
  layers: [
    {
      id: "carto-dark-layer",
      type: "raster",
      source: "carto-dark",
      minzoom: 0,
      maxzoom: 19,
    },
  ],
};

function fillLevel(ratio: number): "low" | "mid" | "high" {
  const pct = ratio * 100;
  if (pct < 25) return "low";
  if (pct < 45) return "mid";
  return "high";
}

function markerSize(capacityM3: number): number {
  const mm3 = capacityM3 / 1e6;
  return Math.max(14, Math.min(34, 12 + Math.sqrt(mm3) * 0.9));
}

export function DamMap({ dams, locale, selectedDamId, onSelectDam }: DamMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markersRef = useRef<maplibregl.Marker[]>([]);
  const [webglError, setWebglError] = useState(false);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    try {
      const map = new maplibregl.Map({
        container: containerRef.current,
        style: RASTER_DARK_STYLE,
        center: [9.45, 36.55],
        zoom: 7.2,
        attributionControl: { compact: true },
      });
      map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
      mapRef.current = map;
      return () => {
        markersRef.current.forEach((m) => m.remove());
        markersRef.current = [];
        map.remove();
        mapRef.current = null;
      };
    } catch {
      setWebglError(true);
    }
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];

    for (const dam of dams) {
      const el = document.createElement("button");
      const size = markerSize(dam.capacity_m3);
      const level = fillLevel(dam.fill_ratio);
      const isSelected = dam.reservoir_id === selectedDamId;
      const name = locale === "ar" ? dam.reservoir_name_ar : dam.reservoir_name;
      const pct = (dam.fill_ratio * 100).toFixed(1);

      el.type = "button";
      el.className = `dam-marker ${level}${isSelected ? " selected" : ""}`;
      el.style.width = `${size}px`;
      el.style.height = `${size}px`;
      el.title = `${name} — ${pct}% (${(dam.current_volume_m3 / 1e6).toFixed(1)} Mm³)`;
      el.setAttribute("aria-label", el.title);

      el.addEventListener("click", (e) => {
        e.stopPropagation();
        onSelectDam(isSelected ? null : dam.reservoir_id);
      });

      const marker = new maplibregl.Marker({ element: el })
        .setLngLat([dam.lon, dam.lat])
        .addTo(map);
      markersRef.current.push(marker);
    }

    if (dams.length > 0 && !selectedDamId) {
      const lons = dams.map((d) => d.lon);
      const lats = dams.map((d) => d.lat);
      const bounds = new maplibregl.LngLatBounds(
        [Math.min(...lons), Math.min(...lats)],
        [Math.max(...lons), Math.max(...lats)]
      );
      map.fitBounds(bounds, { padding: 56, maxZoom: 8.2, duration: 0 });
    }
  }, [dams, locale, selectedDamId, onSelectDam]);

  if (webglError) {
    return (
      <div className="map-fallback" role="note">
        Interactive map unavailable (WebGL disabled in this browser).
      </div>
    );
  }

  return <div ref={containerRef} className="dam-map" aria-label="Tunisia reservoir map" />;
}
