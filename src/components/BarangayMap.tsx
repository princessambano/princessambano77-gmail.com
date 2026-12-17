import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  ExternalLink,
  Layers,
  LocateFixed,
  MapPin,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { BARANGAY_CENTER, MAP_BOUNDS, PUROK_COORDINATES } from '../data/barangayDefaults';
import type { EvacuationCenter, HazardZone, IncidentReport, PurokName } from '../types';

interface BarangayMapProps {
  evacuationCenters?: EvacuationCenter[];
  hazards?: HazardZone[];
  incidents?: IncidentReport[];
  pinLocation?: { lat: number; lng: number } | null;
  onSelectLocation?: (coords: { lat: number; lng: number; purok?: PurokName }) => void;
  interactivePicker?: boolean;
  heightClass?: string;
}

const VIEW_W = 800;
const VIEW_H = 520;

function projectToSvg(lat: number, lng: number): { x: number; y: number } {
  const clampedLng = Math.max(MAP_BOUNDS.minLng, Math.min(MAP_BOUNDS.maxLng, lng));
  const clampedLat = Math.max(MAP_BOUNDS.minLat, Math.min(MAP_BOUNDS.maxLat, lat));
  const x =
    ((clampedLng - MAP_BOUNDS.minLng) / (MAP_BOUNDS.maxLng - MAP_BOUNDS.minLng)) * (VIEW_W - 80) + 40;
  const y =
    ((MAP_BOUNDS.maxLat - clampedLat) / (MAP_BOUNDS.maxLat - MAP_BOUNDS.minLat)) * (VIEW_H - 80) + 40;
  return { x, y };
}

function unprojectFromSvg(x: number, y: number): { lat: number; lng: number } {
  const normX = Math.max(0, Math.min(1, (x - 40) / (VIEW_W - 80)));
  const normY = Math.max(0, Math.min(1, (y - 40) / (VIEW_H - 80)));
  const lng = MAP_BOUNDS.minLng + normX * (MAP_BOUNDS.maxLng - MAP_BOUNDS.minLng);
  const lat = MAP_BOUNDS.maxLat - normY * (MAP_BOUNDS.maxLat - MAP_BOUNDS.minLat);
  return {
    lat: Number(lat.toFixed(5)),
    lng: Number(lng.toFixed(5)),
  };
}

function findNearestPurok(lat: number, lng: number): PurokName {
  let closest: PurokName = 'Purok 2';
  let bestDist = Infinity;
  (Object.keys(PUROK_COORDINATES) as PurokName[]).forEach((purok) => {
    const coord = PUROK_COORDINATES[purok];
    const d = Math.hypot(coord.lat - lat, coord.lng - lng);
    if (d < bestDist) {
      bestDist = d;
      closest = purok;
    }
  });
  return closest;
}

export const BarangayMap: React.FC<BarangayMapProps> = ({
  evacuationCenters = [],
  hazards = [],
  incidents = [],
  pinLocation = null,
  onSelectLocation,
  interactivePicker = false,
  heightClass = 'h-[360px] sm:h-[440px]',
}) => {
  const [zoom, setZoom] = useState(1);
  const [showEvac, setShowEvac] = useState(true);
  const [showHazards, setShowHazards] = useState(true);
  const [showIncidents, setShowIncidents] = useState(true);
  const [selectedItem, setSelectedItem] = useState<{
    kind: 'evac' | 'hazard' | 'incident';
    title: string;
    subtitle: string;
    detail: string;
    lat: number;
    lng: number;
  } | null>(null);

  const purokNodes = useMemo(
    () =>
      (Object.keys(PUROK_COORDINATES) as PurokName[]).map((name) => ({
        name,
        ...PUROK_COORDINATES[name],
        ...projectToSvg(PUROK_COORDINATES[name].lat, PUROK_COORDINATES[name].lng),
      })),
    []
  );

  const handleSvgClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!interactivePicker || !onSelectLocation) return;
    const svg = e.currentTarget;
    const rect = svg.getBoundingClientRect();
    const clickX = ((e.clientX - rect.left) / rect.width) * VIEW_W;
    const clickY = ((e.clientY - rect.top) / rect.height) * VIEW_H;
    // Account for centered zoom
    const unzoomedX = (clickX - VIEW_W / 2) / zoom + VIEW_W / 2;
    const unzoomedY = (clickY - VIEW_H / 2) / zoom + VIEW_H / 2;
    const coords = unprojectFromSvg(unzoomedX, unzoomedY);
    const nearest = findNearestPurok(coords.lat, coords.lng);
    onSelectLocation({ ...coords, purok: nearest });
  };

  const handleUseCenter = () => {
    if (onSelectLocation) {
      onSelectLocation({ ...BARANGAY_CENTER, purok: 'Purok 2' });
    }
  };

  const pinSvg = pinLocation ? projectToSvg(pinLocation.lat, pinLocation.lng) : null;

  return (
    <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-slate-200 bg-slate-50">
        <div className="flex flex-wrap items-center gap-1.5">
          {!interactivePicker && (
            <>
              <button
                type="button"
                onClick={() => setShowEvac((v) => !v)}
                className={`min-h-[36px] inline-flex items-center gap-1.5 rounded-lg px-3 text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                  showEvac
                    ? 'bg-emerald-700 text-white border-emerald-700'
                    : 'bg-white text-slate-700 border-slate-300'
                }`}
              >
                <Building2 className="w-3.5 h-3.5" />
                Evacuation ({evacuationCenters.length})
              </button>
              <button
                type="button"
                onClick={() => setShowHazards((v) => !v)}
                className={`min-h-[36px] inline-flex items-center gap-1.5 rounded-lg px-3 text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                  showHazards
                    ? 'bg-amber-600 text-white border-amber-600'
                    : 'bg-white text-slate-700 border-slate-300'
                }`}
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                Hazards ({hazards.filter((h) => h.active).length})
              </button>
              <button
                type="button"
                onClick={() => setShowIncidents((v) => !v)}
                className={`min-h-[36px] inline-flex items-center gap-1.5 rounded-lg px-3 text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                  showIncidents
                    ? 'bg-red-600 text-white border-red-600'
                    : 'bg-white text-slate-700 border-slate-300'
                }`}
              >
                <MapPin className="w-3.5 h-3.5" />
                Reports ({incidents.length})
              </button>
            </>
          )}
          {interactivePicker && (
            <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-800">
              <Layers className="w-4 h-4 text-emerald-700" />
              Tap anywhere on the barangay map to drop a pin
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {interactivePicker && (
            <button
              type="button"
              onClick={handleUseCenter}
              className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              <LocateFixed className="w-3.5 h-3.5" />
              Barangay Hall
            </button>
          )}
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(1.8, Number((z + 0.2).toFixed(1))))}
            aria-label="Zoom in map"
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(1, Number((z - 0.2).toFixed(1))))}
            aria-label="Zoom out map"
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Interactive Offline-Ready Vector Map of Barangay Anahawon */}
      <div className={`relative w-full ${heightClass} bg-emerald-50/40 select-none overflow-hidden`}>
        <svg
          viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
          onClick={handleSvgClick}
          className={`w-full h-full ${interactivePicker ? 'cursor-crosshair' : 'cursor-default'}`}
          role="img"
          aria-label="Barangay Anahawon Hazard and Evacuation Map"
        >
          <g transform={`translate(${VIEW_W / 2}, ${VIEW_H / 2}) scale(${zoom}) translate(${-VIEW_W / 2}, ${-VIEW_H / 2})`}>
            {/* Topographic Barangay Background */}
            <rect x="0" y="0" width={VIEW_W} height={VIEW_H} fill="#F1F5F9" />
            {/* Elevated Western Ridge (Purok 7) */}
            <path
              d="M0 90 Q140 120 185 260 Q140 410 0 460 Z"
              fill="#E2E8F0"
              opacity="0.7"
            />
            {/* Barangay Agricultural Green Zones */}
            <path
              d="M480 30 Q690 80 780 280 Q710 470 500 490 Q430 340 480 30 Z"
              fill="#DCFCE7"
              opacity="0.65"
            />
            {/* Anahawon Creek */}
            <path
              d="M40 390 Q210 340 340 385 T660 440 T800 420"
              fill="none"
              stroke="#38BDF8"
              strokeWidth="12"
              strokeLinecap="round"
              opacity="0.75"
            />
            <text x="200" y="362" fontSize="11" fontWeight="600" fill="#0369A1">
              Anahawon Creek
            </text>

            {/* Sayre National Highway & Barangay Spine Roads */}
            <path
              d="M80 40 L260 150 L430 220 L580 120 L760 70"
              fill="none"
              stroke="#94A3B8"
              strokeWidth="9"
              strokeLinecap="round"
            />
            <path
              d="M80 40 L260 150 L430 220 L580 120 L760 70"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="3"
              strokeDasharray="8 6"
            />
            <path
              d="M430 220 L400 340 L480 470"
              fill="none"
              stroke="#CBD5E1"
              strokeWidth="7"
              strokeLinecap="round"
            />
            <path
              d="M150 220 L430 220 L650 260"
              fill="none"
              stroke="#CBD5E1"
              strokeWidth="6"
              strokeLinecap="round"
            />
            <text x="155" y="102" fontSize="11" fontWeight="700" fill="#475569">
              Sayre Highway
            </text>

            {/* Purok Zones */}
            {purokNodes.map((node) => (
              <g key={node.name}>
                <circle
                  cx={node.x}
                  cy={node.y}
                  r="42"
                  fill="#FFFFFF"
                  fillOpacity="0.45"
                  stroke="#94A3B8"
                  strokeDasharray="4 4"
                  strokeWidth="1.2"
                />
                <text
                  x={node.x}
                  y={node.y + 4}
                  textAnchor="middle"
                  fontSize="12"
                  fontWeight="700"
                  fill="#334155"
                >
                  {node.name}
                </text>
              </g>
            ))}

            {/* Hazard Zones */}
            {showHazards &&
              hazards
                .filter((h) => h.active)
                .map((hazard) => {
                  const pos = projectToSvg(hazard.lat, hazard.lng);
                  const radiusPx = Math.max(20, Math.min(62, hazard.radiusMeters / 5));
                  const fill =
                    hazard.severity === 'critical' || hazard.severity === 'high'
                      ? '#DC2626'
                      : '#D97706';
                  return (
                    <g
                      key={hazard.id}
                      className="cursor-pointer"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedItem({
                          kind: 'hazard',
                          title: hazard.title,
                          subtitle: `${hazard.purok} · ${hazard.hazardType.toUpperCase()} (${hazard.severity})`,
                          detail: hazard.description,
                          lat: hazard.lat,
                          lng: hazard.lng,
                        });
                      }}
                    >
                      <circle
                        cx={pos.x}
                        cy={pos.y}
                        r={radiusPx}
                        fill={fill}
                        fillOpacity="0.18"
                        stroke={fill}
                        strokeWidth="2"
                        strokeDasharray="5 3"
                      />
                      <circle cx={pos.x} cy={pos.y} r="11" fill={fill} stroke="#FFFFFF" strokeWidth="2" />
                      <text
                        x={pos.x}
                        y={pos.y + 4}
                        textAnchor="middle"
                        fontSize="11"
                        fontWeight="800"
                        fill="#FFFFFF"
                      >
                        !
                      </text>
                    </g>
                  );
                })}

            {/* Evacuation Centers */}
            {showEvac &&
              evacuationCenters.map((center) => {
                const pos = projectToSvg(center.lat, center.lng);
                const color =
                  center.status === 'Open'
                    ? '#0B6E4F'
                    : center.status === 'Standby'
                      ? '#0F4C81'
                      : '#64748B';
                return (
                  <g
                    key={center.id}
                    className="cursor-pointer"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedItem({
                        kind: 'evac',
                        title: center.name,
                        subtitle: `${center.purok} · Status: ${center.status} · Occupancy: ${center.currentOccupancy}/${center.capacity}`,
                        detail: `${center.address}. Facilities: ${center.facilities.join(', ')}. Contact: ${center.contactNumber}`,
                        lat: center.lat,
                        lng: center.lng,
                      });
                    }}
                  >
                    <rect
                      x={pos.x - 13}
                      y={pos.y - 13}
                      width="26"
                      height="26"
                      rx="6"
                      fill={color}
                      stroke="#FFFFFF"
                      strokeWidth="2.5"
                    />
                    <text
                      x={pos.x}
                      y={pos.y + 4}
                      textAnchor="middle"
                      fontSize="12"
                      fontWeight="800"
                      fill="#FFFFFF"
                    >
                      E
                    </text>
                  </g>
                );
              })}

            {/* Incident Pins (for non-picker overview) */}
            {showIncidents &&
              !interactivePicker &&
              incidents.map((inc) => {
                const pos = projectToSvg(inc.lat, inc.lng);
                const pinColor = inc.status === 'Resolved' ? '#16A34A' : '#DC2626';
                return (
                  <g
                    key={inc.id}
                    className="cursor-pointer"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedItem({
                        kind: 'incident',
                        title: `${inc.type.toUpperCase()} — ${inc.trackingCode}`,
                        subtitle: `${inc.purok} · ${inc.status} · ${inc.locationLabel}`,
                        detail: inc.description,
                        lat: inc.lat,
                        lng: inc.lng,
                      });
                    }}
                  >
                    <circle
                      cx={pos.x}
                      cy={pos.y}
                      r="9"
                      fill={pinColor}
                      stroke="#FFFFFF"
                      strokeWidth="2.5"
                    />
                  </g>
                );
              })}

            {/* Interactive Pin Drop Marker */}
            {pinSvg && (
              <g>
                <circle
                  cx={pinSvg.x}
                  cy={pinSvg.y}
                  r="18"
                  fill="#DC2626"
                  fillOpacity="0.22"
                />
                <circle
                  cx={pinSvg.x}
                  cy={pinSvg.y}
                  r="9"
                  fill="#DC2626"
                  stroke="#FFFFFF"
                  strokeWidth="3"
                />
              </g>
            )}
          </g>
        </svg>

        {/* Legend Strip */}
        <div className="absolute bottom-3 left-3 flex flex-wrap items-center gap-3 rounded-xl bg-white/95 border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 shadow-sm">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-flex h-4 w-4 items-center justify-center rounded bg-emerald-700 text-[10px] font-bold text-white">
              E
            </span>
            Evacuation Center
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-amber-600 text-[10px] font-bold text-white">
              !
            </span>
            Hazard Zone
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3.5 w-3.5 rounded-full bg-red-600 inline-block" />
            Incident Pin
          </span>
        </div>
      </div>

      {/* Selected Pin Info Bar */}
      {selectedItem && (
        <div className="p-4 border-t border-slate-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-base font-bold text-slate-900">{selectedItem.title}</p>
            <p className="text-xs font-semibold text-slate-600 mt-0.5">{selectedItem.subtitle}</p>
            <p className="text-sm text-slate-700 mt-1">{selectedItem.detail}</p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <a
              href={`https://www.google.com/maps/search/?api=1&query=${selectedItem.lat},${selectedItem.lng}`}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 whitespace-nowrap"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Open GPS Maps
            </a>
            <button
              type="button"
              onClick={() => setSelectedItem(null)}
              className="min-h-[40px] rounded-xl px-3 text-xs font-semibold text-slate-600 hover:bg-slate-200 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
