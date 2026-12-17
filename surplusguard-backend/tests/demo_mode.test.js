import request from 'supertest';
import app from '../app.js';
import User from '../models/User.js';
import Restaurant from '../models/Restaurant.js';
import { setupTestDB, clearTestDB, teardownTestDB } from './setup.js';
import { bootstrapAdmin } from '../scripts/bootstrapAdmin.js';

const ORIGINAL_DEMO_MODE = process.env.DEMO_MODE;

beforeAll(async () => {
  await setupTestDB();
});

beforeEach(async () => {
  await clearTestDB();
  delete process.env.DEMO_MODE;
});

afterAll(async () => {
  if (ORIGINAL_DEMO_MODE === undefined) {
    delete process.env.DEMO_MODE;
  } else {
    process.env.DEMO_MODE = ORIGINAL_DEMO_MODE;
  }
  await teardownTestDB();
});

const registerDemoRestaurant = async (email = 'demo-rest@sg.in', license = 'FSSAI-DEMO-2026') => {
  return request(app).post('/api/auth/register').send({
    name: 'Demo Chef',
    email,
    phone: '9876543210',
    password: 'Password@123',
    role: 'restaurant',
    address: 'MG Road, Vijayawada',
    location: { type: 'Point', coordinates: [80.648, 16.5062] },
    restaurantName: 'Demo Kitchen Bistro',
    restaurantType: 'restaurant',
    ownerName: 'Demo Chef',
    foodSafetyLicenseNumber: license,
  });
};

describe('Prototype / Demo Verification Mode (DEMO_MODE)', () => {
  it('supports full restaurant -> customer order -> NGO donation workflow when DEMO_MODE=true', async () => {
    process.env.DEMO_MODE = 'true';

    // 1. Health endpoint reflects demoMode: true
    const healthRes = await request(app).get('/api/health');
    expect(healthRes.statusCode).toBe(200);
    expect(healthRes.body.data.demoMode).toBe(true);

    // 2. Rejects malformed/invalid short FSSAI license numbers even in DEMO_MODE
    const invalidFssaiRes = await registerDemoRestaurant('bad@sg.in', '12');
    expect(invalidFssaiRes.statusCode).toBe(400);

    // 3. Accepts dummy demo FSSAI license number without admin approval and sets demo_verified
    const regRes = await registerDemoRestaurant('demo1@sg.in', 'DEMO-FSSAI-9001');
    expect(regRes.statusCode).toBe(201);
    expect(regRes.body.data.demoMode).toBe(true);
    expect(regRes.body.data.user.verificationStatus).toBe('demo_verified');
    expect(regRes.body.data.user.isVerified).toBe(true);
    expect(regRes.body.data.restaurant.verificationStatus).toBe('demo_verified');

    const restaurantToken = regRes.body.data.token;
    const restaurantId = regRes.body.data.restaurant._id;

    // Verify MongoDB persistence explicitly
    const dbUser = await User.findById(regRes.body.data.user._id);
    const dbRest = await Restaurant.findById(restaurantId);
    expect(dbUser.verificationStatus).toBe('demo_verified');
    expect(dbRest.verificationStatus).toBe('demo_verified');

    // 4. Restaurant dashboard returns demo_verified + demoMode: true
    const dashRes = await request(app)
      .get('/api/restaurants/dashboard')
      .set('Authorization', `Bearer ${restaurantToken}`);
    expect(dashRes.statusCode).toBe(200);
    expect(dashRes.body.data.verificationStatus).toBe('demo_verified');
    expect(dashRes.body.data.demoMode).toBe(true);

    // 5. Restaurant can create, edit, and delete listings in DEMO_MODE
    const createDiscountRes = await request(app)
      .post('/api/food')
      .set('Authorization', `Bearer ${restaurantToken}`)
      .send({
        foodName: 'Demo Veg Pulao Pack',
        description: 'Freshly prepared surplus pulao packs',
        category: 'meals',
        listingType: 'discounted',
        originalPrice: 180,
        discountedPrice: 90,
        quantityAvailable: 6,
        quantityUnit: 'boxes',
        preparationDateTime: new Date().toISOString(),
        pickupStartTime: new Date().toISOString(),
        pickupDeadline: new Date(Date.now() + 4 * 3600000).toISOString(),
        foodSafetyDeclaration: { declaredByRestaurant: true },
      });
    expect(createDiscountRes.statusCode).toBe(201);
    const discountId = createDiscountRes.body.data.listing._id;

    const editRes = await request(app)
      .put(`/api/food/${discountId}`)
      .set('Authorization', `Bearer ${restaurantToken}`)
      .send({ discountedPrice: 85 });
    expect(editRes.statusCode).toBe(200);
    expect(editRes.body.data.listing.discountedPrice).toBe(85);

    const createDonationRes = await request(app)
      .post('/api/food')
      .set('Authorization', `Bearer ${restaurantToken}`)
      .send({
        foodName: 'Demo Chapati & Dal Donation',
        description: 'Surplus wholesome meals for shelter',
        category: 'meals',
        listingType: 'donation',
        originalPrice: 0,
        discountedPrice: 0,
        quantityAvailable: 10,
        quantityUnit: 'portions',
        preparationDateTime: new Date().toISOString(),
        pickupStartTime: new Date().toISOString(),
        pickupDeadline: new Date(Date.now() + 4 * 3600000).toISOString(),
        foodSafetyDeclaration: { declaredByRestaurant: true },
      });
    expect(createDonationRes.statusCode).toBe(201);
    const donationListingId = createDonationRes.body.data.listing._id;

    // Extra listing to verify delete permission
    const tempListingRes = await request(app)
      .post('/api/food')
      .set('Authorization', `Bearer ${restaurantToken}`)
      .send({
        foodName: 'Temporary Samosa Tray',
        description: 'Temporary listing to test deletion',
        category: 'snacks',
        listingType: 'discounted',
        originalPrice: 100,
        discountedPrice: 50,
        quantityAvailable: 2,
        preparationDateTime: new Date().toISOString(),
        pickupStartTime: new Date().toISOString(),
        pickupDeadline: new Date(Date.now() + 3600000).toISOString(),
        foodSafetyDeclaration: { declaredByRestaurant: true },
      });
    expect(tempListingRes.statusCode).toBe(201);
    const delRes = await request(app)
      .delete(`/api/food/${tempListingRes.body.data.listing._id}`)
      .set('Authorization', `Bearer ${restaurantToken}`);
    expect(delRes.statusCode).toBe(200);

    // 6. Marketplace & Restaurants list show demo_verified listings publicly
    const marketRes = await request(app).get('/api/food');
    expect(marketRes.statusCode).toBe(200);
    const marketIds = marketRes.body.data.listings.map((l) => l._id);
    expect(marketIds).toContain(discountId);
    expect(marketIds).toContain(donationListingId);

    const pubRestRes = await request(app).get('/api/restaurants');
    expect(pubRestRes.statusCode).toBe(200);
    expect(pubRestRes.body.data.restaurants.some((r) => r._id === restaurantId)).toBe(true);

    // 7. Customer purchases discounted food using Pay at Pickup & restaurant completes pickup
    const custReg = await request(app).post('/api/auth/register').send({
      name: 'Demo Customer',
      email: 'demo-cust@sg.in',
      phone: '9876543211',
      password: 'Password@123',
      role: 'customer',
      address: 'Vijayawada',
    });
    const custToken = custReg.body.data.token;

    const orderRes = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${custToken}`)
      .send({ items: [{ foodListingId: discountId, quantity: 2 }] });
    expect(orderRes.statusCode).toBe(201);
    const orderId = orderRes.body.data.order._id;

    const passRes = await request(app)
      .get(`/api/orders/${orderId}/pickup-pass`)
      .set('Authorization', `Bearer ${custToken}`);
    const orderOtp = passRes.body.data.pickupPass.pickupCode;

    const acceptOrderRes = await request(app)
      .patch(`/api/orders/${orderId}/accept`)
      .set('Authorization', `Bearer ${restaurantToken}`);
    expect(acceptOrderRes.statusCode).toBe(200);

    await request(app)
      .patch(`/api/orders/${orderId}/ready`)
      .set('Authorization', `Bearer ${restaurantToken}`);

    const verifyOrderRes = await request(app)
      .patch(`/api/orders/${orderId}/verify-pickup`)
      .set('Authorization', `Bearer ${restaurantToken}`)
      .send({ pickupCode: orderOtp });
    expect(verifyOrderRes.statusCode).toBe(200);
    expect(verifyOrderRes.body.data.order.orderStatus).toBe('completed');
    expect(verifyOrderRes.body.data.order.paymentStatus).toBe('paid');

    // 8. Verified NGO requests free donation & demo restaurant accepts/completes handover
    await User.create({
      name: 'Hope Trust Coordinator',
      email: 'hope-ngo@sg.in',
      phone: '9876543212',
      password: 'Password@123',
      role: 'ngo',
      address: 'Vijayawada',
      isVerified: true,
      verificationStatus: 'verified',
      ngoDetails: {
        organizationName: 'Hope Trust Shelter',
        organizationType: 'ngo',
        registrationNumber: 'NGO-DEMO-01',
        contactPerson: 'Suresh',
      },
    });
    const ngoLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'hope-ngo@sg.in', password: 'Password@123' });
    const ngoToken = ngoLogin.body.data.token;

    const donReqRes = await request(app)
      .post('/api/donations/request')
      .set('Authorization', `Bearer ${ngoToken}`)
      .send({
        foodListingId: donationListingId,
        requestedQuantity: 4,
        numberOfBeneficiaries: 8,
        contactPerson: 'Suresh',
        contactPhone: '9876543212',
        notes: 'Evening shelter dinner',
      });
    expect(donReqRes.statusCode).toBe(201);
    const donationReqId = donReqRes.body.data.donationRequest._id;

    const acceptDonRes = await request(app)
      .patch(`/api/donations/${donationReqId}/accept`)
      .set('Authorization', `Bearer ${restaurantToken}`);
    expect(acceptDonRes.statusCode).toBe(200);

    const donPassRes = await request(app)
      .get(`/api/donations/${donationReqId}/pickup-pass`)
      .set('Authorization', `Bearer ${ngoToken}`);
    expect(donPassRes.statusCode).toBe(200);
    const donOtp = donPassRes.body.data.pickupPass.pickupCode;

    await request(app)
      .patch(`/api/donations/${donationReqId}/ready`)
      .set('Authorization', `Bearer ${restaurantToken}`);

    const verifyDonRes = await request(app)
      .patch(`/api/donations/${donationReqId}/verify-pickup`)
      .set('Authorization', `Bearer ${restaurantToken}`)
      .send({ pickupCode: donOtp });
    expect(verifyDonRes.statusCode).toBe(200);
    expect(verifyDonRes.body.data.donationRequest.status).toBe('completed');

    // 9. Admin dashboard keeps demo_verified separate from official verified count
    await User.create({
      name: 'Admin User',
      email: 'admin-demo@sg.in',
      phone: '9876543299',
      password: 'Password@123',
      role: 'admin',
      address: 'HQ',
      isVerified: true,
      verificationStatus: 'verified',
    });
    const adminLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'admin-demo@sg.in', password: 'Password@123' });
    const adminDashRes = await request(app)
      .get('/api/admin/dashboard')
      .set('Authorization', `Bearer ${adminLogin.body.data.token}`);
    expect(adminDashRes.statusCode).toBe(200);
    expect(adminDashRes.body.data.verifiedRestaurants).toBe(0);
    expect(adminDashRes.body.data.demoVerifiedRestaurants).toBe(1);
    expect(adminDashRes.body.data.demoMode).toBe(true);
  });

  it('restores strict admin verification and blocks demo_verified when DEMO_MODE=false', async () => {
    // First create a restaurant while DEMO_MODE=true
    process.env.DEMO_MODE = 'true';
    const demoReg = await registerDemoRestaurant('demoturnedoff@sg.in', 'DEMO-999111');
    expect(demoReg.statusCode).toBe(201);
    expect(demoReg.body.data.restaurant.verificationStatus).toBe('demo_verified');
    const demoToken = demoReg.body.data.token;

    const listingRes = await request(app)
      .post('/api/food')
      .set('Authorization', `Bearer ${demoToken}`)
      .send({
        foodName: 'Evening Meals',
        description: 'Meals',
        category: 'meals',
        listingType: 'discounted',
        originalPrice: 120,
        discountedPrice: 60,
        quantityAvailable: 4,
        preparationDateTime: new Date().toISOString(),
        pickupStartTime: new Date().toISOString(),
        pickupDeadline: new Date(Date.now() + 3600000).toISOString(),
        foodSafetyDeclaration: { declaredByRestaurant: true },
      });
    expect(listingRes.statusCode).toBe(201);
    const listingId = listingRes.body.data.listing._id;

    // Now switch DEMO_MODE=false (Production Safety)
    process.env.DEMO_MODE = 'false';

    // 1. Existing demo_verified restaurant is blocked from creating new listings
    const blockedCreate = await request(app)
      .post('/api/food')
      .set('Authorization', `Bearer ${demoToken}`)
      .send({
        foodName: 'Blocked Dish',
        description: 'Should be blocked in prod',
        category: 'meals',
        listingType: 'discounted',
        originalPrice: 100,
        discountedPrice: 50,
        quantityAvailable: 2,
        preparationDateTime: new Date().toISOString(),
        pickupStartTime: new Date().toISOString(),
        pickupDeadline: new Date(Date.now() + 3600000).toISOString(),
        foodSafetyDeclaration: { declaredByRestaurant: true },
      });
    expect(blockedCreate.statusCode).toBe(403);

    // 2. Demo restaurant listing is hidden from public marketplace when DEMO_MODE=false
    const prodMarket = await request(app).get('/api/food');
    expect(prodMarket.statusCode).toBe(200);
    expect(prodMarket.body.data.listings.some((l) => l._id === listingId)).toBe(false);

    // 3. New restaurant registering in DEMO_MODE=false stays pending & cannot publish
    const prodReg = await registerDemoRestaurant('prod-rest@sg.in', '10124001000482');
    expect(prodReg.statusCode).toBe(201);
    expect(prodReg.body.data.user.verificationStatus).toBe('pending');
    expect(prodReg.body.data.user.isVerified).toBe(false);
    expect(prodReg.body.data.restaurant.verificationStatus).toBe('pending');

    const pendingCreate = await request(app)
      .post('/api/food')
      .set('Authorization', `Bearer ${prodReg.body.data.token}`)
      .send({
        foodName: 'Pending Dish',
        description: 'Blocked pending admin review',
        category: 'meals',
        listingType: 'discounted',
        originalPrice: 100,
        discountedPrice: 50,
        quantityAvailable: 2,
        preparationDateTime: new Date().toISOString(),
        pickupStartTime: new Date().toISOString(),
        pickupDeadline: new Date(Date.now() + 3600000).toISOString(),
        foodSafetyDeclaration: { declaredByRestaurant: true },
      });
    expect(pendingCreate.statusCode).toBe(403);
  });

  it('supports demo_verified NGO two-step handover -> collection and idempotent admin bootstrap', async () => {
    process.env.DEMO_MODE = 'true';
    process.env.ADMIN_EMAIL = 'admin@surplusguard.ai';
    process.env.ADMIN_PASSWORD = 'AdminTestPass@123';

    // 1. Idempotent Admin Bootstrap creates dedicated admin, then preserves on repeat
    const firstBoot = await bootstrapAdmin();
    expect(firstBoot.status).toBe('created');
    expect(firstBoot.email).toBe('admin@surplusguard.ai');

    const secondBoot = await bootstrapAdmin();
    expect(secondBoot.status).toBe('preserved');
    expect(secondBoot.preserved).toBe(true);

    const adminLoginRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'admin@surplusguard.ai', password: 'AdminTestPass@123' });
    expect(adminLoginRes.statusCode).toBe(200);
    expect(adminLoginRes.body.data.user.role).toBe('admin');
    const adminToken = adminLoginRes.body.data.token;

    const meRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(meRes.statusCode).toBe(200);
    expect(meRes.body.data.user.role).toBe('admin');

    // 2. Register demo restaurant and demo NGO under DEMO_MODE=true
    const restRes = await registerDemoRestaurant('handover-rest@sg.in', 'DEMO-HANDOVER-1');
    expect(restRes.statusCode).toBe(201);
    const restToken = restRes.body.data.token;
    const restId = restRes.body.data.restaurant._id;

    const ngoRes = await request(app).post('/api/auth/register').send({
      name: 'Hope Care',
      email: 'hope-demo@sg.in',
      phone: '9888877776',
      password: 'Password@123',
      role: 'ngo',
      address: 'Vijayawada',
      organizationName: "Hope Children's Home",
      organizationType: 'orphanage',
      registrationNumber: 'AP-NGO-DEMO-99',
      contactPerson: 'Ramesh',
    });
    expect(ngoRes.statusCode).toBe(201);
    expect(ngoRes.body.data.user.verificationStatus).toBe('demo_verified');
    expect(ngoRes.body.data.user.isDemo).toBe(true);
    const ngoToken = ngoRes.body.data.token;

    // Role isolation: NGO blocked from admin routes (403)
    const unauthAdmin = await request(app)
      .get('/api/admin/dashboard')
      .set('Authorization', `Bearer ${ngoToken}`);
    expect(unauthAdmin.statusCode).toBe(403);

    // 3. Donation listing -> NGO requests -> Restaurant accepts -> Handover -> NGO confirms collection
    const donListingRes = await request(app)
      .post('/api/food')
      .set('Authorization', `Bearer ${restToken}`)
      .send({
        foodName: 'Free Millet Meals',
        description: 'Warm lunch meals',
        category: 'meals',
        listingType: 'donation',
        originalPrice: 0,
        discountedPrice: 0,
        quantityAvailable: 8,
        quantityUnit: 'packs',
        preparationDateTime: new Date().toISOString(),
        pickupStartTime: new Date().toISOString(),
        pickupDeadline: new Date(Date.now() + 4 * 3600000).toISOString(),
        foodSafetyDeclaration: { declaredByRestaurant: true },
      });
    expect(donListingRes.statusCode).toBe(201);

    const reqRes = await request(app)
      .post('/api/donations/request')
      .set('Authorization', `Bearer ${ngoToken}`)
      .send({
        foodListingId: donListingRes.body.data.listing._id,
        requestedQuantity: 5,
        numberOfBeneficiaries: 15,
        contactPerson: 'Ramesh',
        contactPhone: '9888877776',
      });
    expect(reqRes.statusCode).toBe(201);
    const reqId = reqRes.body.data.donationRequest._id;

    await request(app)
      .patch(`/api/donations/${reqId}/accept`)
      .set('Authorization', `Bearer ${restToken}`);

    // Security: NGO cannot confirm collection before restaurant confirms handover
    const prematureConfirm = await request(app)
      .patch(`/api/donations/${reqId}/confirm-collection`)
      .set('Authorization', `Bearer ${ngoToken}`);
    expect(prematureConfirm.statusCode).toBe(400);

    const handoverRes = await request(app)
      .patch(`/api/donations/${reqId}/handover`)
      .set('Authorization', `Bearer ${restToken}`);
    expect(handoverRes.statusCode).toBe(200);
    expect(handoverRes.body.data.donationRequest.status).toBe('handed_over');

    const confirmRes = await request(app)
      .patch(`/api/donations/${reqId}/confirm-collection`)
      .set('Authorization', `Bearer ${ngoToken}`);
    expect(confirmRes.statusCode).toBe(200);
    expect(confirmRes.body.data.donationRequest.status).toBe('completed');

    // 4. Admin overview & analytics reflect real completed donation & suspension works
    const analyticsRes = await request(app)
      .get('/api/admin/analytics')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(analyticsRes.statusCode).toBe(200);
    expect(analyticsRes.body.data.completedDonations.count).toBe(1);
    expect(analyticsRes.body.data.estimatedMealsServed).toBe(15);

    const suspendRest = await request(app)
      .patch(`/api/admin/restaurants/${restId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ accountStatus: 'suspended', notes: 'Audit test' });
    expect(suspendRest.statusCode).toBe(200);
    expect(suspendRest.body.data.owner.accountStatus).toBe('suspended');

    // 5. DEMO_MODE=false blocks demo_verified NGO from new requests
    process.env.DEMO_MODE = 'false';
    const blockedNgoReq = await request(app)
      .post('/api/donations/request')
      .set('Authorization', `Bearer ${ngoToken}`)
      .send({
        foodListingId: donListingRes.body.data.listing._id,
        requestedQuantity: 1,
        numberOfBeneficiaries: 2,
        contactPerson: 'Ramesh',
        contactPhone: '9888877776',
      });
    expect(blockedNgoReq.statusCode).toBe(403);
  });
});
