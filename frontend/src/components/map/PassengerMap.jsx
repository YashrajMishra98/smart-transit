import React, { useState, useCallback, useEffect, useRef } from 'react';
import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  Polyline,
  CircleMarker,
  useMap,
} from 'react-leaflet';
import L from 'leaflet';
import { useBusTracking } from '../../hooks/useBusTracking';
import { etaAPI, routeAPI } from '../../services/api';

// Fix Leaflet default icon paths broken by webpack
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
});

/** Build a coloured DivIcon for a bus marker */
function makeBusIcon(color = '#3B82F6', heading = 0, selected = false) {
  const size = selected ? 44 : 36;
  const svg = `
    <svg width="${size}" height="${size}" viewBox="0 0 44 44" xmlns="http://www.w3.org/2000/svg">
      <circle cx="22" cy="22" r="18" fill="${color}" stroke="white" stroke-width="3"
        filter="drop-shadow(0 2px 4px rgba(0,0,0,.35))"/>
      <text x="22" y="28" text-anchor="middle" font-size="18">🚌</text>
    </svg>`;
  return L.divIcon({
    html: `<div style="transform:rotate(${heading}deg)">${svg}</div>`,
    className: '',
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
}

/** Automatically fly the map to a position */
function FlyTo({ position, zoom }) {
  const map = useMap();
  useEffect(() => {
    if (position) map.flyTo(position, zoom, { duration: 0.8 });
  }, [position, zoom, map]);
  return null;
}

export default function PassengerMap({ routeId }) {
  const { buses, loading, error, connected } = useBusTracking(routeId);
  const [selectedBus, setSelectedBus] = useState(null);
  const [selectedRoute, setSelectedRoute] = useState(null);
  const [etaData, setEtaData] = useState({});
  const [flyTarget, setFlyTarget] = useState(null);

  // Load route data when routeId changes
  useEffect(() => {
    if (!routeId) { setSelectedRoute(null); return; }
    routeAPI.getById(routeId)
      .then(({ data }) => setSelectedRoute(data.route))
      .catch(console.error);
  }, [routeId]);

  const handleBusClick = useCallback(async (bus) => {
    setSelectedBus(bus);
    setFlyTarget({ pos: [bus.latitude, bus.longitude], zoom: 15 });

    if (selectedRoute?.stops?.length) {
      try {
        const { data } = await etaAPI.batchPredict(bus.busId, selectedRoute.stops.map(s => s._id));
        const map = {};
        (data.etas || []).forEach(e => { map[e.stopId] = e; });
        setEtaData(map);
      } catch { /* silent */ }
    }
  }, [selectedRoute]);

  // Route polyline coordinates
  const routeCoords = selectedRoute?.stops
    ?.sort((a, b) => a.sequenceNumber - b.sequenceNumber)
    .map(s => [s.latitude, s.longitude]) ?? [];

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%' }}>
      {/* Status badge */}
      <div style={{
        position: 'absolute', top: 12, right: 12, zIndex: 1000,
        padding: '4px 12px', borderRadius: 20, fontSize: 12, fontWeight: 600,
        backgroundColor: connected ? '#D1FAE5' : '#FEE2E2',
        color: connected ? '#065F46' : '#991B1B',
        border: `1px solid ${connected ? '#6EE7B7' : '#FCA5A5'}`,
        boxShadow: '0 1px 4px rgba(0,0,0,.1)',
        pointerEvents: 'none',
      }}>
        {connected ? '● Live' : '● Reconnecting…'}
        <span style={{ marginLeft: 8 }}>🚌 {buses.length}</span>
      </div>

      <MapContainer
        center={[28.6139, 77.2090]}
        zoom={12}
        style={{ height: '100%', width: '100%' }}
        zoomControl={true}
      >
        {/* OpenStreetMap tile layer — no API key needed */}
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          maxZoom={19}
        />

        {flyTarget && <FlyTo position={flyTarget.pos} zoom={flyTarget.zoom} />}

        {/* Route polyline */}
        {routeCoords.length > 1 && (
          <Polyline
            positions={routeCoords}
            color={selectedRoute?.color || '#3B82F6'}
            weight={4}
            opacity={0.7}
          />
        )}

        {/* Stop markers */}
        {selectedRoute?.stops?.map(stop => (
          <CircleMarker
            key={stop._id}
            center={[stop.latitude, stop.longitude]}
            radius={6}
            pathOptions={{
              color: 'white',
              fillColor: selectedRoute.color || '#3B82F6',
              fillOpacity: 1,
              weight: 2,
            }}
          >
            <Popup>
              <strong>{stop.name}</strong>
              {stop.scheduledArrival && <div style={{ fontSize: 12, color: '#6B7280' }}>🕐 {stop.scheduledArrival}</div>}
              {etaData[stop._id]?.eta_minutes != null && (
                <div style={{ color: '#3B82F6', fontWeight: 700, marginTop: 4 }}>
                  ETA: ~{Math.round(etaData[stop._id].eta_minutes)} min
                </div>
              )}
            </Popup>
          </CircleMarker>
        ))}

        {/* Bus markers */}
        {buses.map(bus => (
          <Marker
            key={bus.busId}
            position={[bus.latitude, bus.longitude]}
            icon={makeBusIcon('#3B82F6', bus.heading || 0, selectedBus?.busId === bus.busId)}
            eventHandlers={{ click: () => handleBusClick(bus) }}
          >
            <Popup minWidth={200}>
              <div style={{ fontFamily: 'sans-serif' }}>
                <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 6 }}>
                  🚌 Bus {bus.busId}
                </div>
                <div style={{ fontSize: 13, color: '#6B7280' }}>
                  Speed: {((bus.speed || 0) * 3.6).toFixed(1)} km/h
                </div>
                <div style={{ fontSize: 13, color: '#6B7280' }}>
                  Heading: {bus.heading ? `${Math.round(bus.heading)}°` : '—'}
                </div>
                {bus.timestamp && (
                  <div style={{ fontSize: 11, color: '#9CA3AF', marginTop: 4 }}>
                    Updated: {new Date(bus.timestamp).toLocaleTimeString()}
                  </div>
                )}
                {selectedRoute?.stops?.slice(0, 3).map(stop => (
                  <div key={stop._id} style={{
                    display: 'flex', justifyContent: 'space-between',
                    fontSize: 12, padding: '3px 0', borderTop: '1px solid #F3F4F6', marginTop: 4,
                  }}>
                    <span>{stop.name}</span>
                    <span style={{ fontWeight: 600, color: '#3B82F6' }}>
                      {etaData[stop._id]?.eta_minutes != null
                        ? `~${Math.round(etaData[stop._id].eta_minutes)} min`
                        : '—'}
                    </span>
                  </div>
                ))}
              </div>
            </Popup>
          </Marker>
        ))}
      </MapContainer>

      {loading && (
        <div style={{
          position: 'absolute', inset: 0, zIndex: 2000,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          backgroundColor: 'rgba(255,255,255,.75)',
        }}>
          <div style={{ textAlign: 'center' }}>
            <div style={{ fontSize: 36, marginBottom: 8 }}>🚌</div>
            <div style={{ color: '#3B82F6', fontWeight: 600 }}>Loading fleet…</div>
          </div>
        </div>
      )}
    </div>
  );
}
