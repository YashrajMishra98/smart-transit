const { redisClient } = require('./redisService');
const logger = require('../utils/logger');

const EARTH_RADIUS_METERS = 6371000;
const GEOFENCE_TRIGGERED_TTL = 300; // 5 min cooldown to avoid repeat alerts

/**
 * Calculate distance between two coordinates using Haversine formula
 */
function haversineDistance(lat1, lon1, lat2, lon2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return EARTH_RADIUS_METERS * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * Check all active geofences against a bus's current position
 * Returns list of triggered geofences with user info
 */
async function checkGeofences(busId, busLat, busLon) {
  try {
    // Find all geofences watching this bus
    const pattern = `geofence:*:${busId}`;
    const keys = await redisClient.keys(pattern);

    const triggered = [];

    for (const key of keys) {
      const data = await redisClient.get(key);
      if (!data) continue;

      const geofence = JSON.parse(data);
      const { userId, radius, targetStop, socketId } = geofence;

      // Parse stop coordinates (stored as "lat,lon" string or object)
      let stopLat, stopLon;
      if (typeof targetStop === 'string') {
        [stopLat, stopLon] = targetStop.split(',').map(Number);
      } else if (targetStop?.latitude) {
        stopLat = targetStop.latitude;
        stopLon = targetStop.longitude;
      } else {
        continue;
      }

      // Calculate distance from bus to the target stop
      const distance = haversineDistance(busLat, busLon, stopLat, stopLon);

      if (distance <= radius) {
        // Check cooldown - don't spam notifications
        const cooldownKey = `geofence:triggered:${userId}:${busId}`;
        const alreadyTriggered = await redisClient.get(cooldownKey);

        if (!alreadyTriggered) {
          // Set cooldown
          await redisClient.setex(cooldownKey, GEOFENCE_TRIGGERED_TTL, '1');

          // Estimate time to arrival (simple speed-based estimate)
          const eta = Math.round(distance / 8); // Assume ~8 m/s average bus speed

          // Get push subscription if stored
          const pushData = await redisClient.get(`push:subscription:${userId}`);
          const pushSubscription = pushData ? JSON.parse(pushData) : null;

          triggered.push({
            userId,
            socketId,
            busId,
            targetStop,
            distance: Math.round(distance),
            eta,
            pushSubscription,
          });
        }
      }
    }

    return triggered;
  } catch (error) {
    logger.error('Geofence check error:', error);
    return [];
  }
}

/**
 * Create or update a geofence for a user watching a bus stop
 */
async function setGeofence(userId, busId, stopCoordinates, radiusMeters = 500) {
  const key = `geofence:${userId}:${busId}`;
  const data = {
    userId,
    busId,
    targetStop: stopCoordinates,
    radius: radiusMeters,
    createdAt: Date.now(),
  };

  await redisClient.setex(key, 3600, JSON.stringify(data)); // 1 hour TTL
  return data;
}

/**
 * Remove a geofence
 */
async function removeGeofence(userId, busId) {
  const key = `geofence:${userId}:${busId}`;
  await redisClient.del(key);
}

module.exports = { checkGeofences, setGeofence, removeGeofence, haversineDistance };
