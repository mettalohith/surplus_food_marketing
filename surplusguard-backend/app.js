import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import path from 'path';

import { AppError } from './utils/apiResponse.js';
import { isDemoModeEnabled } from './utils/demoMode.js';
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
import activityRoutes from './routes/activityRoutes.js';
import pickupSlotRoutes from './routes/pickupSlotRoutes.js';
import waitlistRoutes from './routes/waitlistRoutes.js';
import locationRoutes from './routes/locationRoutes.js';
import uploadRoutes from './routes/uploadRoutes.js';
import { openApiSpec, renderSwaggerHtml } from './config/openapi.js';

const app = express();

// Trust Vercel / reverse proxy headers for accurate client IP & rate limiting
app.set('trust proxy', 1);

// Security headers (allow cross-origin static asset rendering when frontend/backend run on separate ports)
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);

// CORS configuration for React + Vite frontend (including automatic Vercel deployment origins)
const normalizeOrigin = (origin) => String(origin || '').trim().replace(/\/$/, '');
const allowedOrigins = (process.env.CLIENT_URL || 'http://localhost:5173,http://127.0.0.1:5173')
  .split(',')
  .map(normalizeOrigin)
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
    const originUrl = normalizeOrigin(vercelHost.startsWith('http') ? vercelHost : `https://${vercelHost}`);
    if (!allowedOrigins.includes(originUrl)) {
      allowedOrigins.push(originUrl);
    }
  }
}

app.use((req, res, next) => {
  const reqHost = req.headers['x-forwarded-host'] || req.headers.host;
  return cors({
    origin: (origin, callback) => {
      const normalized = normalizeOrigin(origin);
      if (!origin || allowedOrigins.includes(normalized)) {
        return callback(null, true);
      }
      try {
        const originHost = new URL(normalized).host;
        if (reqHost && originHost === reqHost) {
          return callback(null, true);
        }
      } catch {
        // Invalid origin URL
      }
      return callback(new AppError('Not allowed by CORS', 403));
    },
    credentials: true,
  })(req, res, next);
});

// Body parsers & cookie parser (preserve rawBody buffer for webhook HMAC signature verification)
app.use(
  express.json({
    limit: '1mb',
    verify: (req, _res, buf) => {
      req.rawBody = buf;
    },
  })
);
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

  const otpLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 30,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      message: 'Too many OTP verification attempts, please try again later.',
      data: null,
    },
  });

  app.use(['/api', '/api/v1'], apiLimiter);
  app.use(['/api/auth/login', '/api/v1/auth/login'], authLimiter);
  app.use(['/api/auth/register', '/api/v1/auth/register'], authLimiter);
  app.use(['/api/auth/forgot-password', '/api/v1/auth/forgot-password'], authLimiter);
  app.use(['/api/orders/:id/verify-pickup', '/api/v1/orders/:id/verify-pickup'], otpLimiter);
  app.use(['/api/donations/:id/verify-pickup', '/api/v1/donations/:id/verify-pickup'], otpLimiter);
}

// Local development upload fallback static serving (uses /tmp/uploads on Vercel serverless)
const uploadsBaseDir = process.env.VERCEL
  ? path.join('/tmp', 'uploads')
  : path.resolve(process.cwd(), 'uploads');
app.use('/uploads', express.static(uploadsBaseDir));

// Health check & OpenAPI documentation
const healthHandler = (_req, res) => {
  res.status(200).json({
    success: true,
    message: 'SurplusGuard API is running',
    data: {
      status: 'ok',
      version: '1.1.0',
      demoMode: isDemoModeEnabled(),
      timestamp: new Date().toISOString(),
    },
  });
};

app.get('/api/health', healthHandler);
app.get('/api/v1/health', healthHandler);

app.get('/api/docs.json', (_req, res) => res.status(200).json(openApiSpec));
app.get('/api/v1/docs.json', (_req, res) => res.status(200).json(openApiSpec));
app.get('/api/docs', (_req, res) => res.status(200).type('html').send(renderSwaggerHtml('/api/docs.json')));
app.get('/api/v1/docs', (_req, res) => res.status(200).type('html').send(renderSwaggerHtml('/api/v1/docs.json')));

// Mount API routes cleanly on both /api and versioned /api/v1
const mountApiRoutes = (prefix) => {
  app.use(`${prefix}/auth`, authRoutes);
  app.use(`${prefix}/users`, userRoutes);
  app.use(`${prefix}/ngo`, userRoutes);
  app.use(`${prefix}/restaurants`, restaurantRoutes);
  app.use(`${prefix}/food`, foodRoutes);
  app.use(`${prefix}/listings`, foodRoutes);
  app.use(`${prefix}/orders`, orderRoutes);
  app.use(`${prefix}/donations`, donationRoutes);
  app.use(`${prefix}/payments`, paymentRoutes);
  app.use(`${prefix}/notifications`, notificationRoutes);
  app.use(`${prefix}/reviews`, reviewRoutes);
  app.use(`${prefix}/complaints`, complaintRoutes);
  app.use(`${prefix}/issues`, complaintRoutes);
  app.use(`${prefix}/admin/knowledge-base`, knowledgeBaseRoutes);
  app.use(`${prefix}/admin`, adminRoutes);
  app.use(`${prefix}/ai`, aiRoutes);
  app.use(`${prefix}/group-orders`, groupOrderRoutes);
  app.use(`${prefix}/groups`, groupOrderRoutes);
  app.use(`${prefix}/pickup-slots`, pickupSlotRoutes);
  app.use(`${prefix}/waitlist`, waitlistRoutes);
  app.use(`${prefix}/locations`, locationRoutes);
  app.use(`${prefix}/uploads`, uploadRoutes);
  app.use(`${prefix}/activity`, activityRoutes);
};

mountApiRoutes('/api/v1');
mountApiRoutes('/api');

// Centralized 404 & error handling
app.use(notFound);
app.use(errorHandler);

export default app;
