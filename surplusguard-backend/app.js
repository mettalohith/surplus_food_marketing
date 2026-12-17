import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import path from 'path';

import { sanitizeRequest } from './middleware/validateMiddleware.js';
import { notFound, errorHandler } from './middleware/errorMiddleware.js';

import authRoutes from './routes/authRoutes.js';
import userRoutes from './routes/userRoutes.js';
import restaurantRoutes from './routes/restaurantRoutes.js';
import foodRoutes from './routes/foodRoutes.js';
import orderRoutes from './routes/orderRoutes.js';
import donationRoutes from './routes/donationRoutes.js';
import paymentRoutes from './routes/paymentRoutes.js';
import notificationRoutes from './routes/notificationRoutes.js';
import reviewRoutes from './routes/reviewRoutes.js';
import complaintRoutes from './routes/complaintRoutes.js';
import adminRoutes from './routes/adminRoutes.js';
import aiRoutes from './routes/aiRoutes.js';
import knowledgeBaseRoutes from './routes/knowledgeBaseRoutes.js';
import groupOrderRoutes from './routes/groupOrderRoutes.js';
import pickupSlotRoutes from './routes/pickupSlotRoutes.js';
import waitlistRoutes from './routes/waitlistRoutes.js';
import locationRoutes from './routes/locationRoutes.js';

const app = express();

// Trust Vercel / reverse proxy headers for accurate client IP & rate limiting
app.set('trust proxy', 1);

// Security headers
app.use(helmet());

// CORS configuration for React + Vite frontend (including automatic Vercel deployment origins)
const allowedOrigins = (process.env.CLIENT_URL || 'http://localhost:5173,http://127.0.0.1:5173')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);
if (allowedOrigins.includes('http://localhost:5173') && !allowedOrigins.includes('http://127.0.0.1:5173')) {
  allowedOrigins.push('http://127.0.0.1:5173');
}
for (const vercelHost of [
  process.env.VERCEL_URL,
  process.env.VERCEL_BRANCH_URL,
  process.env.VERCEL_PROJECT_PRODUCTION_URL,
]) {
  if (vercelHost) {
    const originUrl = vercelHost.startsWith('http') ? vercelHost : `https://${vercelHost}`;
    if (!allowedOrigins.includes(originUrl)) {
      allowedOrigins.push(originUrl);
    }
  }
}

app.use((req, res, next) => {
  const reqHost = req.headers['x-forwarded-host'] || req.headers.host;
  return cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      try {
        const originHost = new URL(origin).host;
        if (reqHost && originHost === reqHost) {
          return callback(null, true);
        }
      } catch {
        // Invalid origin URL
      }
      return callback(new Error('Not allowed by CORS'));
    },
    credentials: true,
  })(req, res, next);
});

// Body parsers & cookie parser
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use(cookieParser());

// NoSQL operator sanitization
app.use(sanitizeRequest);

// Rate limiting (disabled during automated test runs)
if (process.env.NODE_ENV !== 'test') {
  const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 300,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      message: 'Too many requests from this IP, please try again later.',
      data: null,
    },
  });

  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 50,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      message: 'Too many authentication attempts, please try again later.',
      data: null,
    },
  });

  app.use('/api', apiLimiter);
  app.use('/api/auth/login', authLimiter);
  app.use('/api/auth/register', authLimiter);
  app.use('/api/auth/forgot-password', authLimiter);
}

// Local development upload fallback static serving (uses /tmp/uploads on Vercel serverless)
const uploadsBaseDir = process.env.VERCEL
  ? path.join('/tmp', 'uploads')
  : path.resolve(process.cwd(), 'uploads');
app.use('/uploads', express.static(uploadsBaseDir));

// Health check
app.get('/api/health', (_req, res) => {
  res.status(200).json({
    success: true,
    message: 'SurplusGuard API is running',
    data: {
      status: 'ok',
      timestamp: new Date().toISOString(),
    },
  });
});

// Mount API routes
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/restaurants', restaurantRoutes);
app.use('/api/food', foodRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/donations', donationRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/reviews', reviewRoutes);
app.use('/api/complaints', complaintRoutes);
app.use('/api/admin/knowledge-base', knowledgeBaseRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/group-orders', groupOrderRoutes);
app.use('/api/pickup-slots', pickupSlotRoutes);
app.use('/api/waitlist', waitlistRoutes);
app.use('/api/locations', locationRoutes);

// Centralized 404 & error handling
app.use(notFound);
app.use(errorHandler);

export default app;
