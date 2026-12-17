# SurplusGuard AI — Architecture, REST API & Deployment Guide

## 1. Deployment Structure (Vercel + Monorepo)

- **Frontend (`frontend/`)**: React 18, Vite 5, Tailwind CSS, React Router v6, ReactBits animations.
- **Backend (`surplusguard-backend/`)**: Node.js, Express, Mongoose (MongoDB), Vercel serverless adapter (`vercelHandler.js`).
- **Routing (`vercel.json`)**:
  - `/api/(.*)` -> `surplusguard-backend` (`vercelHandler.js`)
  - `/uploads/(.*)` -> `surplusguard-backend`
  - All non-asset SPA routes -> `frontend/index.html`

## 2. Environment Variables Required

### Backend (`surplusguard-backend/.env`)
- `MONGO_URI` (or `MONGODB_URI`) — MongoDB connection string
- `JWT_SECRET` — Strong secret for JWT access tokens and HMAC pickup digests
- `JWT_EXPIRES_IN` — Token lifetime (default `7d`)
- `CLIENT_URL` — Comma-separated allowed CORS origins (e.g., `http://localhost:5173`)
- `GEMINI_API_KEY` (`GEMINI_MODEL`, `GEMINI_VISION_MODEL`, `EMBEDDING_MODEL=gemini-embedding-001`) — Exclusive AI & embedding provider
- `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` — Persistent cloud image uploads (required when `VERCEL=1`)
- Zero-gateway **Pay at Pickup**, browser **Web Speech API**, **OpenStreetMap**, and **MongoDB notifications**: no third-party payment, email, or maps keys required.

### Frontend (`frontend/.env`)
- `VITE_API_URL` — `/api` in same-origin Vercel production, or `http://localhost:5000/api` in local dev.

## 3. REST API Versioning & OpenAPI Documentation

- Interactive OpenAPI Reference UI: `GET /api/docs` and `GET /api/v1/docs`
- OpenAPI 3.0.3 JSON Schema: `GET /api/docs.json` and `GET /api/v1/docs.json`
- Service Health Check: `GET /api/health` and `GET /api/v1/health`
- Versioned `/api/v1/...` routes run side-by-side with `/api/...` routes.

### Security & Payment Highlights
- **Pay at Pickup Workflow**: Discounted orders start in `paymentStatus: 'pending'`. Customers cannot mark orders paid; only the owning restaurant or an admin can confirm counter collection (`PATCH /api/v1/orders/:id/confirm-payment`, `PATCH /api/v1/payments/:orderId/confirm-pickup`, or OTP verification completion), recording immutable `paymentAuditHistory` and `AuditLog` entries.
- **Protected Pickup Credentials (`PickupCredential` collection)**: OTPs are hashed with HMAC-SHA256 (`codeHash`) and omitted from `Order` / `DonationRequest` list & detail APIs (`select: false` + `toJSON` transform). Only owning customers/NGOs can retrieve their credential via `/orders/:id/pickup-pass` or `/donations/:id/pickup-pass`.
- **OTP Brute-Force Lockout**: 5 failed verification attempts lock credential checks for 15 minutes (`HTTP 429`), alongside IP rate limiters.
- **Session Invalidation**: Changing or resetting a password increments `User.tokenVersion`, immediately invalidating older JWT sessions.
- **RAG Evaluation Dashboard**: Admins can run the 32-question evaluation suite (`POST /api/v1/admin/knowledge-base/evaluate`) measuring Precision@K, Recall@K, MRR, context relevance, grounding, citation accuracy, latency, and failed cases.

## 4. Local Development & Testing

```powershell
# Backend
cd surplusguard-backend
npm install
npm test
npm start

# Frontend
cd frontend
npm install
npm run build
npm run dev
```
