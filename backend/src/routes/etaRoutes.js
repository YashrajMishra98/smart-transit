const express = require('express');
const axios = require('axios');
const { redisClient } = require('../services/redisService');
const logger = require('../utils/logger');

const router = express.Router();
const ML_SERVICE_URL = process.env.ML_SERVICE_URL || 'http://localhost:8000';
const ETA_CACHE_TTL = 30; // seconds

// GET /api/eta/:busId/:stopId
router.get('/:busId/:stopId', async (req, res, next) => {
  try {
    const { busId, stopId } = req.params;
    const cacheKey = `eta:${busId}:${stopId}`;

    // Check Redis cache first
    const cached = await redisClient.get(cacheKey);
    if (cached) {
      return res.json({ ...JSON.parse(cached), source: 'cache' });
    }

    // Get current bus location
    const busLocation = await redisClient.get(`bus:location:${busId}`);
    if (!busLocation) {
      return res.status(404).json({ error: 'Bus is not currently active' });
    }

    const location = JSON.parse(busLocation);
    const busInfo = await redisClient.hgetall(`bus:${busId}:info`);

    // Get time features
    const now = new Date();
    const features = {
      bus_id: busId,
      stop_id: stopId,
      current_latitude: location.latitude,
      current_longitude: location.longitude,
      current_speed: location.speed,
      heading: location.heading,
      route_id: busInfo?.routeId,
      hour_of_day: now.getHours(),
      day_of_week: now.getDay(),
      is_peak_hour: (now.getHours() >= 7 && now.getHours() <= 9) || (now.getHours() >= 17 && now.getHours() <= 19),
    };

    // Call ML microservice
    let etaResult;
    try {
      const response = await axios.post(`${ML_SERVICE_URL}/predict/eta`, features, {
        timeout: 3000, // 3 second timeout
      });
      etaResult = response.data;
    } catch (mlError) {
      // Fallback: simple distance-based estimate
      logger.warn(`ML service unavailable, using fallback ETA: ${mlError.message}`);
      etaResult = {
        eta_minutes: null,
        confidence: 0,
        method: 'fallback',
        error: 'ML service unavailable',
      };
    }

    const result = {
      busId,
      stopId,
      ...etaResult,
      timestamp: Date.now(),
    };

    // Cache the result
    await redisClient.setex(cacheKey, ETA_CACHE_TTL, JSON.stringify(result));

    res.json({ ...result, source: 'live' });
  } catch (e) { next(e); }
});

// POST /api/eta/batch - Get ETAs for multiple stops
router.post('/batch', async (req, res, next) => {
  try {
    const { busId, stopIds } = req.body;
    if (!busId || !Array.isArray(stopIds)) {
      return res.status(400).json({ error: 'busId and stopIds array required' });
    }

    const etas = await Promise.all(
      stopIds.map(async (stopId) => {
        const cacheKey = `eta:${busId}:${stopId}`;
        const cached = await redisClient.get(cacheKey);
        return cached ? { stopId, ...JSON.parse(cached) } : { stopId, eta_minutes: null };
      })
    );

    res.json({ etas });
  } catch (e) { next(e); }
});

module.exports = router;
