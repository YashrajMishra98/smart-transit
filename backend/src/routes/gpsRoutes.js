const express = require('express');
const { redisClient } = require('../services/redisService');
const { requireRole } = require('../middleware/auth');
const { LocationHistory } = require('../models');
const logger = require('../utils/logger');

const router = express.Router();

/**
 * POST /api/gps/update
 * REST fallback for GPS updates when WebSocket is unavailable
 */
router.post('/update', requireRole('driver'), async (req, res, next) => {
  try {
    const { busId, latitude, longitude, speed, heading, accuracy } = req.body;

    if (!busId || latitude === undefined || longitude === undefined) {
      return res.status(400).json({ error: 'busId, latitude, and longitude are required' });
    }

    const locationData = {
      busId,
      latitude,
      longitude,
      speed: speed || 0,
      heading: heading || 0,
      accuracy: accuracy || 0,
      timestamp: Date.now(),
      driverId: req.user.userId,
    };

    // Cache in Redis
    await redisClient.setex(`bus:location:${busId}`, 30, JSON.stringify(locationData));
    await redisClient.geoadd('fleet:geo', longitude, latitude, busId);

    res.json({ status: 'ok', timestamp: locationData.timestamp });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/gps/buses
 * Get all active bus locations (for passengers)
 */
router.get('/buses', async (req, res, next) => {
  try {
    const activeBusIds = await redisClient.smembers('active_buses');
    const locations = [];

    for (const busId of activeBusIds) {
      const data = await redisClient.get(`bus:location:${busId}`);
      if (data) {
        locations.push(JSON.parse(data));
      }
    }

    res.json({ buses: locations, count: locations.length, timestamp: Date.now() });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/gps/bus/:busId
 * Get a specific bus location
 */
router.get('/bus/:busId', async (req, res, next) => {
  try {
    const { busId } = req.params;
    const data = await redisClient.get(`bus:location:${busId}`);

    if (!data) {
      return res.status(404).json({ error: 'Bus location not found or bus is offline' });
    }

    res.json(JSON.parse(data));
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/gps/nearby
 * Get buses near a given coordinate (for passenger UI)
 */
router.get('/nearby', async (req, res, next) => {
  try {
    const { lat, lon, radius = 2000 } = req.query; // radius in meters

    if (!lat || !lon) {
      return res.status(400).json({ error: 'lat and lon are required' });
    }

    const nearbyBusIds = await redisClient.georadius(
      'fleet:geo',
      parseFloat(lon),
      parseFloat(lat),
      parseFloat(radius),
      'm',
      'WITHCOORD',
      'WITHDIST',
      'ASC'
    );

    const buses = [];
    for (const [busId, dist, [busLon, busLat]] of (nearbyBusIds || [])) {
      const info = await redisClient.hgetall(`bus:${busId}:info`);
      buses.push({
        busId,
        distance: parseFloat(dist),
        latitude: parseFloat(busLat),
        longitude: parseFloat(busLon),
        ...info,
      });
    }

    res.json({ buses, count: buses.length });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
