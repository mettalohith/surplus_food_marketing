# SurplusGuard — Full-Stack Marketplace

**Buy for Less. Donate for Free. Waste Nothing.**

## Project Structure

- `stitch_surplusguard_food_marketplace_platform/` — Original Stitch-generated HTML screen references & design system specification (`surplusguard_design_system.md`)
- `frontend/` — React + Vite + Tailwind CSS frontend faithfully implementing all 28 Stitch UI screens and connected to the Express/MongoDB backend
- `surplusguard-backend/` — Node.js + Express + MongoDB/Mongoose REST API backend

## Running the Full-Stack Application

### 1. Start MongoDB
Ensure MongoDB is running locally on `mongodb://127.0.0.1:27017` (or set `MONGO_URI` in `surplusguard-backend/.env`).

### 2. Start the Backend
```bash
cd surplusguard-backend
npm install
npm run seed   # seeds Vijayawada demo accounts & food listings
npm run dev    # runs on http://localhost:5000
```

### 3. Start the Frontend
```bash
cd frontend
npm install
npm run dev    # runs on http://localhost:5173
```

### 4. Demo Credentials (`DemoPass@123`)
- **Customer**: `customer1@surplusguard.in`
- **Verified Restaurant**: `sweetmagic@surplusguard.in`
- **Pending Restaurant**: `pendinghotel@surplusguard.in`
- **Verified NGO**: `annapurna@surplusguard.in`
- **Pending NGO**: `pendingngo@surplusguard.in`
- **Admin**: `admin@surplusguard.in`
