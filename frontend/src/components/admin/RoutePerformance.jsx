import React, { useState, useEffect } from 'react';
import { adminAPI, routeAPI } from '../../services/api';

export default function RoutePerformance() {
  const [routes, setRoutes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(null);

  useEffect(() => {
    Promise.all([adminAPI.getRoutePerformance(), routeAPI.getAll()])
      .then(([perf, allRoutes]) => {
        const perfMap = {};
        (perf.data.routes || []).forEach(r => { perfMap[r.routeId] = r; });

        const merged = (allRoutes.data.routes || []).map(r => ({
          ...r,
          ...(perfMap[r._id] || {}),
        }));
        setRoutes(merged);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div style={{ padding: 40, textAlign: 'center', color: '#9CA3AF' }}>Loading route data...</div>;

  return (
    <div>
      <h2 style={{ margin: '0 0 20px', fontSize: 18, fontWeight: 700, color: '#111827' }}>Route Performance</h2>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: 16 }}>
        {routes.map(route => (
          <div
            key={route._id}
            onClick={() => setSelected(selected?._id === route._id ? null : route)}
            style={{
              backgroundColor: 'white',
              borderRadius: 14,
              padding: 20,
              boxShadow: '0 1px 6px rgba(0,0,0,0.07)',
              borderLeft: `5px solid ${route.color || '#3B82F6'}`,
              cursor: 'pointer',
              border: selected?._id === route._id ? `2px solid ${route.color || '#3B82F6'}` : '1px solid #E5E7EB',
              borderLeftWidth: 5,
              transition: 'box-shadow 0.2s',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <div>
                <div style={{ fontWeight: 800, fontSize: 15, color: '#111827' }}>
                  Route {route.routeNumber}
                </div>
                <div style={{ fontSize: 13, color: '#6B7280', marginTop: 2 }}>{route.name}</div>
              </div>
              <div style={{
                padding: '3px 10px',
                borderRadius: 20,
                fontSize: 12,
                fontWeight: 600,
                backgroundColor: route.isActive ? '#D1FAE5' : '#F3F4F6',
                color: route.isActive ? '#065F46' : '#6B7280',
              }}>
                {route.isActive ? '● Active' : '○ Inactive'}
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12, marginTop: 16 }}>
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontSize: 20, fontWeight: 700, color: '#3B82F6' }}>
                  {route.activeBuses ?? 0}
                </div>
                <div style={{ fontSize: 11, color: '#9CA3AF' }}>Active Buses</div>
              </div>
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontSize: 20, fontWeight: 700, color: '#8B5CF6' }}>
                  {route.stops?.length ?? 0}
                </div>
                <div style={{ fontSize: 11, color: '#9CA3AF' }}>Stops</div>
              </div>
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontSize: 20, fontWeight: 700, color: '#F59E0B' }}>
                  {route.frequency ? `${route.frequency}m` : '—'}
                </div>
                <div style={{ fontSize: 11, color: '#9CA3AF' }}>Frequency</div>
              </div>
            </div>

            {route.operatingHours && (
              <div style={{ marginTop: 12, fontSize: 12, color: '#9CA3AF' }}>
                🕐 {route.operatingHours.start} – {route.operatingHours.end}
                {route.distance && <span style={{ marginLeft: 12 }}>📏 {route.distance} km</span>}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Expanded detail panel */}
      {selected && (
        <div style={{
          marginTop: 24,
          backgroundColor: 'white',
          borderRadius: 14,
          padding: 24,
          boxShadow: '0 1px 6px rgba(0,0,0,0.07)',
        }}>
          <h3 style={{ margin: '0 0 16px', fontSize: 16, fontWeight: 700, color: '#111827' }}>
            Route {selected.routeNumber} — Stops
          </h3>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {(selected.stops || []).sort((a, b) => a.sequenceNumber - b.sequenceNumber).map((stop, i) => (
              <div key={stop._id || i} style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                padding: '6px 12px',
                backgroundColor: '#F9FAFB',
                borderRadius: 20,
                fontSize: 13,
              }}>
                <span style={{
                  width: 20, height: 20,
                  backgroundColor: selected.color || '#3B82F6',
                  borderRadius: '50%',
                  color: 'white',
                  fontSize: 10,
                  fontWeight: 700,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  flexShrink: 0,
                }}>
                  {stop.sequenceNumber}
                </span>
                {stop.name}
                {stop.scheduledArrival && (
                  <span style={{ color: '#9CA3AF', fontSize: 11 }}>{stop.scheduledArrival}</span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
