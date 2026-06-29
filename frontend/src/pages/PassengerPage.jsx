import React, { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { routeAPI, notificationAPI } from '../services/api';
import { subscribeToPushNotifications } from '../services/notificationService';
import { useSocket } from '../contexts/SocketContext';
import PassengerMap from '../components/map/PassengerMap';

export default function PassengerPage() {
  const { user, logout } = useAuth();
  const { connected } = useSocket();
  const [routes, setRoutes] = useState([]);
  const [selectedRouteId, setSelectedRouteId] = useState('');
  const [notifEnabled, setNotifEnabled] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [geofenceAlerts, setGeofenceAlerts] = useState([]);
  const { on, off } = useSocket();

  useEffect(() => {
    routeAPI.getAll({ active: true }).then(({ data }) => {
      setRoutes(data.routes || []);
      if (data.routes?.length > 0) setSelectedRouteId(data.routes[0]._id);
    });
  }, []);

  // Listen for geofence-triggered alerts
  useEffect(() => {
    const handler = (data) => {
      setGeofenceAlerts(prev => [{ ...data, id: Date.now() }, ...prev.slice(0, 4)]);
      setTimeout(() => {
        setGeofenceAlerts(prev => prev.filter(a => a.id !== data.id));
      }, 8000);
    };
    on('geofence:triggered', handler);
    return () => off('geofence:triggered', handler);
  }, [on, off]);

  const enableNotifications = async () => {
    try {
      const subscription = await subscribeToPushNotifications();
      await notificationAPI.subscribe(subscription);
      setNotifEnabled(true);
    } catch (err) {
      alert(`Notification setup failed: ${err.message}`);
    }
  };

  const selectedRoute = routes.find(r => r._id === selectedRouteId);

  return (
    <div style={{
      display: 'flex',
      height: '100vh',
      fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
      backgroundColor: '#F9FAFB',
    }}>
      {/* Sidebar */}
      <div style={{
        width: sidebarOpen ? 300 : 0,
        overflow: 'hidden',
        backgroundColor: 'white',
        borderRight: '1px solid #E5E7EB',
        display: 'flex',
        flexDirection: 'column',
        transition: 'width 0.25s ease',
        flexShrink: 0,
      }}>
        <div style={{ padding: '16px 20px', borderBottom: '1px solid #F3F4F6' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div style={{ fontWeight: 800, fontSize: 18, color: '#111827' }}>🚌 SmartTransit</div>
              <div style={{ fontSize: 12, color: '#9CA3AF', marginTop: 2 }}>Hey, {user?.name?.split(' ')[0]}!</div>
            </div>
            <button
              onClick={logout}
              style={{ fontSize: 12, color: '#9CA3AF', background: 'none', border: 'none', cursor: 'pointer' }}
            >
              Sign out
            </button>
          </div>
        </div>

        {/* Connection status */}
        <div style={{
          margin: '12px 16px',
          padding: '8px 12px',
          borderRadius: 8,
          backgroundColor: connected ? '#ECFDF5' : '#FEF2F2',
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          fontSize: 13,
          color: connected ? '#065F46' : '#991B1B',
          fontWeight: 600,
        }}>
          <div style={{
            width: 8, height: 8, borderRadius: '50%',
            backgroundColor: connected ? '#10B981' : '#EF4444',
            animation: connected ? 'pulse 2s infinite' : 'none',
          }} />
          {connected ? 'Live tracking active' : 'Connecting...'}
        </div>

        {/* Route Selector */}
        <div style={{ padding: '12px 16px' }}>
          <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#374151', marginBottom: 8 }}>
            Select Route
          </label>
          <select
            value={selectedRouteId}
            onChange={e => setSelectedRouteId(e.target.value)}
            style={{
              width: '100%',
              padding: '10px 12px',
              borderRadius: 8,
              border: '1px solid #D1D5DB',
              fontSize: 14,
              backgroundColor: 'white',
              boxSizing: 'border-box',
            }}
          >
            <option value="">All buses</option>
            {routes.map(r => (
              <option key={r._id} value={r._id}>
                Route {r.routeNumber} — {r.name}
              </option>
            ))}
          </select>
        </div>

        {/* Route info */}
        {selectedRoute && (
          <div style={{ padding: '8px 16px 16px' }}>
            <div style={{
              backgroundColor: '#F9FAFB',
              borderRadius: 10,
              padding: 14,
              borderLeft: `4px solid ${selectedRoute.color || '#3B82F6'}`,
            }}>
              <div style={{ fontWeight: 700, fontSize: 14, color: '#111827', marginBottom: 4 }}>
                {selectedRoute.name}
              </div>
              <div style={{ fontSize: 12, color: '#6B7280' }}>
                🕐 {selectedRoute.operatingHours?.start} – {selectedRoute.operatingHours?.end}
              </div>
              {selectedRoute.frequency && (
                <div style={{ fontSize: 12, color: '#6B7280' }}>
                  ⏱ Every {selectedRoute.frequency} minutes
                </div>
              )}
              {selectedRoute.stops?.length > 0 && (
                <div style={{ fontSize: 12, color: '#6B7280' }}>
                  📍 {selectedRoute.stops.length} stops
                </div>
              )}
            </div>

            {/* Stops list */}
            {selectedRoute.stops?.length > 0 && (
              <div style={{ marginTop: 12 }}>
                <div style={{ fontSize: 12, fontWeight: 600, color: '#374151', marginBottom: 8 }}>Stops</div>
                <div style={{ maxHeight: 280, overflow: 'auto' }}>
                  {selectedRoute.stops
                    .sort((a, b) => a.sequenceNumber - b.sequenceNumber)
                    .map((stop, i) => (
                      <div key={stop._id || i} style={{
                        display: 'flex',
                        alignItems: 'flex-start',
                        gap: 10,
                        padding: '6px 0',
                        position: 'relative',
                      }}>
                        {/* Line */}
                        {i < selectedRoute.stops.length - 1 && (
                          <div style={{
                            position: 'absolute',
                            left: 9,
                            top: 20,
                            bottom: -6,
                            width: 2,
                            backgroundColor: selectedRoute.color || '#3B82F6',
                            opacity: 0.3,
                          }} />
                        )}
                        <div style={{
                          width: 20, height: 20,
                          borderRadius: '50%',
                          backgroundColor: selectedRoute.color || '#3B82F6',
                          color: 'white',
                          fontSize: 9,
                          fontWeight: 700,
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                          flexShrink: 0,
                          zIndex: 1,
                        }}>
                          {stop.sequenceNumber}
                        </div>
                        <div>
                          <div style={{ fontSize: 13, fontWeight: 500, color: '#1F2937' }}>{stop.name}</div>
                          {stop.scheduledArrival && (
                            <div style={{ fontSize: 11, color: '#9CA3AF' }}>{stop.scheduledArrival}</div>
                          )}
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Notifications CTA */}
        {!notifEnabled && (
          <div style={{ padding: '12px 16px', marginTop: 'auto', borderTop: '1px solid #F3F4F6' }}>
            <button
              onClick={enableNotifications}
              style={{
                width: '100%',
                padding: '10px',
                backgroundColor: '#EFF6FF',
                border: '1px solid #BFDBFE',
                borderRadius: 10,
                color: '#1D4ED8',
                fontWeight: 600,
                cursor: 'pointer',
                fontSize: 13,
              }}
            >
              🔔 Enable Bus Alerts
            </button>
            <div style={{ fontSize: 11, color: '#9CA3AF', textAlign: 'center', marginTop: 6 }}>
              Get notified when your bus is nearby
            </div>
          </div>
        )}
      </div>

      {/* Map Area */}
      <div style={{ flex: 1, position: 'relative' }}>
        {/* Toggle sidebar button */}
        <button
          onClick={() => setSidebarOpen(o => !o)}
          style={{
            position: 'absolute',
            top: 12,
            left: 12,
            zIndex: 10,
            width: 36,
            height: 36,
            borderRadius: 8,
            backgroundColor: 'white',
            border: '1px solid #E5E7EB',
            cursor: 'pointer',
            boxShadow: '0 1px 4px rgba(0,0,0,0.1)',
            fontSize: 16,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}
        >
          {sidebarOpen ? '◀' : '▶'}
        </button>

        <PassengerMap routeId={selectedRouteId} />

        {/* Geofence alert toasts */}
        <div style={{ position: 'absolute', bottom: 20, right: 20, zIndex: 100, display: 'flex', flexDirection: 'column', gap: 10 }}>
          {geofenceAlerts.map(alert => (
            <div key={alert.id} style={{
              backgroundColor: 'white',
              borderRadius: 12,
              padding: '12px 16px',
              boxShadow: '0 4px 20px rgba(0,0,0,0.15)',
              border: '1px solid #BFDBFE',
              maxWidth: 280,
              animation: 'slideIn 0.3s ease',
            }}>
              <div style={{ fontWeight: 700, color: '#1D4ED8', fontSize: 14 }}>🚌 Bus Approaching!</div>
              <div style={{ fontSize: 13, color: '#374151', marginTop: 4 }}>{alert.message}</div>
              {alert.estimatedArrival && (
                <div style={{ fontSize: 12, color: '#10B981', fontWeight: 600, marginTop: 4 }}>
                  ~{alert.estimatedArrival} min away
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      <style>{`
        @keyframes pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.5; } }
        @keyframes slideIn { from { opacity: 0; transform: translateY(20px); } to { opacity: 1; transform: translateY(0); } }
      `}</style>
    </div>
  );
}
