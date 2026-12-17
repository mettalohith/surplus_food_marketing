# SurplusGuard AI — Zero-Budget Architecture & Configuration Guide

SurplusGuard AI is engineered to operate **100% on free-tier infrastructure and zero-cost workflows** without third-party payment gateway fees or paid vector SaaS subscriptions.

## 1. Free-Tier Stack Choices

| Subsystem | Service / Implementation | Tier / Cost | Notes & Limits |
| :--- | :--- | :--- | :--- |
| **Frontend Hosting** | Vercel Hobby (`frontend/`) | Free | React 18 + Vite static SPA with `/api/*` rewrites |
| **Backend API** | Node.js + Express (`surplusguard-backend/vercelHandler.js`) | Free | Express serverless adapter or single free Node instance |
| **Database** | MongoDB Atlas M0 Shared / Local MongoDB | Free (512 MB) | `MONGO_URI` with atomic `$inc` guards & `runInTransaction()` |
| **LLM & Embeddings** | Google Gemini Free Tier (`gemini-3.1-flash-lite`, `gemini-embedding-001`) | Free Tier (RPM limited) | Strictly server-side via `GEMINI_API_KEY`; returns HTTP `429` on quota hit instead of silently failing over to paid services |
| **Vector Search** | In-MongoDB `DocumentChunk` Dense Cosine Similarity (`VECTOR_SEARCH_MODE=cosine_vectors`) | Free | Zero extra SaaS cost (optional MongoDB Atlas `$vectorSearch` index supported if configured) |
| **Payments** | **Pay at Pickup** (`cash_on_pickup`, `upi_on_pickup`) | ₹0 Gateway Fees | Customers pay directly at pickup counter; restaurant staff or admin confirm `PENDING -> PAID` |
| **Media Storage** | Cloudinary Free Tier (`CLOUDINARY_*`) / Local `uploads/` in dev | Free (25 credits/mo) | On Vercel production (`VERCEL=1`), Cloudinary is required to avoid ephemeral disk loss |
| **Donations** | Direct ₹0 Free Donation Workflow | ₹0 | Verified NGOs/orphanages reserve ₹0 batches without any payment workflow |

## 2. Environment Variable Checklist

Only variable names are listed below (never place real credentials in git or client bundles):

- **Backend (`surplusguard-backend/.env`)**:
  - `MONGO_URI`
  - `JWT_SECRET`
  - `CLIENT_URL`
  - `LLM_PROVIDER=gemini`
  - `GEMINI_API_KEY`
  - `GEMINI_MODEL=gemini-3.1-flash-lite`
  - `EMBEDDING_MODEL=gemini-embedding-001`
  - `VECTOR_SEARCH_MODE=cosine_vectors`
  - `RAG_MIN_SCORE=0.25`
  - `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` *(required in production)*

- **Frontend (`frontend/.env`)**:
  - `VITE_API_URL=/api` *(production Vercel)* or `http://localhost:5000/api` *(local dev)*

## 3. Known Free-Tier Quota Guardrails
- **Gemini Free-Tier Rate Limits**: Running the full 32-question RAG evaluation with live LLM calls issues embedding + generation requests against the free quota. If Gemini returns `429`, the evaluation records the exact failure transparently without fabricating pass metrics, or admins can run retrieval evaluation + sampled LLM checks (`maxLlmSamples`).
- **Cloudinary Production Enforcement**: If `CLOUDINARY_*` credentials are omitted in `development`, uploads fall back cleanly to local `uploads/`. On `VERCEL` or `NODE_ENV=production`, uploads fail explicitly with HTTP `503` until Cloudinary credentials are provided.
