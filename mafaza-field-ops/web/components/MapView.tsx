'use client';
import { useEffect, useRef } from 'react';
import 'leaflet/dist/leaflet.css';
import 'leaflet-draw/dist/leaflet.draw.css';
import type * as Leaflet from 'leaflet';

export interface MapMarker { id: string; lat: number; lng: number; color?: string; label?: string; lines?: [string, string][]; radius?: number; onClick?: () => void; ring?: string }
export interface MapShape { geojson?: GeoJSON.Geometry | null; circle?: { lat: number; lng: number; radius: number }; color?: string; label?: string; dashed?: boolean }
export interface MapLine { points: [number, number][]; color?: string; dashed?: boolean }

interface Props {
  markers?: MapMarker[]; shapes?: MapShape[]; lines?: MapLine[];
  center?: [number, number]; zoom?: number; height?: number | string;
  fitKey?: string; onClick?: (lat: number, lng: number) => void;
  draw?: { onPolygon: (g: GeoJSON.Polygon) => void } | null;
  focus?: { lat: number; lng: number; zoom?: number } | null;
}

/** Popup built from DOM text nodes (never innerHTML) so data from the database cannot inject markup. */
function popupNode(title: string | undefined, lines: [string, string][] = []) {
  const d = document.createElement('div');
  d.style.minWidth = '180px';
  if (title) { const b = document.createElement('div'); b.style.fontWeight = '600'; b.style.marginBottom = '4px'; b.textContent = title; d.appendChild(b); }
  for (const [k, v] of lines) {
    const r = document.createElement('div'); r.style.fontSize = '12px';
    const s = document.createElement('span'); s.style.color = '#64748b'; s.textContent = `${k}: `;
    const val = document.createElement('span'); val.textContent = v;
    r.append(s, val); d.appendChild(r);
  }
  return d;
}

export default function MapView({ markers = [], shapes = [], lines = [], center = [30.0444, 31.2357], zoom = 11, height = 520, fitKey, onClick, draw, focus }: Props) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<Leaflet.Map | null>(null);
  const L = useRef<typeof Leaflet | null>(null);
  const group = useRef<Leaflet.FeatureGroup | null>(null);
  const drawn = useRef<Leaflet.FeatureGroup | null>(null);
  const fitted = useRef<string | undefined>(undefined);
  const clickRef = useRef(onClick);
  clickRef.current = onClick;
  const drawRef = useRef(draw);
  drawRef.current = draw;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const lf = (await import('leaflet')).default;
      if (draw) { (window as any).L = lf; await import('leaflet-draw'); }
      if (cancelled || !el.current || map.current) return;
      L.current = lf;
      const m = lf.map(el.current, { center, zoom, zoomControl: true });
      lf.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap contributors' }).addTo(m);
      group.current = lf.featureGroup().addTo(m);
      m.on('click', (e: Leaflet.LeafletMouseEvent) => clickRef.current?.(e.latlng.lat, e.latlng.lng));
      if (draw) {
        drawn.current = lf.featureGroup().addTo(m);
        const ctl = new (lf as any).Control.Draw({
          draw: { polygon: { allowIntersection: false, showArea: true }, polyline: false, rectangle: false, circle: false, marker: false, circlemarker: false },
          edit: { featureGroup: drawn.current, remove: true },
        });
        m.addControl(ctl);
        const emit = () => {
          const layers = drawn.current!.getLayers();
          const last = layers[layers.length - 1] as Leaflet.Polygon | undefined;
          if (last) drawRef.current?.onPolygon((last.toGeoJSON() as GeoJSON.Feature<GeoJSON.Polygon>).geometry);
        };
        m.on((lf as any).Draw.Event.CREATED, (e: any) => { drawn.current!.clearLayers(); drawn.current!.addLayer(e.layer); emit(); });
        m.on((lf as any).Draw.Event.EDITED, emit);
      }
      map.current = m;
      setTimeout(() => m.invalidateSize(), 50);
      render();
    })();
    return () => { cancelled = true; map.current?.remove(); map.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function render() {
    const lf = L.current, g = group.current, m = map.current;
    if (!lf || !g || !m) return;
    g.clearLayers();
    for (const s of shapes) {
      const style = { color: s.color ?? '#1f8a5b', weight: 2, fillOpacity: 0.08, dashArray: s.dashed ? '6 6' : undefined };
      const layer = s.circle ? lf.circle([s.circle.lat, s.circle.lng], { ...style, radius: s.circle.radius }) : s.geojson ? lf.geoJSON(s.geojson as any, { style: () => style }) : null;
      if (layer) { if (s.label) layer.bindTooltip(s.label, { sticky: true }); g.addLayer(layer); }
    }
    for (const l of lines) if (l.points.length > 1) g.addLayer(lf.polyline(l.points, { color: l.color ?? '#2563eb', weight: 3, opacity: 0.8, dashArray: l.dashed ? '4 6' : undefined }));
    for (const mk of markers) {
      const c = lf.circleMarker([mk.lat, mk.lng], { radius: mk.radius ?? 8, color: mk.ring ?? '#fff', weight: 2, fillColor: mk.color ?? '#1f8a5b', fillOpacity: 0.95 });
      if (mk.label || mk.lines) c.bindPopup(() => popupNode(mk.label, mk.lines));
      if (mk.label) c.bindTooltip(mk.label, { direction: 'top', offset: [0, -6] });
      if (mk.onClick) c.on('click', mk.onClick);
      g.addLayer(c);
    }
    if (fitKey !== undefined && fitted.current !== fitKey && g.getLayers().length) {
      fitted.current = fitKey;
      const b = g.getBounds();
      if (b.isValid()) m.fitBounds(b.pad(0.15), { maxZoom: 16 });
    }
  }
  useEffect(render);
  useEffect(() => { if (focus && map.current) map.current.setView([focus.lat, focus.lng], focus.zoom ?? 16); }, [focus]);

  return <div ref={el} style={{ height }} className="z-0 w-full overflow-hidden rounded-xl border border-slate-200" />;
}
