# SurplusGuard AI — Full-Stack Intelligent Surplus-Food Marketplace

**Buy for Less. Donate for Free. Waste Nothing.**

SurplusGuard connects restaurants, bakeries, hotels, and canteens with discounted-meal customers, verified NGOs/orphanages, and platform administrators—now upgraded with **LLM + RAG assistance, Food Safety Advisor, Vision AI image recognition, multilingual voice food listing (English/Telugu/Hindi), smart translation, personalized recommendations, Surprise Food Boxes, Community Group Ordering, Split Donation Allocation, Smart Pickup Slots, Reservation Waitlist, and Live Donation Collection Tracking**.

---

## Project Structure

- `stitch_surplusguard_food_marketplace_platform/` — Original 28 Stitch HTML screen references & design system (`surplusguard_design_system.md`)
- `frontend/` — React + Vite + Tailwind CSS frontend preserving the Stitch UI and integrating all marketplace & AI features
- `surplusguard-backend/` — Node.js + Express + MongoDB/Mongoose REST API & AI/RAG backend

---

## Environment Configuration

### Backend (`surplusguard-backend/.env`)
Copy `surplusguard-backend/.env.example` to `surplusguard-backend/.env` and configure:
- **Core**: `PORT=5000`, `MONGO_URI=mongodb://127.0.0.1:27017/surplusguard`, `JWT_SECRET`, `CLIENT_URL=http://localhost:5173`
- **LLM & Embeddings**:
  - `LLM_PROVIDER=gemini` (or `openai`)
  - `GEMINI_API_KEY` (and optional `GEMINI_MODEL`, `GEMINI_VISION_MODEL`, `EMBEDDING_MODEL=text-embedding-004`)
  - Or `OPENAI_API_KEY` (and optional `OPENAI_MODEL`, `OPENAI_VISION_MODEL`)
- **Vector Store**:
  - Default: `VECTOR_SEARCH_MODE=cosine_vectors` (dense cosine similarity over stored `DocumentChunk.embedding` vectors in MongoDB)
  - Optional: `QDRANT_URL` + `QDRANT_API_KEY` (Qdrant vector DB) or `VECTOR_SEARCH_MODE=atlas` (MongoDB Atlas `$vectorSearch`)
- **Optional Services**: `SPEECH_TO_TEXT_API_KEY`, `MAPS_API_KEY`, `CLOUDINARY_*`, `RAZORPAY_*`, `EMAIL_*`

> If `GEMINI_API_KEY` and `OPENAI_API_KEY` are blank, the core marketplace runs normally and AI generation/ingestion endpoints clearly report HTTP `503` requesting an API key rather than faking AI output.

### Frontend (`frontend/.env`)
```env
VITE_API_URL=http://localhost:5000/api
```

---

## Running & Testing

### 1. Backend Setup & Seeding
```powershell
cd surplusguard-backend
npm install
npm run seed:demo             # Idempotently seeds realistic Vijayawada demo dataset (16 restaurants, 68 listings, orders, donations, reviews)
npm run seed:demo:clean       # Safely removes ONLY demo records (isDemo: true), preserving real users
npm run seed:kb               # Optional (requires GEMINI_API_KEY or OPENAI_API_KEY): seeds FSSAI & platform RAG docs
npm run dev                   # Starts backend on http://localhost:5000
```

### 2. Run Backend Automated Tests
```powershell
cd surplusguard-backend
npm test
```

### 3. Frontend Setup
```powershell
cd frontend
npm install
npm run dev                   # Starts React + Vite frontend on http://localhost:5173
```

---

## New AI & Marketplace API Endpoints

- **AI & RAG (`/api/ai`)**:
  - `GET /api/ai/status` — LLM & vector store configuration status
  - `POST /api/ai/chat` — Role-aware RAG chatbot (`customer`, `restaurant`, `ngo`, `admin`, `guest`)
  - `POST /api/ai/food-safety-advisor` — Grounded Food Safety Advisor with source citations
  - `GET /api/ai/conversations`, `GET /api/ai/conversations/:id` — User chat history
  - `POST /api/ai/food-image-analysis` — Vision LLM food photo suggestions (`restaurant`)
  - `POST /api/ai/voice-listing` — Multilingual voice-to-listing extraction (`en`, `te`, `hi`) (`restaurant`)
  - `POST /api/ai/translate` — Cached English/Telugu/Hindi translation preserving prices & dates
  - `GET /api/ai/recommendations`, `GET/PUT /api/ai/preferences` — Personalized food ranking & preferences
- **Admin RAG Knowledge Base (`/api/admin/knowledge-base`)**:
  - `GET /`, `POST /upload` (PDF/TXT/MD ingestion & chunk embedding), `DELETE /:id`
- **Marketplace Enhancements**:
  - **Surprise Food Boxes**: `isMysteryBox` & `estimatedContents` on `/api/food`
  - **Community Group Orders**: `/api/group-orders` (`POST /`, `GET /my-groups`, `GET /restaurant`, `GET /code/:groupCode`, `POST /:groupCode/join`, `PATCH /:id/leave`, `PATCH /:id/status`)
  - **Smart Pickup Slots**: `/api/pickup-slots` (`GET /restaurant/:restaurantId`, `GET /my-slots`, `POST /`, `PATCH /:id`, `DELETE /:id`)
  - **Reservation Waitlist**: `/api/waitlist` (`POST /`, `GET /my-waitlist`, `POST /:id/claim`, `DELETE /:id`)
  - **Live Donation Tracking**: `PATCH /api/donations/:id/tracking`

---

## Demo Login Credentials (Development Only)

All demo accounts created by `npm run seed:demo` share the development-only password **`DemoPass@123`**. Sign in at **`http://localhost:5173/login`** (never expose or enable demo login shortcuts in production).

| Role | Demo Email | Password | Portal Redirect |
| --- | --- | --- | --- |
| **Customer** | `demo.customer1@surplusguard.in` *(through `demo.customer10@surplusguard.in`)* | `DemoPass@123` | `/customer/dashboard` |
| **Restaurant** *(Verified)* | `demo.rest1@surplusguard.in` *(Spice Garden Restaurant, through `demo.rest15@surplusguard.in`)* | `DemoPass@123` | `/restaurant/dashboard` |
| **Restaurant** *(Pending)* | `demo.rest16@surplusguard.in` *(NTR Colony Tiffins)* | `DemoPass@123` | `/restaurant/dashboard` |
| **NGO** *(Verified)* | `demo.ngo1@surplusguard.in` *(Helping Hands Foundation, through `demo.ngo5@surplusguard.in`)* | `DemoPass@123` | `/ngo/dashboard` |
| **NGO** *(Pending)* | `demo.ngo6@surplusguard.in` *(Navajeevan Care Shelter)* | `DemoPass@123` | `/ngo/dashboard` |
| **Admin** | `demo.admin@surplusguard.in` | `DemoPass@123` | `/admin/dashboard` |

### Switching Roles
1. Click **Logout** in the top navigation bar (Customer layout) or left sidebar (Restaurant / NGO / Admin portal).
2. Return to `/login` and sign in with another demo account from the table above.
3. To remove all seeded demo data without affecting real users, run `npm run seed:demo:clean` in `surplusguard-backend`.
