const Redis = require('ioredis');
const logger = require('../utils/logger');

let redisClient;
let redisSubscriber;

async function connectRedis() {
  const config = {
    host: process.env.REDIS_HOST || 'localhost',
    port: parseInt(process.env.REDIS_PORT) || 6379,
    password: process.env.REDIS_PASSWORD || undefined,
    retryStrategy: (times) => {
      const delay = Math.min(times * 50, 2000);
      logger.warn(`Redis reconnect attempt ${times}, next attempt in ${delay}ms`);
      return delay;
    },
    maxRetriesPerRequest: 3,
    lazyConnect: true,
  };

  redisClient = new Redis(config);
  redisSubscriber = new Redis(config);

  redisClient.on('connect', () => logger.info('✅ Redis connected'));
  redisClient.on('error', (err) => logger.error('Redis error:', err.message));
  redisClient.on('reconnecting', () => logger.warn('Redis reconnecting...'));

  await redisClient.connect().catch(() => {
    logger.warn('⚠️  Redis not available - running in degraded mode (location caching disabled)');
  });

  return redisClient;
}

function getRedisClient() {
  return redisClient;
}

module.exports = { connectRedis, redisClient: new Proxy({}, {
  get(_, prop) {
    if (!redisClient) {
      // Return no-op for all Redis calls if not connected
      return (...args) => Promise.resolve(null);
    }
    const val = redisClient[prop];
    return typeof val === 'function' ? val.bind(redisClient) : val;
  }
}), getRedisClient };
