import { useState, useEffect, useCallback, useRef } from 'react';
import { useSocket } from '../contexts/SocketContext';
import { gpsAPI } from '../services/api';

export function useBusTracking(routeId) {
  const { socket, connected, emit, on, off } = useSocket();
  const [buses, setBuses] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const pollingRef = useRef(null);

  // Load initial bus positions via REST
  const loadInitialPositions = useCallback(async () => {
    try {
      const { data } = await gpsAPI.getAllBuses();
      const busMap = {};
      for (const bus of data.buses || []) {
        busMap[bus.busId] = bus;
      }
      setBuses(busMap);
    } catch (err) {
      setError('Failed to load bus positions');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadInitialPositions();
  }, [loadInitialPositions]);

  // Subscribe to route via WebSocket
  useEffect(() => {
    if (!connected || !routeId) return;

    emit('passenger:subscribe_route', { routeId });

    const handleLocationUpdate = (data) => {
      setBuses(prev => ({
        ...prev,
        [data.busId]: { ...prev[data.busId], ...data },
      }));
    };

    const handleBusActivated = (data) => {
      setBuses(prev => ({
        ...prev,
        [data.busId]: { ...data, status: 'active' },
      }));
    };

    const handleBusDeactivated = ({ busId }) => {
      setBuses(prev => {
        const next = { ...prev };
        delete next[busId];
        return next;
      });
    };

    const handleActiveRouteBuses = ({ buses: activeBuses }) => {
      const busMap = {};
      for (const bus of activeBuses) {
        busMap[bus.busId] = bus;
      }
      setBuses(busMap);
    };

    on('bus:location_update', handleLocationUpdate);
    on('bus:activated', handleBusActivated);
    on('bus:deactivated', handleBusDeactivated);
    on('route:active_buses', handleActiveRouteBuses);

    return () => {
      off('bus:location_update', handleLocationUpdate);
      off('bus:activated', handleBusActivated);
      off('bus:deactivated', handleBusDeactivated);
      off('route:active_buses', handleActiveRouteBuses);
      emit('passenger:unsubscribe_route', { routeId });
    };
  }, [connected, routeId, emit, on, off]);

  // REST polling fallback when WebSocket unavailable
  useEffect(() => {
    if (connected) {
      if (pollingRef.current) {
        clearInterval(pollingRef.current);
        pollingRef.current = null;
      }
      return;
    }

    pollingRef.current = setInterval(async () => {
      try {
        const { data } = await gpsAPI.getAllBuses();
        const busMap = {};
        for (const bus of data.buses || []) {
          busMap[bus.busId] = bus;
        }
        setBuses(busMap);
      } catch (err) {
        // Silent fail for polling
      }
    }, 10000); // Poll every 10 seconds as fallback

    return () => {
      if (pollingRef.current) {
        clearInterval(pollingRef.current);
      }
    };
  }, [connected]);

  const busArray = Object.values(buses);

  return {
    buses: busArray,
    loading,
    error,
    connected,
    refresh: loadInitialPositions,
  };
}
