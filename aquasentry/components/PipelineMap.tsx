'use client';
import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { CITY, DMA_POLYGONS, HUSSAIN_SAGAR, MUSI, PIPES, SOURCES, type Pipe } from '@/lib/hyderabad';

export type Zone = {
  id: string; name: string; lat: number; lng: number;
  households: number; nrw: number; status: string; supply: number; pipes_km: number;
};
export type PipeSegment = Pipe;
export const REALISTIC_PIPES: PipeSegment[] = PIPES;

interface Props {
  zones: Zone[];
  filterStatus: string;
  showDmaBoundaries: boolean;
  showFlowAnimation: boolean;
  showValves: boolean;
  onSelectZone: (z: Zone | null) => void;
  onSelectPipe: (p: PipeSegment | null) => void;
}

const CONTROL_ASSETS = [
  { id: 'PRV-1', name: 'Nampally PRV station', lat: 17.3920, lng: 78.4670, type: 'PRV', detail: '3.6 → 2.4 bar night modulation' },
  { id: 'PRV-2', name: 'Dabeerpura PRV station', lat: 17.3640, lng: 78.4840, type: 'PRV', detail: '2.8 → 1.9 bar (old-city protection)' },
  { id: 'PS-1', name: 'Kokapet booster station', lat: 17.4150, lng: 78.3300, type: 'PUMP', detail: 'Rated 210 L/s' },
  { id: 'PS-2', name: 'Hayathnagar booster station', lat: 17.3300, lng: 78.5700, type: 'PUMP', detail: 'Rated 480 L/s' },
  { id: 'PS-3', name: 'Alwal booster station', lat: 17.5100, lng: 78.5200, type: 'PUMP', detail: 'Rated 390 L/s' },
];

const STATUS_COLOR: Record<string, string> = { CRITICAL: '#f87171', WARNING: '#fbbf24', NORMAL: '#34d399' };
const RISK_COLOR: Record<string, string> = { CRITICAL: '#dc2626', HIGH: '#ea580c', MEDIUM: '#0284c7', LOW: '#0284c7' };

export default function PipelineMap({ zones, filterStatus, showDmaBoundaries, showFlowAnimation, showValves, onSelectZone, onSelectPipe }: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);
  const cbRef = useRef({ onSelectZone, onSelectPipe });
  cbRef.current = { onSelectZone, onSelectPipe };

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, {
      center: CITY.centre,
      zoom: 12,
      minZoom: 11,
      maxZoom: 17,
      zoomControl: false,
      preferCanvas: true,          // canvas renderer: far faster than SVG for many polylines
      zoomSnap: 0.5,
      wheelPxPerZoomLevel: 90,
      fadeAnimation: false,        // snappier tile swaps
    });
    L.control.zoom({ position: 'topright' }).addTo(map);

    // CARTO dark basemap (real OSM streets/labels, CDN tiles, no API key).
    // detectRetina off + keepBuffer small = fewer tiles = faster first paint.
    // Pre-cached Hyderabad tiles shipped with the app (public/tiles, z11-14):
    // the map paints instantly and works on venue Wi-Fi or fully offline.
    const voyager = L.tileLayer('/tiles/{z}/{x}/{y}.png', {
      attribution: 'Tiles &copy; Esri — Esri, HERE, Garmin, OpenStreetMap contributors',
      minZoom: 11, maxZoom: 16, maxNativeZoom: 14, keepBuffer: 2, updateWhenZooming: false,
    });
    const dark = L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap &copy; CARTO',
      subdomains: 'abcd', maxZoom: 19, keepBuffer: 2, updateWhenZooming: false,
    });
    const satellite = L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      { attribution: 'Imagery &copy; Esri, Maxar, Earthstar Geographics', maxZoom: 18, keepBuffer: 2, updateWhenZooming: false },
    );
    const streets = L.tileLayer('https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap &copy; CARTO', subdomains: 'abcd', maxZoom: 19, keepBuffer: 2, updateWhenZooming: false,
    });
    voyager.addTo(map);
    L.control.layers(
      { 'Streets (real map)': voyager, 'Satellite (real imagery)': satellite, 'Operations (dark)': dark, 'Light': streets },
      undefined, { position: 'topright', collapsed: true },
    ).addTo(map);
    L.control.scale({ imperial: false, position: 'bottomright' }).addTo(map);

    layerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;
    // Fit the pilot network, not a square viewport guess
    map.fitBounds(L.latLngBounds([17.325, 78.295], [17.515, 78.585]), { padding: [10, 10] });
    return () => { map.remove(); mapRef.current = null; };
  }, []);

  useEffect(() => {
    const map = mapRef.current; const group = layerRef.current;
    if (!map || !group) return;
    group.clearLayers();
    const { onSelectZone: selZone, onSelectPipe: selPipe } = cbRef.current;

    // Real geography first: Musi river + Hussain Sagar
    L.polyline(MUSI, { color: '#2563eb', weight: 5, opacity: 0.45, lineCap: 'round' }).addTo(group)
      .bindTooltip('Musi river', { className: 'scada-tooltip', sticky: true });
    L.polygon(HUSSAIN_SAGAR, { color: '#38bdf8', weight: 1, fillColor: '#0ea5e9', fillOpacity: 0.35 }).addTo(group)
      .bindTooltip('Hussain Sagar lake', { className: 'scada-tooltip', sticky: true });

    // DMA service areas — irregular locality polygons
    if (showDmaBoundaries) {
      zones.forEach((z) => {
        if (filterStatus !== 'ALL' && z.status !== filterStatus) return;
        const raw = DMA_POLYGONS[z.id]; if (!raw) return;
        const coords = raw.map(([la, ln]) => [z.lat + (la - z.lat) * 0.62, z.lng + (ln - z.lng) * 0.62] as [number, number]);
        const color = STATUS_COLOR[z.status] || '#38bdf8';
        const poly = L.polygon(coords, {
          color, weight: 1.4, opacity: 0.8, fillColor: color,
          fillOpacity: z.status === 'CRITICAL' ? 0.16 : 0.08,
          dashArray: z.status === 'CRITICAL' ? '5 4' : undefined, smoothFactor: 1.5,
        }).addTo(group);
        poly.on('click', () => selZone(z));
        poly.bindTooltip(`<b>${z.name} DMA</b><br/>NRW ${z.nrw}% · ${z.households.toLocaleString('en-IN')} connections · ${(z.supply / 1e6).toFixed(1)} MLD in`,
          { className: 'scada-tooltip', sticky: true });
      });
    }

    // Pipes: dark casing (the buried main) + coloured core (flow state)
    PIPES.forEach((pipe) => {
      const color = RISK_COLOR[pipe.risk];
      const coreWeight = pipe.diameter >= 900 ? 5 : pipe.diameter >= 600 ? 4 : pipe.diameter >= 450 ? 3.2 : 2.4;
      L.polyline(pipe.waypoints, { color: '#ffffff', weight: coreWeight + 3.5, opacity: 0.9, lineCap: 'round', lineJoin: 'round' }).addTo(group);
      const core = L.polyline(pipe.waypoints, { color, weight: coreWeight, opacity: 0.95, lineCap: 'round', lineJoin: 'round' }).addTo(group);
      if (showFlowAnimation) {
        L.polyline(pipe.waypoints, { color: '#e0f2fe', weight: 1.2, opacity: 0.75, dashArray: '2 10', className: 'pipe-flow-pulse' }).addTo(group);
      }
      core.on('click', () => selPipe(pipe));
      core.on('mouseover', () => core.setStyle({ weight: coreWeight + 2.5 }));
      core.on('mouseout', () => core.setStyle({ weight: coreWeight }));
      core.bindTooltip(
        `<b style="color:${color}">${pipe.id} · ${pipe.name}</b><br/>${pipe.road}<br/>Ø${pipe.diameter} mm ${pipe.material}, ${pipe.age} yrs · ${pipe.flowLps} L/s @ ${pipe.pressureBar} bar` +
        (pipe.hasLeak ? `<br/><b style="color:#f87171">Active leak signal: ${pipe.leakRateLpm} L/min</b>` : ''),
        { className: 'scada-tooltip', sticky: true });

      if (pipe.hasLeak) {
        const pt = pipe.waypoints[Math.floor(pipe.waypoints.length / 2)];
        const icon = L.divIcon({
          className: '',
          html: `<div class="leak-beacon"><span></span><i>!</i></div>`,
          iconSize: [34, 34], iconAnchor: [17, 17],
        });
        const m = L.marker(pt, { icon }).addTo(group);
        m.on('click', () => selPipe(pipe));
        m.bindTooltip(`<b style="color:#f87171">Leak signal on ${pipe.id}</b><br/>${pipe.leakRateLpm} L/min · click to inspect`,
          { className: 'scada-tooltip' });
      }
    });

    // Source entry points with real MGD contribution
    SOURCES.filter((s) => ['SRC-OSMAN', 'SRC-KRISHNA', 'SRC-GODAVARI'].includes(s.id)).forEach((s) => {
      const lat = s.id === 'SRC-KRISHNA' ? 17.27 : s.id === 'SRC-GODAVARI' ? 17.51 : s.lat;
      const lng = s.id === 'SRC-KRISHNA' ? 78.62 : s.id === 'SRC-GODAVARI' ? 78.52 : s.lng;
      const icon = L.divIcon({
        className: '',
        html: `<div class="source-tag"><b>${s.name}</b><span>${s.mgd} MGD · ${s.mld} MLD</span></div>`,
        iconSize: [170, 34], iconAnchor: [85, 17],
      });
      L.marker([lat, lng], { icon }).addTo(group)
        .bindTooltip(`<b>${s.name}</b><br/>${s.note}`, { className: 'scada-tooltip' });
    });

    if (showValves) {
      CONTROL_ASSETS.forEach((ca) => {
        const icon = L.divIcon({
          className: '',
          html: `<div class="asset-tag ${ca.type === 'PRV' ? 'prv' : 'pump'}">${ca.type} ${ca.id.split('-')[1]}</div>`,
          iconAnchor: [24, 9],
        });
        L.marker([ca.lat, ca.lng], { icon }).addTo(group)
          .bindTooltip(`<b>${ca.name}</b><br/>${ca.detail}`, { className: 'scada-tooltip' });
      });
    }

    // DMA nodes: compact label chips
    zones.forEach((z) => {
      if (filterStatus !== 'ALL' && z.status !== filterStatus) return;
      const color = STATUS_COLOR[z.status] || '#38bdf8';
      const icon = L.divIcon({
        className: '',
        html: `<div class="dma-chip" style="border-color:${color}"><span class="dot" style="background:${color}"></span><div><b>${z.name}</b><small style="color:${color}">NRW ${z.nrw}%</small></div></div>`,
        iconSize: [170, 32], iconAnchor: [85, 16],
      });
      const m = L.marker([z.lat, z.lng], { icon }).addTo(group);
      m.on('click', () => selZone(z));
    });
  }, [zones, filterStatus, showDmaBoundaries, showFlowAnimation, showValves]);

  return (
    <div className="relative w-full h-full" style={{ background: '#0b1116' }}>
      <div ref={containerRef} className="w-full h-full" style={{ background: '#0b1116' }} />
      <style jsx global>{`
        .dma-chip{display:inline-flex;align-items:center;gap:6px;background:rgba(10,17,23,.92);border:1px solid;border-radius:8px;padding:3px 8px;white-space:nowrap;cursor:pointer;box-shadow:0 4px 14px rgba(0,0,0,.5)}
        .dma-chip .dot{width:7px;height:7px;border-radius:50%;flex:none}
        .dma-chip b{display:block;font-size:10px;line-height:1.15;color:#f1f5f9;font-weight:700}
        .dma-chip small{display:block;font-size:8.5px;line-height:1.1;font-weight:700}
        .source-tag{display:inline-block;background:rgba(8,47,73,.94);border:1px solid #38bdf8;border-radius:8px;padding:3px 8px;white-space:nowrap;text-align:center}
        .source-tag b{display:block;font-size:9.5px;color:#bae6fd;letter-spacing:.02em}
        .source-tag span{display:block;font-size:8.5px;color:#7dd3fc}
        .asset-tag{font-family:ui-monospace,monospace;font-size:8.5px;font-weight:700;border-radius:5px;padding:2px 5px;background:rgba(10,17,23,.9);white-space:nowrap;text-align:center}
        .asset-tag.prv{color:#fbbf24;border:1px solid rgba(251,191,36,.7)}
        .asset-tag.pump{color:#34d399;border:1px solid rgba(52,211,153,.7)}
        .leak-beacon{position:relative;width:34px;height:34px;display:flex;align-items:center;justify-content:center}
        .leak-beacon span{position:absolute;inset:0;border-radius:50%;background:rgba(248,113,113,.35);animation:leakPing 1.6s cubic-bezier(0,0,.2,1) infinite}
        .leak-beacon i{position:relative;width:16px;height:16px;border-radius:50%;background:#ef4444;border:2px solid #fff;color:#fff;font-size:10px;font-weight:900;font-style:normal;display:flex;align-items:center;justify-content:center}
        @keyframes leakPing{0%{transform:scale(.45);opacity:.9}80%,100%{transform:scale(1.15);opacity:0}}
        .leaflet-container{font-family:inherit;background:#0b1116}
        .leaflet-control-layers,.leaflet-bar a{background:#0f1a22!important;color:#e2e8f0!important;border-color:#1e293b!important}
        .leaflet-control-attribution{background:rgba(10,17,23,.75)!important;color:#64748b!important;font-size:9px!important}
        .leaflet-control-attribution a{color:#94a3b8!important}
      `}</style>
    </div>
  );
}
