const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const { redisClient } = require('./redisService');
const { checkGeofences } = require('./geofenceService');
const { sendPushNotification } = require('./pushNotificationService');
const logger = require('../utils/logger');

let io;

const ACTIVE_BUSES_KEY = 'active_buses';
const BUS_LOCATION_PREFIX = 'bus:location:';
const GPS_CACHE_TTL = parseInt(process.env.GPS_CACHE_TTL) || 30;

/**
 * Initialize Socket.io with the HTTP server
 */
function initializeSocket(server) {
  io = new Server(server, {
    cors: {
      origin: process.env.FRONTEND_URL || 'http://localhost:3000',
      methods: ['GET', 'POST'],
      credentials: true,
    },
    transports: ['websocket', 'polling'],
    pingTimeout: 60000,
    pingInterval: 25000,
  });

  // Authentication middleware for socket connections
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth.token || socket.handshake.headers.authorization?.split(' ')[1];
      if (!token) {
        return next(new Error('Authentication token required'));
      }

      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      socket.user = decoded;
      next();
    } catch (error) {
      logger.warn(`Socket auth failed: ${error.message}`);
      next(new Error('Invalid authentication token'));
    }
  });

  io.on('connection', (socket) => {
    const { userId, role } = socket.user;
    logger.info(`Client connected: ${userId} (${role}) - Socket: ${socket.id}`);

    // Join role-specific rooms
    socket.join(`role:${role}`);
    socket.join(`user:${userId}`);

    // ─── DRIVER EVENTS ───────────────────────────────────────────────────────

    if (role === 'driver') {
      socket.on('driver:location_update', async (data) => {
        try {
          await handleDriverLocationUpdate(socket, data);
        } catch (err) {
          logger.error('Error handling location update:', err);
          socket.emit('error', { message: 'Failed to process location update' });
        }
      });

      socket.on('driver:start_route', async (data) => {
        const { busId, routeId } = data;
        socket.busId = busId;
        socket.join(`bus:${busId}`);
        socket.join(`route:${routeId}`);

        // Mark bus as active in Redis
        await redisClient.sadd(ACTIVE_BUSES_KEY, busId);
        await redisClient.hset(`bus:${busId}:info`, {
          driverId: userId,
          routeId,
          status: 'active',
          startTime: Date.now(),
        });

        // Notify passengers subscribed to this route
        io.to(`route:${routeId}`).emit('bus:activated', {
          busId,
          routeId,
          timestamp: Date.now(),
        });

        logger.info(`Driver ${userId} started route ${routeId} with bus ${busId}`);
      });

      socket.on('driver:end_route', async () => {
        if (socket.busId) {
          await handleDriverDisconnect(socket);
        }
      });
    }

    // ─── PASSENGER EVENTS ────────────────────────────────────────────────────

    if (role === 'passenger') {
      socket.on('passenger:subscribe_route', async ({ routeId }) => {
        socket.join(`route:${routeId}`);
        logger.info(`Passenger ${userId} subscribed to route ${routeId}`);

        // Send current active buses on this route
        const activeBuses = await getActiveBusesForRoute(routeId);
        socket.emit('route:active_buses', { routeId, buses: activeBuses });
      });

      socket.on('passenger:unsubscribe_route', ({ routeId }) => {
        socket.leave(`route:${routeId}`);
      });

      socket.on('passenger:set_geofence', async ({ busId, radius, targetStop }) => {
        // Store geofence data for this user
        await redisClient.setex(
          `geofence:${userId}:${busId}`,
          3600,
          JSON.stringify({ radius: radius || 500, targetStop, userId, socketId: socket.id })
        );
        socket.emit('geofence:set', { busId, radius, targetStop });
      });
    }

    // ─── ADMIN EVENTS ────────────────────────────────────────────────────────

    if (role === 'admin') {
      socket.join('admin:dashboard');

      // Send current fleet status on connect
      sendFleetStatus(socket);

      socket.on('admin:request_fleet_status', () => {
        sendFleetStatus(socket);
      });
    }

    // ─── SHARED EVENTS ───────────────────────────────────────────────────────

    socket.on('disconnect', async (reason) => {
      logger.info(`Client disconnected: ${userId} (${role}) - Reason: ${reason}`);
      if (role === 'driver' && socket.busId) {
        await handleDriverDisconnect(socket);
      }
    });

    socket.on('error', (error) => {
      logger.error(`Socket error for ${userId}:`, error);
    });
  });

  logger.info('✅ Socket.io initialized');
  return io;
}

/**
 * Handle real-time GPS location updates from drivers
 */
async function handleDriverLocationUpdate(socket, data) {
  const { busId, latitude, longitude, speed, heading, accuracy, timestamp } = data;

  if (!busId || latitude === undefined || longitude === undefined) {
    return socket.emit('error', { message: 'Invalid location data' });
  }

  // Validate coordinate ranges
  if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) {
    return socket.emit('error', { message: 'Invalid coordinate values' });
  }

  const locationData = {
    busId,
    latitude,
    longitude,
    speed: speed || 0,
    heading: heading || 0,
    accuracy: accuracy || 0,
    timestamp: timestamp || Date.now(),
    driverId: socket.user.userId,
  };

  // 1. Cache in Redis with TTL (fast retrieval)
  const redisKey = `${BUS_LOCATION_PREFIX}${busId}`;
  await redisClient.setex(redisKey, GPS_CACHE_TTL, JSON.stringify(locationData));

  // 2. Update geospatial index in Redis for proximity queries
  await redisClient.geoadd('fleet:geo', longitude, latitude, busId);

  // 3. Broadcast to all passengers subscribed to this bus/route
  io.to(`bus:${busId}`).emit('bus:location_update', locationData);

  // 4. Broadcast to admin dashboard
  io.to('admin:dashboard').emit('fleet:location_update', locationData);

  // 5. Check geofences asynchronously (non-blocking)
  checkGeofences(busId, latitude, longitude).then(async (triggeredGeofences) => {
    for (const geofence of triggeredGeofences) {
      // Send real-time socket notification
      io.to(`user:${geofence.userId}`).emit('geofence:triggered', {
        busId,
        message: `Bus ${busId} is approaching ${geofence.targetStop}`,
        distance: geofence.distance,
        estimatedArrival: geofence.eta,
      });

      // Send push notification to offline users
      if (geofence.pushSubscription) {
        await sendPushNotification(geofence.pushSubscription, {
          title: '🚌 Bus Approaching!',
          body: `Your bus is ${Math.round(geofence.distance)}m away from ${geofence.targetStop}`,
          data: { busId, url: `/tracking/${busId}` },
        });
      }
    }
  }).catch(err => logger.error('Geofence check error:', err));

  // 6. Acknowledge receipt to driver (minimal payload)
  socket.emit('location:ack', { timestamp: Date.now() });
}

/**
 * Handle driver disconnection / end of route
 */
async function handleDriverDisconnect(socket) {
  const { busId } = socket;
  const { userId } = socket.user;

  if (!busId) return;

  try {
    // Remove from active buses set
    await redisClient.srem(ACTIVE_BUSES_KEY, busId);
    await redisClient.del(`${BUS_LOCATION_PREFIX}${busId}`);
    await redisClient.del(`bus:${busId}:info`);
    await redisClient.zrem('fleet:geo', busId);

    // Get route info before clearing
    const busInfo = await redisClient.hgetall(`bus:${busId}:info`);
    const routeId = busInfo?.routeId;

    if (routeId) {
      io.to(`route:${routeId}`).emit('bus:deactivated', {
        busId,
        routeId,
        timestamp: Date.now(),
      });
    }

    io.to('admin:dashboard').emit('fleet:bus_offline', { busId, driverId: userId });

    logger.info(`Bus ${busId} deactivated - Driver ${userId} disconnected`);
  } catch (error) {
    logger.error(`Error handling driver disconnect for bus ${busId}:`, error);
  }
}

/**
 * Get all active buses on a specific route from Redis
 */
async function getActiveBusesForRoute(routeId) {
  try {
    const activeBusIds = await redisClient.smembers(ACTIVE_BUSES_KEY);
    const buses = [];

    for (const busId of activeBusIds) {
      const busInfo = await redisClient.hgetall(`bus:${busId}:info`);
      if (busInfo?.routeId === routeId) {
        const location = await redisClient.get(`${BUS_LOCATION_PREFIX}${busId}`);
        if (location) {
          buses.push({ ...busInfo, ...JSON.parse(location) });
        }
      }
    }

    return buses;
  } catch (error) {
    logger.error('Error fetching active buses:', error);
    return [];
  }
}

/**
 * Send fleet status to admin dashboard
 */
async function sendFleetStatus(socket) {
  try {
    const activeBusIds = await redisClient.smembers(ACTIVE_BUSES_KEY);
    const fleet = [];

    for (const busId of activeBusIds) {
      const location = await redisClient.get(`${BUS_LOCATION_PREFIX}${busId}`);
      const info = await redisClient.hgetall(`bus:${busId}:info`);
      if (location) {
        fleet.push({ ...JSON.parse(location), ...info, busId });
      }
    }

    socket.emit('admin:fleet_status', {
      activeBuses: fleet.length,
      fleet,
      timestamp: Date.now(),
    });
  } catch (error) {
    logger.error('Error sending fleet status:', error);
  }
}

/**
 * Broadcast to specific room (used by other services)
 */
function broadcastToRoom(room, event, data) {
  if (io) {
    io.to(room).emit(event, data);
  }
}

/**
 * Get Socket.io instance
 */
function getIO() {
  if (!io) throw new Error('Socket.io not initialized');
  return io;
}

module.exports = { initializeSocket, broadcastToRoom, getIO };
