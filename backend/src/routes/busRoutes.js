// ============================================================
// busRoutes.js
// ============================================================
const express = require('express');
const { Bus, Route } = require('../models');
const { requireRole } = require('../middleware/auth');
const { redisClient } = require('../services/redisService');

const router = express.Router();

router.get('/', async (req, res, next) => {
  try {
    const { status, route } = req.query;
    const filter = {};
    if (status) filter.status = status;
    if (route) filter.assignedRoute = route;

    const buses = await Bus.find(filter)
      .populate('driver', 'name email phone')
      .populate('assignedRoute', 'routeNumber name color');

    res.json({ buses, count: buses.length });
  } catch (e) { next(e); }
});

router.get('/:id', async (req, res, next) => {
  try {
    const bus = await Bus.findById(req.params.id)
      .populate('driver', 'name email phone')
      .populate('assignedRoute');
    if (!bus) return res.status(404).json({ error: 'Bus not found' });

    const location = await redisClient.get(`bus:location:${req.params.id}`);
    res.json({ bus, liveLocation: location ? JSON.parse(location) : null });
  } catch (e) { next(e); }
});

router.post('/', requireRole('admin'), async (req, res, next) => {
  try {
    const bus = await Bus.create(req.body);
    res.status(201).json({ bus });
  } catch (e) { next(e); }
});

router.put('/:id', requireRole('admin'), async (req, res, next) => {
  try {
    const bus = await Bus.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
    if (!bus) return res.status(404).json({ error: 'Bus not found' });
    res.json({ bus });
  } catch (e) { next(e); }
});

router.delete('/:id', requireRole('admin'), async (req, res, next) => {
  try {
    await Bus.findByIdAndDelete(req.params.id);
    res.json({ message: 'Bus deleted' });
  } catch (e) { next(e); }
});

module.exports = router;
