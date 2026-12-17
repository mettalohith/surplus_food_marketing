import mongoose from 'mongoose';
import connectDB from '../config/db.js';
import User from '../models/User.js';

/**
 * Idempotent admin account bootstrap.
 * - Preserves any existing admin account with matching ADMIN_EMAIL without touching password hashes.
 * - Refuses to silently promote a non-admin account sharing the configured ADMIN_EMAIL.
 * - Creates the admin account cleanly with User pre-save hashing if missing.
 * - Never prints passwords in logs.
 */
export const bootstrapAdmin = async () => {
  if (mongoose.connection.readyState !== 1) {
    await connectDB();
  }

  const adminName = String(process.env.ADMIN_NAME || 'SurplusGuard Administrator').trim();
  const adminEmail = String(process.env.ADMIN_EMAIL || 'admin@surplusguard.ai')
    .trim()
    .toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD;

  const existing = await User.findOne({ email: adminEmail }).select(
    'name email role accountStatus verificationStatus isVerified isDemo createdAt'
  );

  if (existing) {
    if (existing.role !== 'admin') {
      return {
        status: 'conflict_non_admin',
        preserved: true,
        email: adminEmail,
        existingRole: existing.role,
        message: `Account ${adminEmail} already exists with role '${existing.role}'. Refusing to silently promote.`,
      };
    }

    return {
      status: 'preserved',
      preserved: true,
      email: existing.email,
      userId: existing._id.toString(),
      accountStatus: existing.accountStatus,
      verificationStatus: existing.verificationStatus,
      message: 'Existing admin account preserved cleanly.',
    };
  }

  if (!adminPassword || String(adminPassword).length < 6) {
    throw new Error(
      'ADMIN_PASSWORD environment variable (minimum 6 characters) is required to bootstrap admin account.'
    );
  }

  const created = await User.create({
    name: adminName,
    email: adminEmail,
    phone: '+91-9000000000',
    password: adminPassword,
    role: 'admin',
    address: 'SurplusGuard Command Center, Vijayawada, AP',
    location: { type: 'Point', coordinates: [80.648, 16.5062] },
    isVerified: true,
    verificationStatus: 'verified',
    accountStatus: 'active',
    isDemo: true,
  });

  return {
    status: 'created',
    preserved: false,
    email: created.email,
    userId: created._id.toString(),
    accountStatus: created.accountStatus,
    verificationStatus: created.verificationStatus,
    message: 'New dedicated admin account created cleanly.',
  };
};

const runCli = async () => {
  await import('dotenv/config');
  try {
    const result = await bootstrapAdmin();
    console.log('Admin Bootstrap Result:', {
      status: result.status,
      preserved: result.preserved,
      email: result.email,
      message: result.message,
    });
    if (result.status === 'conflict_non_admin') {
      process.exitCode = 1;
    }
  } finally {
    await mongoose.disconnect().catch(() => {});
  }
};

if (process.argv[1]?.replace(/\\/g, '/').endsWith('/scripts/bootstrapAdmin.js')) {
  runCli().catch((err) => {
    console.error('Admin bootstrap failed:', err.message);
    process.exit(1);
  });
}
