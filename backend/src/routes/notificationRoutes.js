// notificationRoutes.js
const express = require('express');
const { User } = require('../models');
const { sendPushNotification } = require('../services/pushNotificationService');
const { setGeofence, removeGeofence } = require('../services/geofenceService');
const { redisClient } = require('../services/redisService');

const notifRouter = express.Router();

notifRouter.post('/subscribe', async (req, res, next) => {
  try {
    const { subscription } = req.body;
    const userId = req.user.userId;
    await redisClient.setex(`push:subscription:${userId}`, 86400 * 7, JSON.stringify(subscription));
    await User.findByIdAndUpdate(userId, { pushSubscription: subscription });
    res.json({ message: 'Push subscription saved' });
  } catch (e) { next(e); }
});

notifRouter.delete('/unsubscribe', async (req, res, next) => {
  try {
    await redisClient.del(`push:subscription:${req.user.userId}`);
    await User.findByIdAndUpdate(req.user.userId, { $unset: { pushSubscription: 1 } });
    res.json({ message: 'Push subscription removed' });
  } catch (e) { next(e); }
});

notifRouter.post('/geofence', async (req, res, next) => {
  try {
    const { busId, latitude, longitude, radius, stopName } = req.body;
    const geofence = await setGeofence(
      req.user.userId,
      busId,
      { latitude, longitude, name: stopName },
      radius
    );
    res.json({ geofence });
  } catch (e) { next(e); }
});

notifRouter.delete('/geofence/:busId', async (req, res, next) => {
  try {
    await removeGeofence(req.user.userId, req.params.busId);
    res.json({ message: 'Geofence removed' });
  } catch (e) { next(e); }
});

module.exports = notifRouter;
