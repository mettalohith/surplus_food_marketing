import request from 'supertest';
import app from '../app.js';
import User from '../models/User.js';
import Restaurant from '../models/Restaurant.js';
import FoodListing from '../models/FoodListing.js';
import Order from '../models/Order.js';
import DonationRequest from '../models/DonationRequest.js';
import ActivityHistory from '../models/ActivityHistory.js';
import { buildDemoFoodSchedule } from '../utils/demoTimestamps.js';
import { setupTestDB, clearTestDB, teardownTestDB } from './setup.js';

const ORIGINAL_DEMO_MODE = process.env.DEMO_MODE;

beforeAll(async () => {
  await setupTestDB();
});

beforeEach(async () => {
  await clearTestDB();
  process.env.DEMO_MODE = 'true';
});

afterAll(async () => {
  if (ORIGINAL_DEMO_MODE === undefined) {
    delete process.env.DEMO_MODE;
  } else {
    process.env.DEMO_MODE = ORIGINAL_DEMO_MODE;
  }
  await teardownTestDB();
});

describe('Global Timestamps, Activity Timeline, and Demo Food Schedules', () => {
  it('generates realistic consistent Asia/Kolkata schedules without impossible future preparation times', () => {
    const now = new Date('2026-12-17T09:44:00.000Z'); // 3:14 PM IST
    const dishes = [
      { foodName: 'Idli', category: 'breakfast', index: 0 },
      { foodName: 'Masala Dosa', category: 'breakfast', index: 1 },
      { foodName: 'Chicken Biryani', category: 'biryani', index: 2 },
      { foodName: 'Veg Fried Rice', category: 'meals', index: 3 },
      { foodName: 'Veg Meals', category: 'meals', index: 4 },
      { foodName: 'Samosa', category: 'snacks', index: 5 },
    ];

    for (const d of dishes) {
      const sched = buildDemoFoodSchedule({ ...d, now });
      expect(sched.preparedAt.getTime()).toBeLessThanOrEqual(now.getTime());
      expect(sched.listedAt.getTime()).toBeGreaterThanOrEqual(sched.preparedAt.getTime());
      expect(sched.listedAt.getTime()).toBeLessThanOrEqual(now.getTime());
      expect(sched.availableFrom.getTime()).toBeGreaterThanOrEqual(sched.preparedAt.getTime());
      expect(sched.pickupDeadline.getTime()).toBeGreaterThan(sched.availableFrom.getTime());
      expect(sched.bestBefore.getTime()).toBeGreaterThanOrEqual(sched.pickupDeadline.getTime());
    }

    const expiredSched = buildDemoFoodSchedule({
      foodName: 'Expired Idli',
      category: 'breakfast',
      index: 99,
      isExpiredSample: true,
      now,
    });
    expect(expiredSched.isExpiredSample).toBe(true);
    expect(expiredSched.pickupDeadline.getTime()).toBeLessThan(now.getTime());
    expect(expiredSched.expiresAt.getTime()).toBeLessThan(now.getTime());
  });

  it('records server-side action timestamps, enforces future prep rejection, and scopes ActivityHistory timelines', async () => {
    // 1. Restaurant registration + login lastLoginAt + admin verification timestamps
    const admin = await User.create({
      name: 'Timeline Admin',
      email: 'timeline-admin@sg.in',
      phone: '9999990000',
      password: 'Password@123',
      role: 'admin',
      address: 'HQ',
      isVerified: true,
      verificationStatus: 'verified',
    });

    const restReg = await request(app).post('/api/auth/register').send({
      name: 'Kitchen Host',
      email: 'kitchen-ts@sg.in',
      phone: '9999990001',
      password: 'Password@123',
      role: 'restaurant',
      address: 'Benz Circle, Vijayawada',
      restaurantName: 'Timing Kitchen',
      restaurantType: 'restaurant',
      ownerName: 'Kitchen Host',
      foodSafetyLicenseNumber: 'DEMO-TS-101',
    });
    expect(restReg.statusCode).toBe(201);
    const restId = restReg.body.data.restaurant._id;

    const restLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'kitchen-ts@sg.in', password: 'Password@123' });
    expect(restLogin.statusCode).toBe(200);
    const restToken = restLogin.body.data.token;
    const dbOwnerAfterLogin = await User.findOne({ email: 'kitchen-ts@sg.in' });
    expect(dbOwnerAfterLogin.lastLoginAt).toBeTruthy();

    // Admin login & approve -> sets approvedAt
    const adminLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'timeline-admin@sg.in', password: 'Password@123' });
    const adminToken = adminLogin.body.data.token;

    const approveRes = await request(app)
      .patch(`/api/admin/verifications/${restId}/approve`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ notes: 'Verified on test' });
    expect(approveRes.statusCode).toBe(200);
    const verifiedRest = await Restaurant.findById(restId);
    expect(verifiedRest.approvedAt).toBeTruthy();

    // 2. Rejects impossible future preparedAt
    const futurePrepRes = await request(app)
      .post('/api/food')
      .set('Authorization', `Bearer ${restToken}`)
      .send({
        foodName: 'Future Dish',
        description: 'Should fail future prep check',
        category: 'meals',
        listingType: 'discounted',
        originalPrice: 120,
        discountedPrice: 60,
        quantityAvailable: 5,
        preparationDateTime: new Date(Date.now() + 2 * 3600000).toISOString(),
        pickupStartTime: new Date().toISOString(),
        pickupDeadline: new Date(Date.now() + 4 * 3600000).toISOString(),
        foodSafetyDeclaration: { declaredByRestaurant: true },
      });
    expect(futurePrepRes.statusCode).toBe(400);

    // 3. Valid listing creation records server publishedAt/listedAt/lastUpdatedAt (ignores client-forged listedAt)
    const forgedPast = new Date('2020-01-01T00:00:00.000Z').toISOString();
    const createFoodRes = await request(app)
      .post('/api/food')
      .set('Authorization', `Bearer ${restToken}`)
      .send({
        foodName: 'Masala Dosa Pack',
        description: 'Hot crisp dosa packs',
        category: 'breakfast',
        listingType: 'discounted',
        originalPrice: 100,
        discountedPrice: 50,
        quantityAvailable: 4,
        preparationDateTime: new Date(Date.now() - 1800000).toISOString(),
        listedAt: forgedPast,
        pickupStartTime: new Date().toISOString(),
        pickupDeadline: new Date(Date.now() + 4 * 3600000).toISOString(),
        foodSafetyDeclaration: { declaredByRestaurant: true },
      });
    expect(createFoodRes.statusCode).toBe(201);
    const createdFood = await FoodListing.findById(createFoodRes.body.data.listing._id);
    expect(createdFood.publishedAt).toBeTruthy();
    expect(createdFood.listedAt.getFullYear()).toBeGreaterThanOrEqual(2025);
    expect(createdFood.availableFrom).toBeTruthy();
    expect(createdFood.expiresAt).toBeTruthy();
    expect(createdFood.bestBefore).toBeTruthy();
    expect(createdFood.lastUpdatedAt).toBeTruthy();

    // 4. Customer order lifecycle records requestedAt -> approvedAt -> pickedUpAt -> completedAt + ActivityHistory
    const custReg = await request(app).post('/api/auth/register').send({
      name: 'Customer TS',
      email: 'cust-ts@sg.in',
      phone: '9999990002',
      password: 'Password@123',
      role: 'customer',
      address: 'Vijayawada',
    });
    const custToken = custReg.body.data.token;

    const otherCust = await request(app).post('/api/auth/register').send({
      name: 'Other Cust',
      email: 'other-ts@sg.in',
      phone: '9999990003',
      password: 'Password@123',
      role: 'customer',
      address: 'Vijayawada',
    });

    const orderRes = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${custToken}`)
      .send({ items: [{ foodListingId: createdFood._id, quantity: 1 }] });
    expect(orderRes.statusCode).toBe(201);
    const orderId = orderRes.body.data.order._id;

    await request(app)
      .patch(`/api/orders/${orderId}/accept`)
      .set('Authorization', `Bearer ${restToken}`);
    await request(app)
      .patch(`/api/orders/${orderId}/ready`)
      .set('Authorization', `Bearer ${restToken}`);
    const passRes = await request(app)
      .get(`/api/orders/${orderId}/pickup-pass`)
      .set('Authorization', `Bearer ${custToken}`);
    await request(app)
      .patch(`/api/orders/${orderId}/verify-pickup`)
      .set('Authorization', `Bearer ${restToken}`)
      .send({ pickupCode: passRes.body.data.pickupPass.pickupCode });

    const finalOrder = await Order.findById(orderId);
    expect(finalOrder.requestedAt).toBeTruthy();
    expect(finalOrder.approvedAt).toBeTruthy();
    expect(finalOrder.pickedUpAt).toBeTruthy();
    expect(finalOrder.completedAt).toBeTruthy();

    // Timeline scoped cleanly & rejects other customers
    const otherCustTimeline = await request(app)
      .get(`/api/activity?entityType=order&entityId=${orderId}`)
      .set('Authorization', `Bearer ${otherCust.body.data.token}`);
    expect(otherCustTimeline.statusCode).toBe(403);

    const custTimeline = await request(app)
      .get(`/api/activity?entityType=order&entityId=${orderId}`)
      .set('Authorization', `Bearer ${custToken}`);
    expect(custTimeline.statusCode).toBe(200);
    const actions = custTimeline.body.data.activities.map((a) => a.action);
    expect(actions).toContain('order.requested');
    expect(actions).toContain('order.approved');
    expect(actions).toContain('order.ready_for_pickup');
    expect(actions).toContain('order.completed');

    // Admin activity endpoint surfaces ActivityHistory cleanly
    const adminLogs = await request(app)
      .get('/api/admin/activity-logs')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminLogs.statusCode).toBe(200);
    expect(adminLogs.body.data.logs.length).toBeGreaterThan(0);
    expect(await ActivityHistory.countDocuments({ actorId: admin._id })).toBeGreaterThanOrEqual(1);
  });
});
