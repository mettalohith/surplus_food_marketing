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

const serverlessApp = express();

serverlessApp.use(async (_req, res, next) => {
  try {
    await ensureConnected();
    return next();
  } catch (err) {
    console.error('Vercel serverless DB connection error:', err.message);
    return res.status(500).json({
      success: false,
      message: 'Database connection error. Check MONGO_URI/MONGODB_URI and Atlas Network Access.',
      data: null,
    });
  }
});

serverlessApp.use(app);

export default serverlessApp;
