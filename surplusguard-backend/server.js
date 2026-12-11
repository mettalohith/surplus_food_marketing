import 'dotenv/config';
import app from './app.js';
import connectDB from './config/db.js';
import { configureCloudinary } from './config/cloudinary.js';
import { processListingExpirations } from './utils/notificationHelper.js';

const PORT = process.env.PORT || 5000;

const startServer = async () => {
  if (!process.env.JWT_SECRET) {
    console.error('Fatal Error: JWT_SECRET environment variable is missing.');
    process.exit(1);
  }

  await connectDB();
  configureCloudinary();
  console.log('Connected to MongoDB');

  // Run initial expiration sweep and schedule periodic background checks every 60 seconds
  try {
    await processListingExpirations();
  } catch (err) {
    console.warn('Initial listing expiration check warning:', err.message);
  }

  const expirationTimer = setInterval(() => {
    processListingExpirations().catch((err) => {
      console.warn('Scheduled listing expiration check warning:', err.message);
    });
  }, 60 * 1000);
  expirationTimer.unref();

  const server = app.listen(PORT, () => {
    console.log(`SurplusGuard server listening on port ${PORT} (${process.env.NODE_ENV || 'development'})`);
  });

  const shutdown = (signal) => {
    console.log(`${signal} received. Closing server gracefully...`);
    clearInterval(expirationTimer);
    server.close(() => {
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
};

startServer().catch((err) => {
  console.error('Failed to start SurplusGuard server:', err);
  process.exit(1);
});
