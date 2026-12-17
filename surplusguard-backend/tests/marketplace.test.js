import request from 'supertest';
import app from '../app.js';
import User from '../models/User.js';
import FoodListing from '../models/FoodListing.js';
import Order from '../models/Order.js';
import DonationRequest from '../models/DonationRequest.js';
import { setupTestDB, clearTestDB, teardownTestDB } from './setup.js';

let adminToken;
let restaurantToken;
let restaurantId;
let customerToken;
let otherCustomerToken;
let verifiedNgoToken;
let pendingNgoToken;

const createActors = async () => {
  await User.create({
    name: 'Platform Admin',
    email: 'admin@sg.in',
    phone: '9000000001',
    password: 'Password@123',
    role: 'admin',
    address: 'Vijayawada',
    isVerified: true,
    verificationStatus: 'verified',
  });
  adminToken = (
    await request(app)
      .post('/api/auth/login')
      .send({ email: 'admin@sg.in', password: 'Password@123' })
  ).body.data.token;

  const restReg = await request(app).post('/api/auth/register').send({
    name: 'Chef Rao',
    email: 'chef@sg.in',
    phone: '9000000002',
    password: 'Password@123',
    role: 'restaurant',
    address: 'Benz Circle, Vijayawada',
    location: { type: 'Point', coordinates: [80.6518, 16.4998] },
    restaurantName: 'Vijayawada Spice House',
    restaurantType: 'restaurant',
    ownerName: 'Chef Rao',
    foodSafetyLicenseNumber: 'FSSAI-9991',
  });
  restaurantToken = restReg.body.data.token;
  restaurantId = restReg.body.data.restaurant._id;

  await request(app)
    .patch(`/api/admin/verifications/${restaurantId}/approve`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({});

  const cust1 = await request(app).post('/api/auth/register').send({
    name: 'Customer One',
    email: 'cust1@sg.in',
    phone: '9000000003',
    password: 'Password@123',
    role: 'customer',
    address: 'Labbipet, Vijayawada',
  });
  customerToken = cust1.body.data.token;

  const cust2 = await request(app).post('/api/auth/register').send({
    name: 'Customer Two',
    email: 'cust2@sg.in',
    phone: '9000000004',
    password: 'Password@123',
    role: 'customer',
    address: 'Patamata, Vijayawada',
  });
  otherCustomerToken = cust2.body.data.token;

  const ngo1 = await request(app).post('/api/auth/register').send({
    name: 'Verified NGO',
    email: 'ngo1@sg.in',
    phone: '9000000005',
    password: 'Password@123',
    role: 'ngo',
    address: 'Patamata, Vijayawada',
    organizationName: 'Seva Trust',
    organizationType: 'ngo',
    registrationNumber: 'NGO-101',
    contactPerson: 'Madhavi',
  });
  verifiedNgoToken = ngo1.body.data.token;
  await request(app)
    .patch(`/api/admin/verifications/${ngo1.body.data.user._id}/approve`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({});

  const ngo2 = await request(app).post('/api/auth/register').send({
    name: 'Pending NGO',
    email: 'ngo2@sg.in',
    phone: '9000000006',
    password: 'Password@123',
    role: 'ngo',
    address: 'Auto Nagar, Vijayawada',
    organizationName: 'New Shelter',
    organizationType: 'shelter',
    registrationNumber: 'NGO-202',
    contactPerson: 'Prakash',
  });
  pendingNgoToken = ngo2.body.data.token;
};

beforeAll(async () => {
  await setupTestDB();
});

beforeEach(async () => {
  await clearTestDB();
  await createActors();
});

afterAll(async () => {
  await teardownTestDB();
});

describe('Food Listings, Orders, Donations, Pickup Verification, and Expiration', () => {
  it('validates discounted prices and creates discounted & donation listings', async () => {
    const invalidDiscount = await request(app)
      .post('/api/food')
      .set('Authorization', `Bearer ${restaurantToken}`)
      .send({
        foodName: 'Chicken Biryani',
        description: 'Delicious biryani',
        category: 'biryani',
        listingType: 'discounted',
        originalPrice: 200,
        discountedPrice: 250,
        quantityAvailable: 5,
        preparationDateTime: new Date().toISOString(),
        pickupStartTime: new Date().toISOString(),
        pickupDeadline: new Date(Date.now() + 3600000).toISOString(),
        foodSafetyDeclaration: { declaredByRestaurant: true },
      });
    expect(invalidDiscount.statusCode).toBe(400);

    const invalidDonationPrice = await request(app)
      .post('/api/food')
      .set('Authorization', `Bearer ${restaurantToken}`)
      .send({
        foodName: 'Idli',
        description: 'Free idli donation',
        category: 'breakfast',
        listingType: 'donation',
        originalPrice: 0,
        discountedPrice: 20,
        quantityAvailable: 10,
        preparationDateTime: new Date().toISOString(),
        pickupStartTime: new Date().toISOString(),
        pickupDeadline: new Date(Date.now() + 3600000).toISOString(),
        foodSafetyDeclaration: { declaredByRestaurant: true },
      });
    expect(invalidDonationPrice.statusCode).toBe(400);

    const validDiscount = await request(app)
      .post('/api/food')
      .set('Authorization', `Bearer ${restaurantToken}`)
      .send({
        foodName: 'Chicken Biryani',
        description: 'Fresh biryani',
        category: 'biryani',
        listingType: 'discounted',
        originalPrice: 240,
        discountedPrice: 120,
        quantityAvailable: 5,
        quantityUnit: 'boxes',
        preparationDateTime: new Date().toISOString(),
        pickupStartTime: new Date().toISOString(),
        pickupDeadline: new Date(Date.now() + 3600000).toISOString(),
        foodSafetyDeclaration: { declaredByRestaurant: true },
      });
    expect(validDiscount.statusCode).toBe(201);

    const validDonation = await request(app)
      .post('/api/food')
      .set('Authorization', `Bearer ${restaurantToken}`)
      .send({
        foodName: 'Veg Thali Donation',
        description: 'Surplus vegetarian thalis',
        category: 'meals',
        listingType: 'donation',
        originalPrice: 0,
        discountedPrice: 0,
        quantityAvailable: 15,
        quantityUnit: 'plates',
        preparationDateTime: new Date().toISOString(),
        pickupStartTime: new Date().toISOString(),
        pickupDeadline: new Date(Date.now() + 3600000).toISOString(),
        foodSafetyDeclaration: { declaredByRestaurant: true },
      });
    expect(validDonation.statusCode).toBe(201);
    expect(validDonation.body.data.listing.discountedPrice).toBe(0);
  });

  it('handles customer ordering, overselling protection, idempotency, cancellation, and pickup verification', async () => {
    const createRes = await request(app)
      .post('/api/food')
      .set('Authorization', `Bearer ${restaurantToken}`)
      .send({
        foodName: 'Veg Thali',
        description: 'South Indian Thali',
        category: 'meals',
        listingType: 'discounted',
        originalPrice: 180,
        discountedPrice: 90,
        quantityAvailable: 5,
        quantityUnit: 'plates',
        preparationDateTime: new Date().toISOString(),
        pickupStartTime: new Date().toISOString(),
        pickupDeadline: new Date(Date.now() + 3600000).toISOString(),
        foodSafetyDeclaration: { declaredByRestaurant: true },
      });
    const listingId = createRes.body.data.listing._id;

    // Overselling prevented
    const oversell = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        items: [{ foodListingId: listingId, quantity: 6 }],
      });
    expect(oversell.statusCode).toBe(400);

    // Valid order with idempotencyKey & ignored fake client totalAmount
    const orderRes1 = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        items: [{ foodListingId: listingId, quantity: 2 }],
        totalAmount: 1, // should be ignored by server
        idempotencyKey: 'idem-order-001',
      });
    expect(orderRes1.statusCode).toBe(201);
    expect(orderRes1.body.data.order.totalAmount).toBe(180);
    // Raw pickupCode must never be exposed in general order creation/list responses
    expect(orderRes1.body.data.order.pickupCode).toBeUndefined();
    const orderId = orderRes1.body.data.order._id;

    // General order list never leaks pickupCode
    const myOrdersRes = await request(app)
      .get('/api/orders/my-orders')
      .set('Authorization', `Bearer ${customerToken}`);
    expect(myOrdersRes.statusCode).toBe(200);
    expect(myOrdersRes.body.data.orders[0].pickupCode).toBeUndefined();

    // Only owning customer can retrieve protected pickup pass (restaurant and other customers blocked)
    const restPassAttempt = await request(app)
      .get(`/api/orders/${orderId}/pickup-pass`)
      .set('Authorization', `Bearer ${restaurantToken}`);
    expect(restPassAttempt.statusCode).toBe(403);

    const passRes = await request(app)
      .get(`/api/orders/${orderId}/pickup-pass`)
      .set('Authorization', `Bearer ${customerToken}`);
    expect(passRes.statusCode).toBe(200);
    const pickupCode = passRes.body.data.pickupPass.pickupCode;
    expect(pickupCode).toMatch(/^\d{6}$/);

    // Duplicate request with same idempotencyKey returns same order without double-deducting
    const duplicateOrderRes = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        items: [{ foodListingId: listingId, quantity: 2 }],
        idempotencyKey: 'idem-order-001',
      });
    expect(duplicateOrderRes.statusCode).toBe(200);
    expect(duplicateOrderRes.body.data.order._id).toBe(orderId);

    let listingAfterOrder = await FoodListing.findById(listingId);
    expect(listingAfterOrder.quantityAvailable).toBe(3);
    expect(listingAfterOrder.quantityReserved).toBe(2);

    // Another customer cannot access this order
    const unauthOrderView = await request(app)
      .get(`/api/orders/${orderId}`)
      .set('Authorization', `Bearer ${otherCustomerToken}`);
    expect(unauthOrderView.statusCode).toBe(403);

    // Second order then cancelled restores quantity
    const order2 = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${otherCustomerToken}`)
      .send({ items: [{ foodListingId: listingId, quantity: 1 }] });
    expect(order2.statusCode).toBe(201);

    const cancelRes = await request(app)
      .patch(`/api/orders/${order2.body.data.order._id}/cancel`)
      .set('Authorization', `Bearer ${otherCustomerToken}`)
      .send({ reason: 'Changed mind' });
    expect(cancelRes.statusCode).toBe(200);

    listingAfterOrder = await FoodListing.findById(listingId);
    expect(listingAfterOrder.quantityAvailable).toBe(3);

    // Restaurant accepts -> marks ready -> wrong OTP fails -> right OTP completes
    await request(app)
      .patch(`/api/orders/${orderId}/accept`)
      .set('Authorization', `Bearer ${restaurantToken}`);
    await request(app)
      .patch(`/api/orders/${orderId}/ready`)
      .set('Authorization', `Bearer ${restaurantToken}`);

    const wrongOtp = await request(app)
      .patch(`/api/orders/${orderId}/verify-pickup`)
      .set('Authorization', `Bearer ${restaurantToken}`)
      .send({ pickupCode: '000000' });
    expect(wrongOtp.statusCode).toBe(400);

    const verifyRes = await request(app)
      .patch(`/api/orders/${orderId}/verify-pickup`)
      .set('Authorization', `Bearer ${restaurantToken}`)
      .send({ pickupCode });
    expect(verifyRes.statusCode).toBe(200);
    expect(verifyRes.body.data.order.orderStatus).toBe('completed');

    const completedListing = await FoodListing.findById(listingId);
    expect(completedListing.quantityCompleted).toBe(2);
    expect(completedListing.quantityReserved).toBe(0);
  });

  it('handles NGO donation requests, authorization, acceptance, and collection verification', async () => {
    const donListingRes = await request(app)
      .post('/api/food')
      .set('Authorization', `Bearer ${restaurantToken}`)
      .send({
        foodName: 'Chapati and Curry',
        description: 'Evening surplus donation',
        category: 'meals',
        listingType: 'donation',
        originalPrice: 0,
        discountedPrice: 0,
        quantityAvailable: 10,
        quantityUnit: 'portions',
        preparationDateTime: new Date().toISOString(),
        pickupStartTime: new Date().toISOString(),
        pickupDeadline: new Date(Date.now() + 3600000).toISOString(),
        foodSafetyDeclaration: { declaredByRestaurant: true },
      });
    const donListingId = donListingRes.body.data.listing._id;

    // Pending NGO is blocked
    const pendingNgoAttempt = await request(app)
      .post('/api/donations/request')
      .set('Authorization', `Bearer ${pendingNgoToken}`)
      .send({
        foodListingId: donListingId,
        requestedQuantity: 4,
        numberOfBeneficiaries: 4,
        contactPerson: 'Prakash',
        contactPhone: '9000000006',
      });
    expect(pendingNgoAttempt.statusCode).toBe(403);

    // Over-allocation blocked
    const overRequest = await request(app)
      .post('/api/donations/request')
      .set('Authorization', `Bearer ${verifiedNgoToken}`)
      .send({
        foodListingId: donListingId,
        requestedQuantity: 25,
        numberOfBeneficiaries: 25,
        contactPerson: 'Madhavi',
        contactPhone: '9000000005',
      });
    expect(overRequest.statusCode).toBe(400);

    // Verified NGO creates valid donation request
    const validReq = await request(app)
      .post('/api/donations/request')
      .set('Authorization', `Bearer ${verifiedNgoToken}`)
      .send({
        foodListingId: donListingId,
        requestedQuantity: 6,
        numberOfBeneficiaries: 6,
        contactPerson: 'Madhavi',
        contactPhone: '9000000005',
      });
    expect(validReq.statusCode).toBe(201);
    expect(validReq.body.data.donationRequest.pickupCode).toBeUndefined();
    const donationId = validReq.body.data.donationRequest._id;

    const ngoPassRes = await request(app)
      .get(`/api/donations/${donationId}/pickup-pass`)
      .set('Authorization', `Bearer ${verifiedNgoToken}`);
    expect(ngoPassRes.statusCode).toBe(200);
    const pickupCode = ngoPassRes.body.data.pickupPass.pickupCode;
    expect(pickupCode).toMatch(/^\d{6}$/);

    // Duplicate active request from same NGO for same listing is rejected
    const dupReq = await request(app)
      .post('/api/donations/request')
      .set('Authorization', `Bearer ${verifiedNgoToken}`)
      .send({
        foodListingId: donListingId,
        requestedQuantity: 2,
        numberOfBeneficiaries: 2,
        contactPerson: 'Madhavi',
        contactPhone: '9000000005',
      });
    expect(dupReq.statusCode).toBe(409);

    // Restaurant accepts & marks ready
    const acceptRes = await request(app)
      .patch(`/api/donations/${donationId}/accept`)
      .set('Authorization', `Bearer ${restaurantToken}`);
    expect(acceptRes.statusCode).toBe(200);

    await request(app)
      .patch(`/api/donations/${donationId}/ready`)
      .set('Authorization', `Bearer ${restaurantToken}`);

    // NGO cannot confirm collection themselves (prevent unauthorized collection confirmation)
    const unauthConfirm = await request(app)
      .patch(`/api/donations/${donationId}/verify-pickup`)
      .set('Authorization', `Bearer ${verifiedNgoToken}`)
      .send({ pickupCode });
    expect(unauthConfirm.statusCode).toBe(403);

    // Restaurant verifies pickup
    const verifyDon = await request(app)
      .patch(`/api/donations/${donationId}/verify-pickup`)
      .set('Authorization', `Bearer ${restaurantToken}`)
      .send({ pickupCode });
    expect(verifyDon.statusCode).toBe(200);
    expect(verifyDon.body.data.donationRequest.status).toBe('completed');

    const savedDon = await DonationRequest.findById(donationId);
    expect(savedDon.status).toBe('completed');
    const savedOrderCount = await Order.countDocuments({});
    expect(savedOrderCount).toBe(0);
  });

  it('expires past-deadline listings and prevents ordering them', async () => {
    const expiredListing = await FoodListing.create({
      restaurantId,
      foodName: 'Expired Samosa',
      description: 'Past deadline snack',
      category: 'snacks',
      listingType: 'discounted',
      originalPrice: 60,
      discountedPrice: 30,
      quantityAvailable: 5,
      quantityUnit: 'packs',
      preparationDateTime: new Date(Date.now() - 7200000),
      pickupStartTime: new Date(Date.now() - 3600000),
      pickupDeadline: new Date(Date.now() + 3600000),
      foodSafetyDeclaration: { declaredByRestaurant: true },
    });

    // Move pickupDeadline into the past directly in DB to simulate elapsed time
    await FoodListing.findByIdAndUpdate(expiredListing._id, {
      pickupDeadline: new Date(Date.now() - 60000),
    });

    // Public discovery excludes expired listing and marks it expired
    const discoveryRes = await request(app).get('/api/food');
    expect(discoveryRes.statusCode).toBe(200);
    expect(discoveryRes.body.data.listings.length).toBe(0);

    const refreshed = await FoodListing.findById(expiredListing._id);
    expect(refreshed.status).toBe('expired');

    // Ordering expired listing is blocked
    const orderAttempt = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        items: [{ foodListingId: expiredListing._id, quantity: 1 }],
      });
    expect(orderAttempt.statusCode).toBe(400);
  });

  it('supports Pay at Pickup confirmation by restaurant staff, blocks customer self-payment, reviews on completed orders, and real admin analytics', async () => {
    const listingRes = await request(app)
      .post('/api/food')
      .set('Authorization', `Bearer ${restaurantToken}`)
      .send({
        foodName: 'Dosa',
        description: 'Crispy Masala Dosa',
        category: 'breakfast',
        listingType: 'discounted',
        originalPrice: 100,
        discountedPrice: 50,
        quantityAvailable: 4,
        quantityUnit: 'plates',
        preparationDateTime: new Date().toISOString(),
        pickupStartTime: new Date().toISOString(),
        pickupDeadline: new Date(Date.now() + 3600000).toISOString(),
        foodSafetyDeclaration: { declaredByRestaurant: true },
      });
    const listingId = listingRes.body.data.listing._id;

    const orderRes = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        items: [{ foodListingId: listingId, quantity: 2 }],
        paymentMethod: 'cash_on_pickup',
        paymentStatus: 'paid',
      });
    expect(orderRes.statusCode).toBe(201);
    expect(orderRes.body.data.order.paymentStatus).toBe('pending');
    expect(orderRes.body.data.order.paymentMethod).toBe('cash_on_pickup');

    const orderId = orderRes.body.data.order._id;
    const passRes = await request(app)
      .get(`/api/orders/${orderId}/pickup-pass`)
      .set('Authorization', `Bearer ${customerToken}`);
    expect(passRes.statusCode).toBe(200);
    const pickupCode = passRes.body.data.pickupPass.pickupCode;

    // Customer cannot confirm their own Pay at Pickup order as paid
    const custSelfPay = await request(app)
      .patch(`/api/orders/${orderId}/confirm-payment`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ collectionMethod: 'cash_on_pickup' });
    expect(custSelfPay.statusCode).toBe(403);

    // Review blocked before order completion
    const earlyReview = await request(app)
      .post('/api/reviews')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ orderId, rating: 5, comment: 'Too early' });
    expect(earlyReview.statusCode).toBe(400);

    // Restaurant accepts, confirms Pay at Pickup counter collection, then completes OTP pickup
    await request(app)
      .patch(`/api/orders/${orderId}/accept`)
      .set('Authorization', `Bearer ${restaurantToken}`);

    const payConfirmRes = await request(app)
      .patch(`/api/payments/${orderId}/confirm-pickup`)
      .set('Authorization', `Bearer ${restaurantToken}`)
      .send({ collectionMethod: 'cash_on_pickup', collectionReference: 'COUNTER-101' });
    expect(payConfirmRes.statusCode).toBe(200);
    expect(payConfirmRes.body.data.order.paymentStatus).toBe('paid');
    expect(payConfirmRes.body.data.payment.paymentStatus).toBe('paid');

    // Duplicate Pay at Pickup confirmation blocked
    const dupPayConfirm = await request(app)
      .patch(`/api/payments/${orderId}/confirm-pickup`)
      .set('Authorization', `Bearer ${restaurantToken}`)
      .send({ collectionMethod: 'cash_on_pickup' });
    expect(dupPayConfirm.statusCode).toBe(409);

    await request(app)
      .patch(`/api/orders/${orderId}/ready`)
      .set('Authorization', `Bearer ${restaurantToken}`);
    await request(app)
      .patch(`/api/orders/${orderId}/verify-pickup`)
      .set('Authorization', `Bearer ${restaurantToken}`)
      .send({ pickupCode });

    // Review succeeds after completion
    const reviewRes = await request(app)
      .post('/api/reviews')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ orderId, rating: 5, comment: 'Great dosa and smooth pickup!' });
    expect(reviewRes.statusCode).toBe(201);

    // Admin analytics reflects actual completed order
    const analyticsRes = await request(app)
      .get('/api/admin/analytics')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(analyticsRes.statusCode).toBe(200);
    expect(analyticsRes.body.data.completedOrders.count).toBe(1);
    expect(analyticsRes.body.data.completedOrders.revenueRecovered).toBe(100);
    expect(analyticsRes.body.data.completedFoodByUnit.plates).toBe(2);
  });
});
