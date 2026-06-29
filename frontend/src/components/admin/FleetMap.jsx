import React, { useState, useEffect, useRef } from 'react';
import { MapContainer, TileLayer, Marker, Popup, useMap } from 'react-leaflet';
import L from 'leaflet';

delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl:       'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl:     'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
});

function speedColor(speed) {
  const kmh = (speed || 0) * 3.6;
  if (kmh < 5)  return '#EF4444'; // stopped
  if (kmh < 20) return '#F59E0B'; // slow
  return '#10B981';               // moving
}

function makeBusIcon(color, selected) {
  const size = selected ? 44 : 34;
  const svg = `<svg width="${size}" height="${size}" viewBox="0 0 44 44" xmlns="http://www.w3.org/2000/svg">
    <circle cx="22" cy="22" r="18" fill="${color}" stroke="white" stroke-width="3"
      filter="drop-shadow(0 2px 4px rgba(0,0,0,.3))"/>
    <text x="22" y="28" text-anchor="middle" font-size="18">🚌</text>
  </svg>`;
  return L.divIcon({
    html: svg, className: '',
    iconSize: [size, size], iconAnchor: [size / 2, size / 2],
  });
}

/** Pan map to a bus when selected */
function PanTo({ position }) {
  const map = useMap();
  useEffect(() => {
    if (position) map.flyTo(position, 15, { duration: 0.6 });
  }, [position, map]);
  return null;
}

export default function FleetMap({ fleet }) {
  const [selectedBus, setSelectedBus] = useState(null);
  const panTarget = selectedBus ? [selectedBus.latitude, selectedBus.longitude] : null;

  return (
    <div style={{
      backgroundColor: 'white', borderRadius: 14, overflow: 'hidden',
      height: 600, boxShadow: '0 1px 6px rgba(0,0,0,.07)',
    }}>
      {/* Header */}
      <div style={{
        padding: '14px 20px', borderBottom: '1px solid #F3F4F6',
        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
      }}>
        <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#111827' }}>
          Fleet Map
        </h2>
        <div style={{ display: 'flex', gap: 16, fontSize: 12, color: '#6B7280' }}>
          <span style={{ color: '#EF4444', fontWeight: 600 }}>● Stopped</span>
          <span style={{ color: '#F59E0B', fontWeight: 600 }}>● Slow</span>
          <span style={{ color: '#10B981', fontWeight: 600 }}>● Moving</span>
        </div>
      </div>

      <MapContainer
        center={[28.6139, 77.2090]}
        zoom={11}
        style={{ height: 'calc(100% - 53px)', width: '100%' }}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          maxZoom={19}
        />

        {panTarget && <PanTo position={panTarget} />}

        {fleet.map(bus => (
          <Marker
            key={bus.busId}
            position={[bus.latitude, bus.longitude]}
            icon={makeBusIcon(speedColor(bus.speed), selectedBus?.busId === bus.busId)}
            eventHandlers={{ click: () => setSelectedBus(bus) }}
          >
            <Popup>
              <div style={{ fontFamily: 'sans-serif', minWidth: 160 }}>
                <div style={{ fontWeight: 700, marginBottom: 6 }}>Bus {bus.busId}</div>
                <div style={{ fontSize: 13, color: '#6B7280' }}>
                  Speed: {((bus.speed || 0) * 3.6).toFixed(1)} km/h
                </div>
                <div style={{ fontSize: 13, color: '#6B7280' }}>
                  Route: {bus.routeId ? bus.routeId.slice(-6) : '—'}
                </div>
                <div style={{ fontSize: 13, color: '#6B7280' }}>
                  Driver: {bus.driverId ? bus.driverId.slice(-6) : '—'}
                </div>
                {bus.timestamp && (
                  <div style={{ fontSize: 11, color: '#9CA3AF', marginTop: 4 }}>
                    {new Date(bus.timestamp).toLocaleTimeString()}
                  </div>
                )}
              </div>
            </Popup>
          </Marker>
        ))}
      </MapContainer>
    </div>
  );
}
