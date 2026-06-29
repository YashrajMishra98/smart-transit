import { useState, useEffect, useRef, useCallback } from 'react';
import { useSocket } from '../contexts/SocketContext';
import { startGPSTracking, getCurrentPosition, checkLocationPermission } from '../services/gpsService';

const RECONNECT_DELAY = 5000;

export function useDriverTracking(busId) {
  const { socket, connected, emit } = useSocket();
  const [tracking, setTracking] = useState(false);
  const [locationPermission, setLocationPermission] = useState('unknown');
  const [currentLocation, setCurrentLocation] = useState(null);
  const [error, setError] = useState(null);
  const [stats, setStats] = useState({
    updatesEmitted: 0,
    lastUpdate: null,
    avgSpeed: 0,
    distance: 0,
  });

  const stopFnRef = useRef(null);
  const speedHistoryRef = useRef([]);
  const lastPositionRef = useRef(null);

  // Check location permission on mount
  useEffect(() => {
    checkLocationPermission().then(setLocationPermission);
  }, []);

  const handleLocationUpdate = useCallback((locationData) => {
    setCurrentLocation(locationData);
    lastPositionRef.current = locationData;

    // Track speed history for stats
    if (locationData.speed > 0) {
      speedHistoryRef.current.push(locationData.speed);
      if (speedHistoryRef.current.length > 20) {
        speedHistoryRef.current.shift();
      }
    }

    const avgSpeed = speedHistoryRef.current.length > 0
      ? speedHistoryRef.current.reduce((a, b) => a + b) / speedHistoryRef.current.length
      : 0;

    setStats(prev => ({
      updatesEmitted: prev.updatesEmitted + 1,
      lastUpdate: new Date(),
      avgSpeed: avgSpeed * 3.6, // Convert m/s to km/h
      distance: prev.distance,
    }));

    // Emit via WebSocket if connected
    if (connected && busId) {
      emit('driver:location_update', {
        busId,
        ...locationData,
      });
    }
  }, [connected, emit, busId]);

  const startTracking = useCallback(async (routeId) => {
    if (!busId) {
      setError('Bus ID is required to start tracking');
      return;
    }

    setError(null);

    // Start route session via WebSocket
    if (connected) {
      emit('driver:start_route', { busId, routeId });
    }

    // Start GPS tracking
    const stopFn = startGPSTracking(
      handleLocationUpdate,
      (err) => {
        setError(err.message);
        setTracking(false);
      }
    );

    stopFnRef.current = stopFn;
    setTracking(true);
    speedHistoryRef.current = [];
  }, [busId, connected, emit, handleLocationUpdate]);

  const stopTracking = useCallback(() => {
    if (stopFnRef.current) {
      stopFnRef.current();
      stopFnRef.current = null;
    }

    if (connected) {
      emit('driver:end_route', {});
    }

    setTracking(false);
    setCurrentLocation(null);
    speedHistoryRef.current = [];
  }, [connected, emit]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (stopFnRef.current) {
        stopFnRef.current();
      }
    };
  }, []);

  return {
    tracking,
    currentLocation,
    locationPermission,
    error,
    stats,
    startTracking,
    stopTracking,
    connected,
  };
}
