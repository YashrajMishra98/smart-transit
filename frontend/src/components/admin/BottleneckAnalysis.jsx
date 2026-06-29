import React, { useState, useEffect } from 'react';
import { MapContainer, TileLayer, CircleMarker, Tooltip, useMap } from 'react-leaflet';
import { adminAPI } from '../../services/api';

const SEVERITY_CONFIG = {
  critical: { color: '#DC2626', bg: '#FEE2E2', label: 'Critical', radius: 18 },
  high:     { color: '#EA580C', bg: '#FFEDD5', label: 'High',     radius: 14 },
  medium:   { color: '#D97706', bg: '#FEF3C7', label: 'Medium',   radius: 10 },
  low:      { color: '#65A30D', bg: '#ECFCCB', label: 'Low',      radius: 7  },
};

/** Fit map to bottleneck bounds when they load */
function FitBounds({ bottlenecks }) {
  const map = useMap();
  useEffect(() => {
    if (!bottlenecks.length) return;
    const bounds = bottlenecks.map(b => [b.latitude, b.longitude]);
    map.fitBounds(bounds, { padding: [40, 40] });
  }, [bottlenecks, map]);
  return null;
}

export default function BottleneckAnalysis() {
  const [bottlenecks, setBottlenecks] = useState([]);
  const [loading, setLoading] = useState(false);
  const [hours, setHours] = useState(24);

  const load = async () => {
    setLoading(true);
    try {
      const { data } = await adminAPI.getBottlenecks(hours);
      setBottlenecks(data.bottlenecks || []);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, [hours]);

  return (
    <div>
      {/* Controls */}
      <div style={{ display: 'flex', gap: 12, marginBottom: 20, alignItems: 'center', flexWrap: 'wrap' }}>
        <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700, color: '#111827' }}>
          Traffic Bottleneck Analysis
        </h2>
        <select
          value={hours}
          onChange={e => setHours(parseInt(e.target.value))}
          style={{ padding: '6px 12px', borderRadius: 8, border: '1px solid #D1D5DB', fontSize: 14 }}
        >
          <option value={1}>Last 1 hour</option>
          <option value={6}>Last 6 hours</option>
          <option value={24}>Last 24 hours</option>
          <option value={168}>Last 7 days</option>
        </select>
        <button
          onClick={load}
          style={{
            padding: '6px 14px', borderRadius: 8,
            border: '1px solid #3B82F6', background: 'white',
            color: '#3B82F6', fontWeight: 600, cursor: 'pointer', fontSize: 14,
          }}
        >
          ↻ Refresh
        </button>

        {/* Legend */}
        <div style={{ display: 'flex', gap: 12, marginLeft: 'auto', fontSize: 12 }}>
          {Object.entries(SEVERITY_CONFIG).map(([k, v]) => (
            <span key={k} style={{ color: v.color, fontWeight: 600 }}>
              ● {v.label}
            </span>
          ))}
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 360px', gap: 20 }}>
        {/* Map */}
        <div style={{ borderRadius: 14, overflow: 'hidden', height: 500, boxShadow: '0 1px 6px rgba(0,0,0,.07)' }}>
          <MapContainer
            center={[28.6139, 77.2090]}
            zoom={11}
            style={{ height: '100%', width: '100%' }}
          >
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              maxZoom={19}
            />
            <FitBounds bottlenecks={bottlenecks} />

            {bottlenecks.map((b, i) => {
              const cfg = SEVERITY_CONFIG[b.severity] || SEVERITY_CONFIG.low;
              return (
                <CircleMarker
                  key={i}
                  center={[b.latitude, b.longitude]}
                  radius={cfg.radius}
                  pathOptions={{
                    color: cfg.color,
                    fillColor: cfg.color,
                    fillOpacity: 0.75,
                    weight: 2,
                  }}
                >
                  <Tooltip>
                    <strong>{cfg.label} congestion</strong><br />
                    Avg speed: {b.avg_speed_kmh} km/h<br />
                    {b.observation_count} observations
                  </Tooltip>
                </CircleMarker>
              );
            })}
          </MapContainer>
        </div>

        {/* List */}
        <div style={{
          backgroundColor: 'white', borderRadius: 14,
          boxShadow: '0 1px 6px rgba(0,0,0,.07)',
          overflow: 'hidden', height: 500, display: 'flex', flexDirection: 'column',
        }}>
          <div style={{ padding: '14px 16px', borderBottom: '1px solid #F3F4F6', fontWeight: 700, color: '#111827' }}>
            {loading ? 'Analysing…' : `${bottlenecks.length} Bottlenecks Found`}
          </div>
          <div style={{ overflow: 'auto', flex: 1 }}>
            {loading && (
              <div style={{ padding: 40, textAlign: 'center', color: '#9CA3AF' }}>
                Analysing GPS data…
              </div>
            )}
            {!loading && bottlenecks.length === 0 && (
              <div style={{ padding: 40, textAlign: 'center', color: '#9CA3AF' }}>
                No bottlenecks detected in this window
              </div>
            )}
            {!loading && bottlenecks.map((b, i) => {
              const cfg = SEVERITY_CONFIG[b.severity] || SEVERITY_CONFIG.low;
              return (
                <div key={i} style={{
                  padding: '12px 16px', borderBottom: '1px solid #F9FAFB',
                  display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                }}>
                  <div>
                    <span style={{
                      display: 'inline-block', padding: '2px 8px', borderRadius: 12,
                      fontSize: 11, fontWeight: 700,
                      backgroundColor: cfg.bg, color: cfg.color, marginBottom: 4,
                    }}>
                      {cfg.label}
                    </span>
                    <div style={{ fontSize: 12, color: '#6B7280', fontFamily: 'monospace' }}>
                      {b.latitude.toFixed(4)}, {b.longitude.toFixed(4)}
                    </div>
                    <div style={{ fontSize: 11, color: '#9CA3AF', marginTop: 2 }}>
                      {b.observation_count} observations
                    </div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontSize: 20, fontWeight: 800, color: cfg.color }}>
                      {b.avg_speed_kmh}
                    </div>
                    <div style={{ fontSize: 11, color: '#9CA3AF' }}>km/h avg</div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
