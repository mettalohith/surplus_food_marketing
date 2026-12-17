import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { connectDB } from '../config/db.js';

let mongoServer = null;

export const setupTestDB = async () => {
  process.env.NODE_ENV = 'test';
  process.env.DEMO_MODE = 'false';
  process.env.JWT_SECRET = process.env.JWT_SECRET || 'test_jwt_secret_key_for_jest';
  process.env.JWT_EXPIRES_IN = '1d';
  delete process.env.CLOUDINARY_CLOUD_NAME;
  delete process.env.CLOUDINARY_API_KEY;
  delete process.env.CLOUDINARY_API_SECRET;

  if (process.env.MONGO_URI_TEST) {
    await connectDB(process.env.MONGO_URI_TEST);
    return;
  }

  try {
    mongoServer = await MongoMemoryServer.create();
    await connectDB(mongoServer.getUri());
  } catch {
    await connectDB('mongodb://127.0.0.1:27017/surplusguard_test');
  }
};

export const clearTestDB = async () => {
  const collections = mongoose.connection.collections;
  for (const key of Object.keys(collections)) {
    await collections[key].deleteMany({});
  }
};

export const teardownTestDB = async () => {
  await mongoose.connection.dropDatabase().catch(() => {});
  await mongoose.disconnect();
  if (mongoServer) {
    await mongoServer.stop();
  }
};
