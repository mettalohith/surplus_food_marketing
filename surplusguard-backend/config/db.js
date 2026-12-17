import mongoose from 'mongoose';

/**
 * Connect to MongoDB using MONGO_URI from environment variables.
 * Also detects whether the connected MongoDB deployment supports multi-document transactions.
 */
let transactionsSupported = false;

export const isTransactionSupported = () => transactionsSupported;

/**
 * Execute work inside a MongoDB transaction when running on a replica set / mongos,
 * or execute directly with session=null on standalone MongoDB instances.
 * Note: atomic conditional updates ($gte checks) should always be used regardless so
 * standalone and replica-set deployments are both race-condition safe.
 */
export const runInTransaction = async (workFn) => {
  if (!transactionsSupported) {
    return workFn(null);
  }

  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await workFn(session);
    });
    return result;
  } catch (err) {
    if (
      err?.message?.includes('Transaction numbers are only allowed on a replica set') ||
      err?.code === 20
    ) {
      transactionsSupported = false;
      return workFn(null);
    }
    throw err;
  } finally {
    await session.endSession();
  }
};

export const connectDB = async (rawUri = process.env.MONGO_URI || process.env.MONGODB_URI) => {
  const uri = String(rawUri || '')
    .trim()
    .replace(/^['"]|['"]$/g, '');
  if (!uri) {
    throw new Error('MONGO_URI (or MONGODB_URI) environment variable is not defined');
  }

  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  const conn = await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 8000,
    connectTimeoutMS: 8000,
    maxPoolSize: 10,
    family: 4,
  });

  try {
    const admin = conn.connection.db.admin();
    const hello = await admin.command({ hello: 1 });
    transactionsSupported = Boolean(hello.setName || hello.msg === 'isdbgrid');
  } catch {
    transactionsSupported = false;
  }

  return conn;
};

export default connectDB;
