const webpush = require('web-push');
const logger = require('../utils/logger');

// Configure VAPID keys
if (process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) {
  webpush.setVapidDetails(
    process.env.VAPID_EMAIL || 'mailto:admin@smarttransit.com',
    process.env.VAPID_PUBLIC_KEY,
    process.env.VAPID_PRIVATE_KEY
  );
}

/**
 * Send a push notification to a subscribed client
 */
async function sendPushNotification(subscription, payload) {
  if (!process.env.VAPID_PUBLIC_KEY) {
    logger.warn('VAPID keys not configured - push notifications disabled');
    return;
  }

  try {
    const notificationPayload = JSON.stringify({
      title: payload.title || 'Smart Transit',
      body: payload.body || '',
      icon: '/icons/bus-icon-192.png',
      badge: '/icons/badge-72.png',
      vibrate: [200, 100, 200],
      data: payload.data || {},
      actions: payload.actions || [
        { action: 'view', title: 'Track Bus' },
        { action: 'dismiss', title: 'Dismiss' },
      ],
      timestamp: Date.now(),
    });

    await webpush.sendNotification(subscription, notificationPayload);
    logger.info(`Push notification sent to endpoint: ${subscription.endpoint?.slice(-20)}`);
  } catch (error) {
    if (error.statusCode === 410) {
      logger.info('Push subscription expired - removing');
      // TODO: Remove expired subscription from database
    } else {
      logger.error('Push notification error:', error.message);
    }
  }
}

/**
 * Send bulk notifications (for route alerts, service disruptions, etc.)
 */
async function sendBulkNotifications(subscriptions, payload) {
  const results = await Promise.allSettled(
    subscriptions.map(sub => sendPushNotification(sub, payload))
  );

  const succeeded = results.filter(r => r.status === 'fulfilled').length;
  const failed = results.filter(r => r.status === 'rejected').length;
  logger.info(`Bulk push: ${succeeded} sent, ${failed} failed`);

  return { succeeded, failed };
}

module.exports = { sendPushNotification, sendBulkNotifications };
