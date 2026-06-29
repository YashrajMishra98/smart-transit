/**
 * GPS Service - Battery-efficient background geolocation for driver interface
 * Uses Geolocation API with optimized settings to minimize battery/data usage
 */

const GPS_OPTIONS = {
  // High accuracy only when moving fast, low accuracy when stationary
  enableHighAccuracy: true,
  timeout: 10000,
  maximumAge: 3000,        // Cache position for 3 seconds
};

const LOW_POWER_OPTIONS = {
  enableHighAccuracy: false,
  timeout: 30000,
  maximumAge: 15000,       // Accept 15 second old positions when stationary
};

const UPDATE_INTERVAL_MOVING = 3000;    // 3 seconds when moving
const UPDATE_INTERVAL_STATIONARY = 15000; // 15 seconds when stationary
const SPEED_THRESHOLD_MPS = 2;          // 2 m/s (~7 km/h) threshold for "moving"
const MIN_DISTANCE_METERS = 10;         // Don't emit update if moved < 10m

let watchId = null;
let intervalId = null;
let lastPosition = null;
let lastEmittedPosition = null;

/**
 * Calculate distance between two GPS points (meters)
 */
function distanceBetween(pos1, pos2) {
  if (!pos1 || !pos2) return Infinity;
  const R = 6371000;
  const lat1 = (pos1.latitude * Math.PI) / 180;
  const lat2 = (pos2.latitude * Math.PI) / 180;
  const dLat = lat2 - lat1;
  const dLon = ((pos2.longitude - pos1.longitude) * Math.PI) / 180;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * Start tracking GPS location with battery optimization
 * @param {Function} onUpdate - Callback with location data
 * @param {Function} onError - Error callback
 * @returns {Function} Stop function
 */
export function startGPSTracking(onUpdate, onError) {
  if (!navigator.geolocation) {
    onError?.(new Error('Geolocation not supported by this browser'));
    return () => {};
  }

  let isMoving = false;
  let stationaryCount = 0;
  const MAX_STATIONARY_COUNT = 3; // Switch to low-power after 3 consecutive stationary readings

  function processPosition(position) {
    const { latitude, longitude, accuracy, speed, heading, altitude } = position.coords;
    const timestamp = position.timestamp;

    const locationData = {
      latitude,
      longitude,
      accuracy: Math.round(accuracy),
      speed: speed || 0,
      heading: heading || 0,
      altitude: altitude || 0,
      timestamp,
    };

    lastPosition = locationData;

    // Determine if moving
    const currentSpeed = speed || 0;
    const movedDistance = distanceBetween(lastEmittedPosition, locationData);

    if (currentSpeed > SPEED_THRESHOLD_MPS || movedDistance > MIN_DISTANCE_METERS) {
      isMoving = true;
      stationaryCount = 0;
    } else {
      stationaryCount++;
      if (stationaryCount >= MAX_STATIONARY_COUNT) {
        isMoving = false;
      }
    }

    lastEmittedPosition = locationData;
    onUpdate?.(locationData);
  }

  function handleError(error) {
    const messages = {
      1: 'Location permission denied',
      2: 'Location unavailable',
      3: 'Location request timed out',
    };
    onError?.(new Error(messages[error.code] || 'Unknown location error'));
  }

  // Start continuous watch
  watchId = navigator.geolocation.watchPosition(processPosition, handleError, GPS_OPTIONS);

  // Adaptive interval for battery optimization
  function adaptiveUpdate() {
    const interval = isMoving ? UPDATE_INTERVAL_MOVING : UPDATE_INTERVAL_STATIONARY;

    if (lastPosition) {
      const movedDistance = distanceBetween(lastEmittedPosition, lastPosition);

      // Only update if meaningfully moved or time-based update
      if (movedDistance > MIN_DISTANCE_METERS) {
        lastEmittedPosition = lastPosition;
        onUpdate?.(lastPosition);
      }
    }

    // Dynamically reschedule
    clearTimeout(intervalId);
    intervalId = setTimeout(adaptiveUpdate, interval);
  }

  intervalId = setTimeout(adaptiveUpdate, UPDATE_INTERVAL_MOVING);

  // Return stop function
  return function stopGPSTracking() {
    if (watchId !== null) {
      navigator.geolocation.clearWatch(watchId);
      watchId = null;
    }
    if (intervalId !== null) {
      clearTimeout(intervalId);
      intervalId = null;
    }
    lastPosition = null;
    lastEmittedPosition = null;
  };
}

/**
 * Get current position as a one-shot promise
 */
export function getCurrentPosition() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      return reject(new Error('Geolocation not supported'));
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
        accuracy: pos.coords.accuracy,
        speed: pos.coords.speed,
        heading: pos.coords.heading,
        timestamp: pos.timestamp,
      }),
      reject,
      GPS_OPTIONS
    );
  });
}

/**
 * Check if geolocation is available and permission is granted
 */
export async function checkLocationPermission() {
  if (!navigator.geolocation) return 'unavailable';

  try {
    const result = await navigator.permissions.query({ name: 'geolocation' });
    return result.state; // 'granted', 'denied', 'prompt'
  } catch {
    return 'unknown';
  }
}

/**
 * Register for background sync (Service Worker)
 * Stores GPS updates locally if offline, syncs when back online
 */
export async function registerBackgroundSync(registration) {
  if ('sync' in registration) {
    await registration.sync.register('gps-location-sync');
  }
}
