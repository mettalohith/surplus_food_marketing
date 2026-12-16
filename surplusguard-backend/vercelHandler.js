import mongoose from 'mongoose';
import app from './app.js';
import connectDB from './config/db.js';
import { configureCloudinary } from './config/cloudinary.js';

let dbConnectPromise = null;
let cloudinaryConfigured = false;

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

export default async function handler(req, res) {
  try {
    await ensureConnected();
    return app(req, res);
  } catch (err) {
    console.error('Vercel serverless handler error:', err.message);
    return res.status(500).json({
      success: false,
      message: 'Database connection error. Check MONGO_URI and Atlas Network Access.',
      data: null,
    });
  }
}
