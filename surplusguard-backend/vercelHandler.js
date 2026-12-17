import express from 'express';
import mongoose from 'mongoose';
import app from './app.js';
import connectDB from './config/db.js';
import { configureCloudinary } from './config/cloudinary.js';

let dbConnectPromise = null;
let cloudinaryConfigured = false;

mongoose.connection.on('disconnected', () => {
  dbConnectPromise = null;
});

const ensureConnected = async () => {
  if (!cloudinaryConfigured) {
    configureCloudinary();
    cloudinaryConfigured = true;
  }

  if (mongoose.connection.readyState === 1) {
    return;
  }

  if (!dbConnectPromise) {
    dbConnectPromise = connectDB().catch((err) => {
      dbConnectPromise = null;
      throw err;
    });
  }

  await dbConnectPromise;
};

const classifyDbError = (err) => {
  const raw = String(err?.message || '');
  const lower = raw.toLowerCase();

  if (lower.includes('not defined')) {
    return {
      code: 'DB_URI_MISSING',
      message: 'Database configuration missing: set MONGO_URI in Vercel Environment Variables.',
    };
  }
  if (lower.includes('bad auth') || lower.includes('authentication failed')) {
    return {
      code: 'DB_AUTH_FAILED',
      message: 'MongoDB authentication failed. Verify the database username and password in Vercel MONGO_URI.',
    };
  }
  if (
    err?.name === 'MongooseServerSelectionError' ||
    lower.includes('timed out') ||
    lower.includes('econnrefused') ||
    lower.includes('enotfound') ||
    lower.includes('ssl') ||
    lower.includes('tls')
  ) {
    return {
      code: 'DB_NETWORK_BLOCKED',
      message:
        'MongoDB Atlas unreachable from Vercel. Ensure Atlas Network Access allows 0.0.0.0/0 and verify MONGO_URI.',
    };
  }
  return {
    code: 'DB_CONNECTION_ERROR',
    message: 'Database connection error. Check MONGO_URI/MONGODB_URI and Atlas Network Access.',
  };
};

const serverlessApp = express();

serverlessApp.use(async (_req, res, next) => {
  try {
    await ensureConnected();
    return next();
  } catch (err) {
    const classified = classifyDbError(err);
    console.error(`Vercel serverless DB connection error [${classified.code}]:`, err?.name || 'Error');
    return res.status(500).json({
      success: false,
      code: classified.code,
      message: classified.message,
      data: {
        errorType: err?.name || 'Error',
        mongoUriConfigured: Boolean((process.env.MONGO_URI || process.env.MONGODB_URI || '').trim()),
        jwtSecretConfigured: Boolean((process.env.JWT_SECRET || '').trim()),
      },
    });
  }
});

serverlessApp.use(app);

export default serverlessApp;
