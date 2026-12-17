import { jest } from '@jest/globals';
import { v2 as cloudinary } from 'cloudinary';
import request from 'supertest';
import app from '../app.js';
import User from '../models/User.js';
import Restaurant from '../models/Restaurant.js';
import { setupTestDB, clearTestDB, teardownTestDB } from './setup.js';

const PNG_1X1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64'
);
const JPEG_MAGIC = Buffer.concat([
  Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]),
  Buffer.from('mock-jpeg-data'),
]);
const WEBP_MAGIC = Buffer.concat([
  Buffer.from('RIFF\x24\x00\x00\x00WEBP', 'binary'),
  Buffer.from('VP8 mock'),
]);

const origCloudName = process.env.CLOUDINARY_CLOUD_NAME;
const origApiKey = process.env.CLOUDINARY_API_KEY;
const origApiSecret = process.env.CLOUDINARY_API_SECRET;
const origDemo = process.env.DEMO_MODE;

beforeAll(async () => {
  await setupTestDB();
});

beforeEach(async () => {
  await clearTestDB();
  process.env.DEMO_MODE = 'true';
  process.env.CLOUDINARY_CLOUD_NAME = 'surplusguard-test';
  process.env.CLOUDINARY_API_KEY = '123456789012345';
  process.env.CLOUDINARY_API_SECRET = 'super_secret_test_cloudinary_key';
});

afterEach(() => {
  jest.restoreAllMocks();
});

afterAll(async () => {
  process.env.CLOUDINARY_CLOUD_NAME = origCloudName;
  process.env.CLOUDINARY_API_KEY = origApiKey;
  process.env.CLOUDINARY_API_SECRET = origApiSecret;
  process.env.DEMO_MODE = origDemo;
  await teardownTestDB();
});

describe('Cloudinary Signed Upload & Image Flows', () => {
  it('generates exact Cloudinary signature on backend via api_sign_request without leaking apiSecret', async () => {
    const restReg = await request(app).post('/api/auth/register').send({
      name: 'Cloud Rest Owner',
      email: 'cloud-rest@test.local',
      phone: '9876543210',
      password: 'Password@123',
      role: 'restaurant',
      address: 'MG Road, Vijayawada',
      restaurantName: 'Green Spoon',
      restaurantType: 'restaurant',
      ownerName: 'Cloud Rest Owner',
      foodSafetyLicenseNumber: 'FSSAI1234567890',
    });
    expect(restReg.statusCode).toBe(201);
    const token = restReg.body.data.token;

    // Unauthenticated rejected
    const unauthRes = await request(app).post('/api/uploads/signature').send({});
    expect(unauthRes.statusCode).toBe(401);
    expect(unauthRes.body.code).toBe('AUTH_TOKEN_INVALID');

    // Valid signature request defaulting to folder surplusguard/food
    const sigRes = await request(app)
      .post('/api/uploads/signature')
      .set('Authorization', `Bearer ${token}`)
      .send({ folder: 'surplusguard/food' });

    expect(sigRes.statusCode).toBe(200);
    const data = sigRes.body.data;
    expect(data.cloudName).toBe('surplusguard-test');
    expect(data.apiKey).toBe('123456789012345');
    expect(data.folder).toBe('surplusguard/food');
    expect(data.allowedFormats).toBe('jpg,jpeg,png,webp');
    expect(typeof data.timestamp).toBe('number');
    expect(data.uploadUrl).toBe('https://api.cloudinary.com/v1_1/surplusguard-test/image/upload');

    // Verify no secret exposed
    expect(JSON.stringify(sigRes.body)).not.toContain('super_secret_test_cloudinary_key');

    // Recompute signature using exact returned parameters -> must match identically
    const expectedSig = cloudinary.utils.api_sign_request(
      {
        allowed_formats: data.allowedFormats,
        folder: data.folder,
        timestamp: data.timestamp,
      },
      process.env.CLOUDINARY_API_SECRET
    );
    expect(data.signature).toBe(expectedSig);

    // Reject disallowed folder traversal
    const badFolderRes = await request(app)
      .post('/api/uploads/signature')
      .set('Authorization', `Bearer ${token}`)
      .send({ folder: '../etc/passwd' });
    expect(badFolderRes.statusCode).toBe(400);
    expect(badFolderRes.body.code).toBe('INVALID_UPLOAD_FOLDER');

    // Missing credentials yields explicit 503 CLOUDINARY_NOT_CONFIGURED
    delete process.env.CLOUDINARY_API_SECRET;
    const missingRes = await request(app)
      .post('/api/uploads/signature')
      .set('Authorization', `Bearer ${token}`)
      .send({});
    expect(missingRes.statusCode).toBe(503);
    expect(missingRes.body.code).toBe('CLOUDINARY_NOT_CONFIGURED');
  });

  it('supports restaurant food uploads, NGO profile uploads, customer profile uploads, and multipart validation', async () => {
    // Register Restaurant, NGO, and Customer
    const restReg = await request(app).post('/api/auth/register').send({
      name: 'Bistro Chef',
      email: 'chef@test.local',
      phone: '9000000001',
      password: 'Password@123',
      role: 'restaurant',
      address: 'Benz Circle, Vijayawada',
      restaurantName: 'Bistro Kitchen',
      restaurantType: 'restaurant',
      ownerName: 'Bistro Chef',
      foodSafetyLicenseNumber: 'FSSAI9998887776',
    });
    const restToken = restReg.body.data.token;

    const ngoReg = await request(app).post('/api/auth/register').send({
      name: 'Hope Care NGO',
      email: 'ngo-upload@test.local',
      phone: '9000000002',
      password: 'Password@123',
      role: 'ngo',
      address: 'Guntur Main Rd',
      organizationName: 'Hope Care Trust',
      organizationType: 'ngo',
      registrationNumber: 'NGO-REG-402',
      contactPerson: 'Sita Devi',
    });
    const ngoToken = ngoReg.body.data.token;

    const custReg = await request(app).post('/api/auth/register').send({
      name: 'Customer Priya',
      email: 'cust-upload@test.local',
      phone: '9000000003',
      password: 'Password@123',
      role: 'customer',
      address: 'Vijayawada',
    });
    const custToken = custReg.body.data.token;

    // 1. Restaurant Food Listing via pre-uploaded signed Cloudinary URL + metadata
    const signedFoodRes = await request(app)
      .post('/api/food')
      .set('Authorization', `Bearer ${restToken}`)
      .send({
        foodName: 'Veg Pulao Bowl',
        description: 'Freshly prepared surplus veg pulao portions.',
        category: 'meals',
        listingType: 'discounted',
        originalPrice: 200,
        discountedPrice: 80,
        quantityAvailable: 5,
        preparationDateTime: new Date(Date.now() - 3600000).toISOString(),
        pickupStartTime: new Date(Date.now() - 60000).toISOString(),
        pickupDeadline: new Date(Date.now() + 3600000 * 4).toISOString(),
        storageInstructions: 'Keep warm above 60C.',
        foodSafetyDeclaration: { declaredByRestaurant: true },
        foodImage: 'https://res.cloudinary.com/surplusguard-test/image/upload/v1/surplusguard/food/pulao.jpg',
        foodImageMetadata: {
          publicId: 'surplusguard/food/pulao',
          format: 'jpg',
          bytes: 12000,
        },
      });
    expect(signedFoodRes.statusCode).toBe(201);
    expect(signedFoodRes.body.data.listing.foodImage).toContain('surplusguard/food/pulao.jpg');
    expect(signedFoodRes.body.data.listing.foodImageMetadata.storage).toBe('cloudinary');

    // 2. Multipart fallback with Invalid Signature error from Cloudinary surfaces 502 cleanly
    jest.spyOn(cloudinary.uploader, 'upload').mockRejectedValueOnce({
      http_code: 401,
      message: 'Invalid Signature deadbeef',
    });
    const sigErrRes = await request(app)
      .put('/api/restaurants/profile')
      .set('Authorization', `Bearer ${restToken}`)
      .attach('profileImage', JPEG_MAGIC, { filename: 'rest.jpg', contentType: 'image/jpeg' });
    expect(sigErrRes.statusCode).toBe(502);
    expect(sigErrRes.body.code).toBe('CLOUDINARY_INVALID_SIGNATURE');
    expect(sigErrRes.body.message).toContain('Invalid Signature');

    // 3. NGO Profile Image Upload (WEBP via mocked Cloudinary uploader)
    jest.spyOn(cloudinary.uploader, 'upload').mockResolvedValueOnce({
      secure_url: 'https://res.cloudinary.com/surplusguard-test/image/upload/v1/surplusguard/profiles/ngo.webp',
      public_id: 'surplusguard/profiles/ngo',
      format: 'webp',
      bytes: 2048,
      width: 200,
      height: 200,
    });
    const ngoImgRes = await request(app)
      .put('/api/users/profile')
      .set('Authorization', `Bearer ${ngoToken}`)
      .field('organizationName', 'Hope Care Trust')
      .attach('profileImage', WEBP_MAGIC, { filename: 'ngo.webp', contentType: 'image/webp' });
    expect(ngoImgRes.statusCode).toBe(200);
    expect(ngoImgRes.body.data.user.profileImage).toContain('surplusguard/profiles/ngo.webp');

    // 4. Customer Profile Image Upload (PNG via signed URL)
    const custImgRes = await request(app)
      .put('/api/users/profile')
      .set('Authorization', `Bearer ${custToken}`)
      .send({
        name: 'Customer Priya Updated',
        profileImage: 'https://res.cloudinary.com/surplusguard-test/image/upload/v1/surplusguard/profiles/priya.png',
        profileImageMetadata: { publicId: 'surplusguard/profiles/priya', format: 'png' },
      });
    expect(custImgRes.statusCode).toBe(200);
    expect(custImgRes.body.data.user.profileImage).toContain('priya.png');

    // 5. Reject spoofed non-image file content cleanly (400)
    const badFileRes = await request(app)
      .put('/api/users/profile')
      .set('Authorization', `Bearer ${custToken}`)
      .attach('profileImage', Buffer.from('not a real png file content at all'), {
        filename: 'fake.png',
        contentType: 'image/png',
      });
    expect(badFileRes.statusCode).toBe(400);

    // 6. Restaurant food multipart PNG upload succeeds cleanly when Cloudinary resolves
    jest.spyOn(cloudinary.uploader, 'upload').mockResolvedValueOnce({
      secure_url: 'https://res.cloudinary.com/surplusguard-test/image/upload/v1/surplusguard/food/idli.png',
      public_id: 'surplusguard/food/idli',
      format: 'png',
      bytes: PNG_1X1.length,
    });
    const restFoodMultipart = await request(app)
      .post('/api/food')
      .set('Authorization', `Bearer ${restToken}`)
      .field('foodName', 'Breakfast Idli Pack')
      .field('description', 'Fresh idli portions for breakfast.')
      .field('category', 'breakfast')
      .field('listingType', 'donation')
      .field('originalPrice', '0')
      .field('discountedPrice', '0')
      .field('quantityAvailable', '8')
      .field('preparationDateTime', new Date(Date.now() - 3600000).toISOString())
      .field('pickupStartTime', new Date(Date.now() - 60000).toISOString())
      .field('pickupDeadline', new Date(Date.now() + 3600000 * 4).toISOString())
      .field('storageInstructions', 'Keep covered in food-grade containers.')
      .field('foodSafetyDeclaration', JSON.stringify({ declaredByRestaurant: true }))
      .attach('foodImage', PNG_1X1, { filename: 'idli.png', contentType: 'image/png' });
    expect(restFoodMultipart.statusCode).toBe(201);
    expect(restFoodMultipart.body.data.listing.foodImage).toContain('surplusguard/food/idli.png');
  });
});
