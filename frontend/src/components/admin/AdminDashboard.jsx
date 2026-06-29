import React, { useState, useEffect, useCallback } from 'react';
import { adminAPI } from '../../services/api';
import { useSocket } from '../../contexts/SocketContext';
import FleetMap from './FleetMap';
import BottleneckAnalysis from './BottleneckAnalysis';
import RoutePerformance from './RoutePerformance';
import UserManagement from './UserManagement';

const TABS = [
  { id: 'overview', label: '📊 Overview', icon: '📊' },
  { id: 'fleet', label: '🚌 Fleet', icon: '🚌' },
  { id: 'bottlenecks', label: '🚦 Bottlenecks', icon: '🚦' },
  { id: 'routes', label: '🗺 Routes', icon: '🗺' },
  { id: 'users', label: '👥 Users', icon: '👥' },
];

function StatCard({ label, value, sub, color, icon }) {
  return (
    <div style={{
      backgroundColor: 'white',
      borderRadius: 14,
      padding: '20px 24px',
      boxShadow: '0 1px 6px rgba(0,0,0,0.07)',
      borderLeft: `4px solid ${color}`,
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div>
          <div style={{ fontSize: 13, color: '#6B7280', fontWeight: 500, marginBottom: 6 }}>{label}</div>
          <div style={{ fontSize: 32, fontWeight: 800, color: '#111827', lineHeight: 1 }}>{value}</div>
          {sub && <div style={{ fontSize: 12, color: '#9CA3AF', marginTop: 6 }}>{sub}</div>}
        </div>
        <div style={{ fontSize: 28, opacity: 0.7 }}>{icon}</div>
      </div>
    </div>
  );
}

function LiveFleetRow({ bus }) {
  const speedKmh = ((bus.speed || 0) * 3.6).toFixed(1);
  const isMoving = parseFloat(speedKmh) > 3;
  const timeSinceUpdate = bus.timestamp
    ? Math.round((Date.now() - bus.timestamp) / 1000)
    : null;

  return (
    <tr style={{ borderBottom: '1px solid #F3F4F6' }}>
      <td style={{ padding: '12px 16px', fontWeight: 600, color: '#111827' }}>{bus.busId}</td>
      <td style={{ padding: '12px 16px', color: '#6B7280', fontSize: 13 }}>
        {bus.routeId ? `Route ${bus.routeId.slice(-6)}` : '—'}
      </td>
      <td style={{ padding: '12px 16px' }}>
        <span style={{
          padding: '3px 10px',
          borderRadius: 20,
          fontSize: 12,
          fontWeight: 600,
          backgroundColor: isMoving ? '#D1FAE5' : '#FEF9C3',
          color: isMoving ? '#065F46' : '#92400E',
        }}>
          {isMoving ? '🟢 Moving' : '🟡 Stationary'}
        </span>
      </td>
      <td style={{ padding: '12px 16px', color: '#374151', fontWeight: 500 }}>{speedKmh} km/h</td>
      <td style={{ padding: '12px 16px', color: '#9CA3AF', fontSize: 12 }}>
        {timeSinceUpdate !== null ? `${timeSinceUpdate}s ago` : '—'}
      </td>
      <td style={{ padding: '12px 16px', color: '#6B7280', fontSize: 12, fontFamily: 'monospace' }}>
        {bus.latitude?.toFixed(4)}, {bus.longitude?.toFixed(4)}
      </td>
    </tr>
  );
}

export default function AdminDashboard() {
  const [activeTab, setActiveTab] = useState('overview');
  const [stats, setStats] = useState(null);
  const [fleet, setFleet] = useState([]);
  const [loading, setLoading] = useState(true);
  const { on, off, connected } = useSocket();

  const loadDashboard = useCallback(async () => {
    try {
      const { data } = await adminAPI.getDashboard();
      setStats(data.stats);
      setFleet(data.liveFleet || []);
    } catch (err) {
      console.error('Dashboard load error:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
    const interval = setInterval(loadDashboard, 30000);
    return () => clearInterval(interval);
  }, [loadDashboard]);

  // Real-time fleet updates via WebSocket
  useEffect(() => {
    const handleLocationUpdate = (data) => {
      setFleet(prev => {
        const idx = prev.findIndex(b => b.busId === data.busId);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = { ...next[idx], ...data };
          return next;
        }
        return [...prev, data];
      });
    };

    const handleBusOffline = ({ busId }) => {
      setFleet(prev => prev.filter(b => b.busId !== busId));
    };

    on('fleet:location_update', handleLocationUpdate);
    on('fleet:bus_offline', handleBusOffline);

    return () => {
      off('fleet:location_update', handleLocationUpdate);
      off('fleet:bus_offline', handleBusOffline);
    };
  }, [on, off]);

  return (
    <div style={{
      display: 'flex',
      minHeight: '100vh',
      fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
      backgroundColor: '#F9FAFB',
    }}>
      {/* Sidebar */}
      <div style={{
        width: 220,
        backgroundColor: '#1E3A5F',
        color: 'white',
        display: 'flex',
        flexDirection: 'column',
        flexShrink: 0,
      }}>
        <div style={{ padding: '24px 20px', borderBottom: '1px solid rgba(255,255,255,0.1)' }}>
          <div style={{ fontSize: 20, fontWeight: 800 }}>🚌 SmartTransit</div>
          <div style={{ fontSize: 12, opacity: 0.6, marginTop: 4 }}>Admin Dashboard</div>
        </div>

        <nav style={{ padding: '16px 12px', flex: 1 }}>
          {TABS.map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                width: '100%',
                padding: '10px 12px',
                borderRadius: 8,
                border: 'none',
                cursor: 'pointer',
                fontSize: 14,
                fontWeight: activeTab === tab.id ? 700 : 400,
                backgroundColor: activeTab === tab.id ? 'rgba(255,255,255,0.15)' : 'transparent',
                color: activeTab === tab.id ? 'white' : 'rgba(255,255,255,0.65)',
                textAlign: 'left',
                transition: 'all 0.15s',
                marginBottom: 4,
              }}
            >
              {tab.label}
            </button>
          ))}
        </nav>

        <div style={{ padding: '16px 20px', borderTop: '1px solid rgba(255,255,255,0.1)' }}>
          <div style={{
            padding: '6px 10px',
            borderRadius: 8,
            fontSize: 12,
            backgroundColor: connected ? 'rgba(34,197,94,0.2)' : 'rgba(239,68,68,0.2)',
            color: connected ? '#86EFAC' : '#FCA5A5',
            fontWeight: 600,
          }}>
            {connected ? '● Live Data' : '● Reconnecting'}
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div style={{ flex: 1, overflow: 'auto' }}>
        {/* Top bar */}
        <div style={{
          backgroundColor: 'white',
          borderBottom: '1px solid #E5E7EB',
          padding: '16px 28px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
        }}>
          <h1 style={{ margin: 0, fontSize: 20, fontWeight: 700, color: '#111827' }}>
            {TABS.find(t => t.id === activeTab)?.label}
          </h1>
          <div style={{ fontSize: 13, color: '#9CA3AF' }}>
            {new Date().toLocaleString()}
          </div>
        </div>

        <div style={{ padding: 28 }}>
          {/* ── OVERVIEW ── */}
          {activeTab === 'overview' && (
            <>
              {loading ? (
                <div style={{ textAlign: 'center', padding: 60, color: '#9CA3AF' }}>
                  Loading dashboard...
                </div>
              ) : (
                <>
                  <div style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                    gap: 20,
                    marginBottom: 32,
                  }}>
                    <StatCard
                      label="Active Buses"
                      value={stats?.activeBuses ?? 0}
                      sub={`${stats?.totalBuses ?? 0} total in fleet`}
                      color="#3B82F6"
                      icon="🚌"
                    />
                    <StatCard
                      label="Active Routes"
                      value={stats?.totalRoutes ?? 0}
                      sub="Currently operating"
                      color="#10B981"
                      icon="🗺"
                    />
                    <StatCard
                      label="Total Users"
                      value={stats?.totalUsers ?? 0}
                      sub="Registered passengers"
                      color="#8B5CF6"
                      icon="👥"
                    />
                    <StatCard
                      label="ETA Accuracy"
                      value={`${stats?.avgETAAccuracy ?? 0}s`}
                      sub="Avg prediction error"
                      color="#F59E0B"
                      icon="🎯"
                    />
                  </div>

                  {/* Live Fleet Table */}
                  <div style={{
                    backgroundColor: 'white',
                    borderRadius: 14,
                    boxShadow: '0 1px 6px rgba(0,0,0,0.07)',
                    overflow: 'hidden',
                  }}>
                    <div style={{
                      padding: '16px 20px',
                      borderBottom: '1px solid #F3F4F6',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                    }}>
                      <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#111827' }}>
                        Live Fleet Status
                      </h2>
                      <span style={{
                        fontSize: 12,
                        color: '#10B981',
                        fontWeight: 600,
                        animation: 'pulse 2s infinite',
                      }}>
                        ● Real-time
                      </span>
                    </div>
                    {fleet.length === 0 ? (
                      <div style={{ padding: 40, textAlign: 'center', color: '#9CA3AF' }}>
                        No active buses right now
                      </div>
                    ) : (
                      <div style={{ overflowX: 'auto' }}>
                        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                          <thead>
                            <tr style={{ backgroundColor: '#F9FAFB' }}>
                              {['Bus ID', 'Route', 'Status', 'Speed', 'Last Update', 'Coordinates'].map(h => (
                                <th key={h} style={{
                                  padding: '10px 16px',
                                  textAlign: 'left',
                                  fontSize: 12,
                                  fontWeight: 600,
                                  color: '#6B7280',
                                  textTransform: 'uppercase',
                                  letterSpacing: '0.05em',
                                }}>
                                  {h}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {fleet.map(bus => (
                              <LiveFleetRow key={bus.busId} bus={bus} />
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </>
              )}
            </>
          )}

          {activeTab === 'fleet' && <FleetMap fleet={fleet} />}
          {activeTab === 'bottlenecks' && <BottleneckAnalysis />}
          {activeTab === 'routes' && <RoutePerformance />}
          {activeTab === 'users' && <UserManagement />}
        </div>
      </div>

      <style>{`
        @keyframes pulse {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.4; }
        }
      `}</style>
    </div>
  );
}
