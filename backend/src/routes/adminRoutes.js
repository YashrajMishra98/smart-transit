const express = require('express');
const { User, Bus, Route, LocationHistory, ETALog } = require('../models');
const { requireRole } = require('../middleware/auth');
const { redisClient } = require('../services/redisService');

const router = express.Router();

// All admin routes require admin role
router.use(requireRole('admin'));

// GET /api/admin/dashboard - Main dashboard stats
router.get('/dashboard', async (req, res, next) => {
  try {
    const [totalBuses, activeBusIds, totalRoutes, totalUsers, recentETALogs] = await Promise.all([
      Bus.countDocuments(),
      redisClient.smembers('active_buses'),
      Route.countDocuments({ isActive: true }),
      User.countDocuments({ isActive: true }),
      ETALog.find().sort('-createdAt').limit(100).lean(),
    ]);

    // Calculate average ETA accuracy
    const avgAccuracy = recentETALogs.length > 0
      ? recentETALogs.reduce((sum, log) => sum + (log.accuracy || 0), 0) / recentETALogs.length
      : 0;

    // Get live fleet data
    const liveFleet = [];
    for (const busId of activeBusIds) {
      const loc = await redisClient.get(`bus:location:${busId}`);
      const info = await redisClient.hgetall(`bus:${busId}:info`);
      if (loc) {
        liveFleet.push({ busId, ...JSON.parse(loc), ...info });
      }
    }

    res.json({
      stats: {
        totalBuses,
        activeBuses: activeBusIds.length,
        inactiveBuses: totalBuses - activeBusIds.length,
        totalRoutes,
        totalUsers,
        avgETAAccuracy: Math.round(avgAccuracy),
      },
      liveFleet,
      timestamp: Date.now(),
    });
  } catch (e) { next(e); }
});

// GET /api/admin/analytics/bottlenecks - Traffic bottleneck analysis
router.get('/analytics/bottlenecks', async (req, res, next) => {
  try {
    const { hours = 24 } = req.query;
    const since = new Date(Date.now() - hours * 60 * 60 * 1000);

    // Analyze historical speed data for low-speed corridors
    const slowSegments = await LocationHistory.aggregate([
      { $match: { timestamp: { $gte: since }, speed: { $gt: 0 } } },
      {
        $bucket: {
          groupBy: {
            $concat: [
              { $toString: { $round: [{ $divide: ['$latitude', 0.005] }, 0] } },
              ',',
              { $toString: { $round: [{ $divide: ['$longitude', 0.005] }, 0] } },
            ]
          },
          boundaries: [],
          default: 'other',
          output: {
            avgSpeed: { $avg: '$speed' },
            count: { $sum: 1 },
            lat: { $avg: '$latitude' },
            lon: { $avg: '$longitude' },
          }
        }
      },
      { $match: { avgSpeed: { $lt: 10 } } }, // < 10 km/h considered congested
      { $sort: { avgSpeed: 1 } },
      { $limit: 20 },
    ]);

    res.json({
      bottlenecks: slowSegments,
      analysisWindow: `${hours} hours`,
      timestamp: Date.now(),
    });
  } catch (e) { next(e); }
});

// GET /api/admin/analytics/route-performance
router.get('/analytics/route-performance', async (req, res, next) => {
  try {
    const routes = await Route.find({ isActive: true }).select('routeNumber name');
    const performance = [];

    for (const route of routes) {
      const activeBusIds = await redisClient.smembers('active_buses');
      let activeBusCount = 0;

      for (const busId of activeBusIds) {
        const info = await redisClient.hgetall(`bus:${busId}:info`);
        if (info?.routeId === route._id.toString()) activeBusCount++;
      }

      performance.push({
        routeId: route._id,
        routeNumber: route.routeNumber,
        name: route.name,
        activeBuses: activeBusCount,
      });
    }

    res.json({ routes: performance });
  } catch (e) { next(e); }
});

// POST /api/admin/users - Create driver or admin user
router.post('/users', async (req, res, next) => {
  try {
    const { name, email, password, role, phone } = req.body;
    if (!['driver', 'admin', 'passenger'].includes(role)) {
      return res.status(400).json({ error: 'Invalid role' });
    }
    const user = await User.create({ name, email, password, role, phone });
    res.status(201).json({ user: user.toJSON() });
  } catch (e) { next(e); }
});

// GET /api/admin/users
router.get('/users', async (req, res, next) => {
  try {
    const { role, page = 1, limit = 20 } = req.query;
    const filter = role ? { role } : {};
    const users = await User.find(filter)
      .skip((page - 1) * limit)
      .limit(parseInt(limit))
      .select('-password');
    const total = await User.countDocuments(filter);
    res.json({ users, total, page: parseInt(page), pages: Math.ceil(total / limit) });
  } catch (e) { next(e); }
});

module.exports = router;
