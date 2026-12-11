import request from 'supertest';
import app from '../app.js';
import User from '../models/User.js';
import Restaurant from '../models/Restaurant.js';
import { setupTestDB, clearTestDB, teardownTestDB } from './setup.js';

beforeAll(async () => {
  await setupTestDB();
});

beforeEach(async () => {
  await clearTestDB();
});

afterAll(async () => {
  await teardownTestDB();
});

describe('Authentication, Roles, and Verification APIs', () => {
  it('registers a customer and returns JWT token without password', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'Ravi Kumar',
      email: 'ravi@example.com',
      phone: '9876543210',
      password: 'Password@123',
      role: 'customer',
      address: 'Benz Circle, Vijayawada',
      location: { type: 'Point', coordinates: [80.6518, 16.4998] },
    });

    expect(res.statusCode).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.token).toBeDefined();
    expect(res.body.data.user.email).toBe('ravi@example.com');
    expect(res.body.data.user.password).toBeUndefined();
    expect(res.body.data.user.isVerified).toBe(true);
  });

  it('prevents public registration as admin', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'Fake Admin',
      email: 'fakeadmin@example.com',
      phone: '9876543210',
      password: 'Password@123',
      role: 'admin',
      address: 'Vijayawada',
    });

    expect(res.statusCode).toBe(400);
    expect(res.body.success).toBe(false);
  });

  it('logs in valid user and rejects invalid credentials', async () => {
    await request(app).post('/api/auth/register').send({
      name: 'Sita Devi',
      email: 'sita@example.com',
      phone: '9876543211',
      password: 'Password@123',
      role: 'customer',
      address: 'Labbipet, Vijayawada',
    });

    const validLogin = await request(app).post('/api/auth/login').send({
      email: 'sita@example.com',
      password: 'Password@123',
    });
    expect(validLogin.statusCode).toBe(200);
    expect(validLogin.body.data.token).toBeDefined();

    const invalidLogin = await request(app).post('/api/auth/login').send({
      email: 'sita@example.com',
      password: 'WrongPassword',
    });
    expect(invalidLogin.statusCode).toBe(401);
    expect(invalidLogin.body.success).toBe(false);
  });

  it('enforces role authorization and blocks unauthorized access', async () => {
    const custRes = await request(app).post('/api/auth/register').send({
      name: 'Customer One',
      email: 'cust1@example.com',
      phone: '9876543212',
      password: 'Password@123',
      role: 'customer',
      address: 'Vijayawada',
    });

    const customerToken = custRes.body.data.token;

    // Unauthenticated request blocked
    const noAuth = await request(app).get('/api/auth/me');
    expect(noAuth.statusCode).toBe(401);

    // Customer trying to access admin dashboard is forbidden
    const adminRes = await request(app)
      .get('/api/admin/dashboard')
      .set('Authorization', `Bearer ${customerToken}`);
    expect(adminRes.statusCode).toBe(403);

    // Customer trying to publish food listing is forbidden
    const foodRes = await request(app)
      .post('/api/food')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({});
    expect(foodRes.statusCode).toBe(403);
  });

  it('requires admin verification before restaurant can publish listings', async () => {
    const admin = await User.create({
      name: 'Admin User',
      email: 'admin@test.com',
      phone: '9999999999',
      password: 'Password@123',
      role: 'admin',
      address: 'Vijayawada',
      isVerified: true,
      verificationStatus: 'verified',
    });

    const adminLogin = await request(app).post('/api/auth/login').send({
      email: 'admin@test.com',
      password: 'Password@123',
    });
    const adminToken = adminLogin.body.data.token;

    const restReg = await request(app).post('/api/auth/register').send({
      name: 'Owner Raj',
      email: 'owner@restaurant.com',
      phone: '9848011223',
      password: 'Password@123',
      role: 'restaurant',
      address: 'MG Road, Vijayawada',
      restaurantName: 'Raj Veg Kitchen',
      restaurantType: 'restaurant',
      ownerName: 'Owner Raj',
      foodSafetyLicenseNumber: 'FSSAI-12345',
    });

    expect(restReg.statusCode).toBe(201);
    const restToken = restReg.body.data.token;
    const restaurantId = restReg.body.data.restaurant._id;

    // Pending restaurant cannot create food listing
    const blockedAttempt = await request(app)
      .post('/api/food')
      .set('Authorization', `Bearer ${restToken}`)
      .send({
        foodName: 'Veg Thali',
        description: 'Fresh meal',
        category: 'meals',
        listingType: 'discounted',
        originalPrice: 150,
        discountedPrice: 75,
        quantityAvailable: 5,
        preparationDateTime: new Date().toISOString(),
        pickupStartTime: new Date().toISOString(),
        pickupDeadline: new Date(Date.now() + 3600000).toISOString(),
        foodSafetyDeclaration: { declaredByRestaurant: true },
      });
    expect(blockedAttempt.statusCode).toBe(403);

    // Admin approves restaurant verification
    const approveRes = await request(app)
      .patch(`/api/admin/verifications/${restaurantId}/approve`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ notes: 'FSSAI verified' });
    expect(approveRes.statusCode).toBe(200);
    expect(approveRes.body.data.restaurant.verificationStatus).toBe('verified');

    const updatedRest = await Restaurant.findById(restaurantId);
    expect(updatedRest.verificationStatus).toBe('verified');
    expect(admin._id).toBeDefined();
  });
});
