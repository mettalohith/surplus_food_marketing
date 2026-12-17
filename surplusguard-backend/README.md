# SurplusGuard Backend

**SurplusGuard – Buy for Less. Donate for Free. Waste Nothing.**

SurplusGuard is a surplus-food marketplace backend built with Node.js, Express, and MongoDB/Mongoose. It connects restaurants, bakeries, hotels, and canteens with:
- **Customers** purchasing surplus food at discounted prices
- **Verified NGOs, orphanages, and shelters** claiming free surplus food donations
- **Platform Administrators** managing user/partner verifications, listings, complaints, and transaction analytics

> Note: SurplusGuard is strictly a surplus-food marketplace and donation coordination platform. It does not perform AI demand prediction or automated inventory forecasting, and never automatically marks food safe solely from preparation timestamps.

---

## Features

- **4-Role Access Control**: `customer`, `restaurant`, `ngo`, and `admin` with JWT authentication and HTTP-only cookie support
- **Partner Verification Gate**: Restaurants and NGOs register in `pending` status and require admin approval before publishing listings or claiming donations
- **Discounted Marketplace & Free Donations**: Separate pricing rules, explicit restaurant food-safety declarations, and automatic expiration enforcement past `pickupDeadline`
- **Concurrency-Safe Reservations**: MongoDB transactions (with automatic standalone fallback) and atomic conditional `$inc` updates prevent overselling and over-allocation
- **Pickup Verification**: Unique 6-digit OTP pickup codes for both customer orders and NGO donation collections
- **Geospatial Discovery**: GeoJSON `[longitude, latitude]` `2dsphere` indexes for nearby food search, category/price/deadline filtering, sorting, and pagination
- **Payments Architecture**: Zero-fee **Pay at Pickup** (`cash_on_pickup`, `upi_on_pickup`) — orders begin in `pending` payment status and are confirmed `paid` only by authorized owning restaurant staff or administrators with audit trail tracking (no third-party payment gateway).
- **Database-Backed Notifications**: Persistent MongoDB notifications for order/donation lifecycle events, near-deadline reminders, and expirations with real-time in-process subscriber hooks (no SMTP/email dependency)
- **Image Uploads**: Multer validation (5MB limit, JPEG/PNG/WEBP) with Cloudinary cloud storage and automatic local `uploads/` fallback in development
- **Real Transaction Dashboards & Analytics**: Calculated from actual completed orders and completed donations, keeping meal/portion units distinct

---

## Technology Stack

- **Runtime**: Node.js (ES Modules)
- **Framework**: Express.js
- **Database**: MongoDB & Mongoose
- **Auth & Security**: `jsonwebtoken`, `bcryptjs`, `helmet`, `cors`, `express-rate-limit`, `cookie-parser`, `express-validator`
- **Storage**: `cloudinary` + `multer` (with local fallback in development)
- **AI & Vector Search**: Exclusive Google Gemini (`GEMINI_API_KEY`, `gemini-embedding-001`) + MongoDB cosine similarity
- **Testing**: `jest`, `supertest`, `mongodb-memory-server`

---

## Architecture & Folder Structure

Clean MVC architecture (`Routes -> Validators/Middleware -> Controllers -> Models`):

```text
surplusguard-backend/
├── config/
│   ├── cloudinary.js
│   └── db.js
├── controllers/
│   ├── adminController.js
│   ├── authController.js
│   ├── complaintController.js
│   ├── donationController.js
│   ├── foodController.js
│   ├── notificationController.js
│   ├── orderController.js
│   ├── paymentController.js
│   ├── restaurantController.js
│   ├── reviewController.js
│   └── userController.js
├── middleware/
│   ├── authMiddleware.js
│   ├── errorMiddleware.js
│   ├── roleMiddleware.js
│   ├── uploadMiddleware.js
│   └── validateMiddleware.js
├── models/
│   ├── Complaint.js
│   ├── DonationRequest.js
│   ├── FoodListing.js
│   ├── Notification.js
│   ├── Order.js
│   ├── Payment.js
│   ├── Restaurant.js
│   ├── Review.js
│   └── User.js
├── routes/
│   ├── adminRoutes.js
│   ├── authRoutes.js
│   ├── complaintRoutes.js
│   ├── donationRoutes.js
│   ├── foodRoutes.js
│   ├── notificationRoutes.js
│   ├── orderRoutes.js
│   ├── paymentRoutes.js
│   ├── restaurantRoutes.js
│   ├── reviewRoutes.js
│   └── userRoutes.js
├── scripts/
│   └── seed.js
├── tests/
│   ├── auth.test.js
│   ├── marketplace.test.js
│   └── setup.js
├── utils/
│   ├── apiResponse.js
│   ├── generatePickupCode.js
│   ├── generateToken.js
│   └── notificationHelper.js
├── validators/
│   ├── authValidator.js
│   ├── donationValidator.js
│   ├── foodValidator.js
│   └── orderValidator.js
├── .env.example
├── .gitignore
├── app.js
├── package.json
├── README.md
└── server.js
```

---

## Installation & Setup

### 1. Prerequisites
- Node.js v18+ (v20+ recommended for built-in `fetch`)
- MongoDB (local Community Server or MongoDB Atlas connection string)

### 2. Install Dependencies
```bash
cd surplusguard-backend
npm install
```

### 3. MongoDB Setup
Start your local MongoDB service (or create a free MongoDB Atlas cluster):
- Local default URI: `mongodb://127.0.0.1:27017/surplusguard`
- Note: Multi-document MongoDB transactions run automatically when connected to a replica set or Atlas; on standalone local MongoDB, the backend automatically uses atomic conditional updates (`findOneAndUpdate` with `$gte` guards) with rollback safety.

### 4. Environment Variables
Copy `.env.example` to `.env` and set your secrets:
```bash
cp .env.example .env
```
Required variables:
- `PORT=5000`
- `NODE_ENV=development`
- `MONGO_URI=mongodb://127.0.0.1:27017/surplusguard`
- `JWT_SECRET=your_long_random_secret`
- `JWT_EXPIRES_IN=7d`
- `CLIENT_URL=http://localhost:5173`

Optional external integrations:
- **Cloudinary**: Set `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`. If omitted in development, images are stored locally under `uploads/` and served at `/uploads/...`.
- **Payments**: Operates purely via **Pay at Pickup** (no third-party payment gateway keys required).
- **Maps & Speech**: OpenStreetMap (Nominatim + OSRM) and browser Web Speech API operate with zero API keys.

### 5. Seed Demo Database (Vijayawada)
```bash
npm run seed
```

### 6. Run the Backend
```bash
# Development (with nodemon)
npm run dev

# Production
npm start
```
Verify health check at `GET http://localhost:5000/api/health`.

### 7. Run Automated Tests
```bash
npm test
```

---

## Demo Credentials (Development Seed Only)

All seeded accounts use the development password: `DemoPass@123`

| Role | Email | Status |
| :--- | :--- | :--- |
| Admin | `admin@surplusguard.in` | Verified |
| Restaurant 1 (Andhra Spice & Thali House) | `sweetmagic@surplusguard.in` | Verified |
| Restaurant 2 (Krishna Bakers & Snacks) | `minervabakery@surplusguard.in` | Verified |
| Restaurant 3 (Godavari Grand Canteen) | `pendinghotel@surplusguard.in` | Pending |
| NGO 1 (Annapurna Seva Trust) | `annapurna@surplusguard.in` | Verified |
| NGO 2 (Vijayawada Balala Ashram) | `balalaashram@surplusguard.in` | Verified |
| NGO 3 (Hope Shelter Foundation) | `pendingngo@surplusguard.in` | Pending |
| Customers 1–5 | `customer1@surplusguard.in` .. `customer5@surplusguard.in` | Verified |

---

## Authentication Instructions

Include the JWT returned from `/api/auth/register` or `/api/auth/login` in requests via either:
- **Authorization Header**: `Authorization: Bearer <token>`
- **HTTP-only Cookie**: Automatically set as `token` (send `withCredentials: true` / `credentials: 'include'` from your React + Vite client)

---

## REST API Documentation

All responses follow:
```json
{
  "success": true,
  "message": "Operation successful",
  "data": {}
}
```

### Auth (`/api/auth`)
- `POST /register` – Register `customer`, `restaurant`, or `ngo` (`admin` blocked)
- `POST /login` – Authenticate and receive JWT
- `POST /logout` – Clear auth cookie
- `GET /me` – Get authenticated user & restaurant profile
- `POST /forgot-password` – Generate password reset token
- `POST /reset-password` – Reset password with token

### Users (`/api/users`)
- `GET /profile` – Get own user profile
- `PUT /profile` – Update profile & upload `profileImage`
- `PUT /change-password` – Change password
- `GET /dashboard` – Role-specific Customer or NGO dashboard stats

### Restaurants (`/api/restaurants`)
- `GET /` – List verified restaurants
- `GET /:id` – Get verified restaurant details & active listings
- `GET /:id/reviews` – Get restaurant reviews
- `GET /dashboard` – Restaurant dashboard stats (`restaurant` role)
- `PUT /profile` – Update restaurant profile & `profileImage`
- `GET /my-listings` – List restaurant's own food listings

### Food Listings (`/api/food`)
- `POST /` – Create discounted or donation listing (verified `restaurant` only)
- `GET /` – Public discovery (`search`, `category`, `listingType`, `minPrice`, `maxPrice`, `lng`, `lat`, `maxDistanceKm`, `deadlineBefore`, `deadlineAfter`, `sort=newest|lowest_price`, `page`, `limit`)
- `GET /nearby` – Geospatial search requiring `lng` and `lat`
- `GET /discounted` – Active discounted food listings
- `GET /donations` – Active free donation listings
- `GET /my-listings` – Authenticated restaurant's listings
- `GET /:id` – Single food listing details
- `PUT /:id` – Update own listing
- `DELETE /:id` – Remove own listing

### Orders (`/api/orders`)
- `POST /` – Place discounted food order (`customer`, supports `idempotencyKey`)
- `GET /my-orders` – Customer order history
- `GET /restaurant-orders` – Restaurant incoming orders
- `GET /:id` – Order details (owner customer, restaurant, or admin)
- `PATCH /:id/accept` – Accept pending order (`restaurant`)
- `PATCH /:id/reject` – Reject order & restore stock (`restaurant`)
- `PATCH /:id/ready` – Mark order ready for pickup (`restaurant`)
- `PATCH /:id/verify-pickup` – Verify OTP `pickupCode` & complete order (`restaurant`)
- `PATCH /:id/cancel` – Cancel order & restore stock (`customer`)

### Donations (`/api/donations`)
- `POST /request` – Request free donation listing (verified `ngo` only)
- `GET /my-requests` – NGO's donation requests
- `GET /restaurant-requests` – Restaurant's incoming donation requests
- `GET /:id` – Donation request details
- `PATCH /:id/accept` – Accept request (`restaurant`)
- `PATCH /:id/reject` – Reject request & restore quantity (`restaurant`)
- `PATCH /:id/ready` – Mark ready for collection (`restaurant`)
- `PATCH /:id/verify-pickup` – Verify OTP `pickupCode` & complete collection (`restaurant`)
- `PATCH /:id/cancel` – Cancel request & restore quantity (`ngo`)

### Payments (`/api/payments` — Pay at Pickup)
- `GET /my-payments` – Customer's Pay at Pickup payment records
- `PATCH /:orderId/confirm-pickup` – Confirm Pay at Pickup collection (`restaurant` owner or `admin`)
- `GET /:orderId` – View Pay at Pickup status & audit trail for an order

### Notifications (`/api/notifications`)
- `GET /` – List notifications + unread count
- `PATCH /:id/read` – Mark single notification read
- `PATCH /read-all` – Mark all notifications read

### Reviews (`/api/reviews`) & Complaints (`/api/complaints`)
- `POST /api/reviews` – Submit review for a completed order (`customer`)
- `DELETE /api/reviews/:id` – Delete review (author or `admin`)
- `POST /api/complaints` – Submit complaint with optional `evidenceImages` (up to 5)
- `GET /api/complaints/my-complaints` – View own complaints
- `GET /api/complaints/:id` – View single complaint

### Admin (`/api/admin`)
- `GET /dashboard` – Platform summary counts & collected food by unit
- `GET /users`, `GET /restaurants`, `GET /ngos` – Directory management
- `GET /verifications` – Pending restaurants & NGOs
- `PATCH /verifications/:id/approve` – Approve restaurant or NGO
- `PATCH /verifications/:id/reject` – Reject restaurant or NGO
- `GET /listings`, `PATCH /listings/:id/remove` – Moderation
- `GET /orders`, `GET /donations` – Transaction monitoring
- `GET /complaints`, `PATCH /complaints/:id/resolve` – Complaint resolution
- `GET /analytics` – Analytics computed strictly from completed orders & donations

---

## Frontend Integration Notes (React + Vite)

1. Configure your Vite proxy or API base URL (`VITE_API_URL=http://localhost:5000/api`).
2. Set `CLIENT_URL` in backend `.env` to match your Vite dev server (default `http://localhost:5173`).
3. Send `credentials: 'include'` (Fetch) or `withCredentials: true` (Axios) alongside `Authorization: Bearer <token>`.
4. For GeoJSON coordinates, always send `[longitude, latitude]` (e.g., `[80.6518, 16.4998]` for Vijayawada).
5. When creating listings (`POST /api/food`), send `foodSafetyDeclaration: { declaredByRestaurant: true }` (or JSON stringified if using `FormData` for `foodImage` upload).
