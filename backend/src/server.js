require('dotenv').config();
const http = require('http');
const app = require('./app');
const { initializeSocket } = require('./services/socketService');
const { connectRedis } = require('./services/redisService');
const { connectMongoDB } = require('./services/mongoService');
const logger = require('./utils/logger');

const PORT = process.env.PORT || 5000;

const server = http.createServer(app);

// Initialize Socket.io
initializeSocket(server);

async function startServer() {
  try {
    // Connect to databases
    await connectMongoDB();
    await connectRedis();

    server.listen(PORT, () => {
      logger.info(`🚌 Smart Transit Server running on port ${PORT}`);
      logger.info(`📡 WebSocket server ready`);
      logger.info(`🌍 Environment: ${process.env.NODE_ENV}`);
    });
  } catch (error) {
    logger.error('Failed to start server:', error);
    process.exit(1);
  }
}

// Graceful shutdown
process.on('SIGTERM', () => {
  logger.info('SIGTERM signal received. Closing HTTP server...');
  server.close(() => {
    logger.info('HTTP server closed');
    process.exit(0);
  });
});

process.on('unhandledRejection', (reason, promise) => {
  logger.error('Unhandled Rejection at:', promise, 'reason:', reason);
});

startServer();
