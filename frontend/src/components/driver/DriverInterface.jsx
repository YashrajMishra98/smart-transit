import React, { useState, useEffect } from 'react';
import { useDriverTracking } from '../../hooks/useDriverTracking';
import { busAPI, routeAPI } from '../../services/api';
import { useAuth } from '../../contexts/AuthContext';

function StatCard({ label, value, unit, icon }) {
  return (
    <div style={{
      backgroundColor: 'white',
      borderRadius: 12,
      padding: '16px',
      textAlign: 'center',
      boxShadow: '0 1px 4px rgba(0,0,0,0.08)',
    }}>
      <div style={{ fontSize: 24, marginBottom: 4 }}>{icon}</div>
      <div style={{ fontSize: 22, fontWeight: 700, color: '#1F2937' }}>
        {value}{unit && <span style={{ fontSize: 14, color: '#6B7280', marginLeft: 2 }}>{unit}</span>}
      </div>
      <div style={{ fontSize: 12, color: '#9CA3AF', marginTop: 2 }}>{label}</div>
    </div>
  );
}

export default function DriverInterface() {
  const { user } = useAuth();
  const [busId, setBusId] = useState('');
  const [routeId, setRouteId] = useState('');
  const [routes, setRoutes] = useState([]);
  const [assignedBus, setAssignedBus] = useState(null);

  const {
    tracking,
    currentLocation,
    locationPermission,
    error,
    stats,
    startTracking,
    stopTracking,
    connected,
  } = useDriverTracking(busId);

  // Load assigned bus and routes
  useEffect(() => {
    routeAPI.getAll({ active: true }).then(({ data }) => {
      setRoutes(data.routes || []);
    }).catch(console.error);
  }, []);

  const handleStartTracking = async () => {
    if (!busId || !routeId) {
      alert('Please enter your Bus ID and select a route');
      return;
    }
    await startTracking(routeId);
  };

  const speedKmh = currentLocation ? ((currentLocation.speed || 0) * 3.6).toFixed(1) : '0.0';
  const accuracy = currentLocation?.accuracy || 0;
  const heading = currentLocation?.heading || 0;

  const getHeadingLabel = (deg) => {
    const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    return dirs[Math.round(deg / 45) % 8];
  };

  return (
    <div style={{
      minHeight: '100vh',
      backgroundColor: '#F9FAFB',
      fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
    }}>
      {/* Header */}
      <div style={{
        backgroundColor: '#1E3A5F',
        color: 'white',
        padding: '16px 20px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
      }}>
        <div>
          <div style={{ fontWeight: 700, fontSize: 18 }}>🚌 Driver Console</div>
          <div style={{ fontSize: 13, opacity: 0.8 }}>Hello, {user?.name}</div>
        </div>
        <div style={{
          padding: '4px 10px',
          borderRadius: 20,
          fontSize: 12,
          fontWeight: 600,
          backgroundColor: connected ? 'rgba(34,197,94,0.2)' : 'rgba(239,68,68,0.2)',
          color: connected ? '#86EFAC' : '#FCA5A5',
          border: `1px solid ${connected ? 'rgba(34,197,94,0.4)' : 'rgba(239,68,68,0.4)'}`,
        }}>
          {connected ? '● Connected' : '● Offline'}
        </div>
      </div>

      <div style={{ padding: 20, maxWidth: 480, margin: '0 auto' }}>
        {/* Setup Card */}
        {!tracking && (
          <div style={{
            backgroundColor: 'white',
            borderRadius: 16,
            padding: 24,
            marginBottom: 20,
            boxShadow: '0 1px 4px rgba(0,0,0,0.08)',
          }}>
            <h2 style={{ margin: '0 0 20px', fontSize: 16, fontWeight: 700, color: '#1F2937' }}>
              Start Your Route
            </h2>

            <div style={{ marginBottom: 16 }}>
              <label style={{ display: 'block', fontSize: 13, fontWeight: 600, color: '#374151', marginBottom: 6 }}>
                Bus ID
              </label>
              <input
                type="text"
                value={busId}
                onChange={e => setBusId(e.target.value)}
                placeholder="e.g. BUS-001"
                style={{
                  width: '100%',
                  padding: '10px 14px',
                  borderRadius: 8,
                  border: '1px solid #D1D5DB',
                  fontSize: 15,
                  outline: 'none',
                  boxSizing: 'border-box',
                }}
              />
            </div>

            <div style={{ marginBottom: 24 }}>
              <label style={{ display: 'block', fontSize: 13, fontWeight: 600, color: '#374151', marginBottom: 6 }}>
                Route
              </label>
              <select
                value={routeId}
                onChange={e => setRouteId(e.target.value)}
                style={{
                  width: '100%',
                  padding: '10px 14px',
                  borderRadius: 8,
                  border: '1px solid #D1D5DB',
                  fontSize: 15,
                  outline: 'none',
                  backgroundColor: 'white',
                  boxSizing: 'border-box',
                }}
              >
                <option value="">Select a route...</option>
                {routes.map(route => (
                  <option key={route._id} value={route._id}>
                    Route {route.routeNumber} — {route.name}
                  </option>
                ))}
              </select>
            </div>

            {locationPermission === 'denied' && (
              <div style={{
                padding: '10px 14px',
                backgroundColor: '#FEF2F2',
                border: '1px solid #FECACA',
                borderRadius: 8,
                color: '#DC2626',
                fontSize: 13,
                marginBottom: 16,
              }}>
                ⚠️ Location access denied. Please enable location permission in your browser settings.
              </div>
            )}

            {error && (
              <div style={{
                padding: '10px 14px',
                backgroundColor: '#FEF2F2',
                border: '1px solid #FECACA',
                borderRadius: 8,
                color: '#DC2626',
                fontSize: 13,
                marginBottom: 16,
              }}>
                ⚠️ {error}
              </div>
            )}

            <button
              onClick={handleStartTracking}
              disabled={!busId || !routeId || locationPermission === 'denied'}
              style={{
                width: '100%',
                padding: '14px',
                backgroundColor: (!busId || !routeId) ? '#93C5FD' : '#2563EB',
                color: 'white',
                border: 'none',
                borderRadius: 10,
                fontSize: 16,
                fontWeight: 700,
                cursor: (!busId || !routeId) ? 'not-allowed' : 'pointer',
                transition: 'background-color 0.2s',
              }}
            >
              🚦 Begin Route
            </button>
          </div>
        )}

        {/* Active Tracking View */}
        {tracking && (
          <>
            {/* Live Status Banner */}
            <div style={{
              backgroundColor: '#ECFDF5',
              border: '1px solid #6EE7B7',
              borderRadius: 12,
              padding: '12px 16px',
              marginBottom: 20,
              display: 'flex',
              alignItems: 'center',
              gap: 10,
            }}>
              <div style={{
                width: 12,
                height: 12,
                borderRadius: '50%',
                backgroundColor: '#10B981',
                animation: 'pulse 2s infinite',
              }} />
              <div>
                <div style={{ fontWeight: 700, color: '#065F46', fontSize: 14 }}>
                  📡 Transmitting Location
                </div>
                <div style={{ color: '#047857', fontSize: 12 }}>
                  Bus {busId} • {stats.updatesEmitted} updates sent
                </div>
              </div>
            </div>

            {/* Stats Grid */}
            <div style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: 12,
              marginBottom: 20,
            }}>
              <StatCard
                label="Speed"
                value={speedKmh}
                unit="km/h"
                icon="⚡"
              />
              <StatCard
                label="Heading"
                value={getHeadingLabel(heading)}
                icon="🧭"
              />
              <StatCard
                label="Accuracy"
                value={accuracy > 0 ? `±${accuracy}` : '—'}
                unit={accuracy > 0 ? 'm' : ''}
                icon="🎯"
              />
              <StatCard
                label="Avg Speed"
                value={stats.avgSpeed.toFixed(1)}
                unit="km/h"
                icon="📊"
              />
            </div>

            {/* Coordinates */}
            {currentLocation && (
              <div style={{
                backgroundColor: 'white',
                borderRadius: 12,
                padding: 16,
                marginBottom: 20,
                boxShadow: '0 1px 4px rgba(0,0,0,0.08)',
                fontFamily: 'monospace',
              }}>
                <div style={{ fontSize: 12, color: '#6B7280', marginBottom: 8, fontFamily: 'sans-serif', fontWeight: 600 }}>
                  Current Position
                </div>
                <div style={{ fontSize: 14, color: '#1F2937' }}>
                  Lat: {currentLocation.latitude.toFixed(6)}
                </div>
                <div style={{ fontSize: 14, color: '#1F2937' }}>
                  Lon: {currentLocation.longitude.toFixed(6)}
                </div>
                {stats.lastUpdate && (
                  <div style={{ fontSize: 11, color: '#9CA3AF', marginTop: 6 }}>
                    Last sent: {stats.lastUpdate.toLocaleTimeString()}
                  </div>
                )}
              </div>
            )}

            {/* Battery tip */}
            <div style={{
              backgroundColor: '#FFFBEB',
              border: '1px solid #FDE68A',
              borderRadius: 10,
              padding: '10px 14px',
              marginBottom: 20,
              fontSize: 12,
              color: '#92400E',
            }}>
              💡 <strong>Battery saver active:</strong> GPS updates slow automatically when stationary
            </div>

            {/* Stop Button */}
            <button
              onClick={stopTracking}
              style={{
                width: '100%',
                padding: '14px',
                backgroundColor: '#EF4444',
                color: 'white',
                border: 'none',
                borderRadius: 10,
                fontSize: 16,
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              ⏹ End Route
            </button>
          </>
        )}
      </div>

      <style>{`
        @keyframes pulse {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.5; }
        }
      `}</style>
    </div>
  );
}
