import { jest } from '@jest/globals';
import request from 'supertest';
import app from '../app.js';
import User from '../models/User.js';
import FoodListing from '../models/FoodListing.js';
import KnowledgeDocument from '../models/KnowledgeDocument.js';
import DocumentChunk from '../models/DocumentChunk.js';
import { setupTestDB, clearTestDB, teardownTestDB } from './setup.js';

let adminToken;
let restaurantToken;
let restaurantId;
let customerToken;
let customer2Token;
let ngo1Token;
let ngo2Token;

const originalFetch = global.fetch;

/**
 * Deterministic mock for Gemini REST APIs (embeddings, chat/RAG, vision, voice, translation)
 * so integration tests verify chunking, vector similarity, citations, validation, and RBAC offline.
 */
const installMockGeminiFetch = () => {
  process.env.GEMINI_API_KEY = 'test_mock_gemini_key';
  process.env.RAG_MIN_SCORE = '0.25';

  global.fetch = jest.fn(async (url, options) => {
    const urlStr = String(url);
    const body = options?.body ? JSON.parse(options.body) : {};

    // Embedding endpoint
    if (urlStr.includes(':embedContent')) {
      const text = (body?.content?.parts?.[0]?.text || '').toLowerCase();
      // Deterministic topic vector: [rice/storage, donation/ngo, unrelated/quantum]
      const vec = [
        text.includes('rice') || text.includes('stored') || text.includes('5°c') ? 0.95 : 0.05,
        text.includes('ngo') || text.includes('donation') || text.includes('order') ? 0.9 : 0.05,
        text.includes('quantum') || text.includes('mars') ? 0.99 : 0.0,
      ];
      return {
        ok: true,
        status: 200,
        json: async () => ({ embedding: { values: vec } }),
      };
    }

    // GenerateContent endpoint
    if (urlStr.includes(':generateContent')) {
      const sysText = body?.systemInstruction?.parts?.[0]?.text || '';
      const userParts = body?.contents?.[body.contents.length - 1]?.parts || [];
      const userText = userParts.map((p) => p.text || '').join(' ');

      // Vision analysis
      if (sysText.includes('culinary visual assistant')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: JSON.stringify({
                        foodName: 'Vegetable Biryani',
                        category: 'biryani',
                        description: 'A rice-based dish prepared with vegetables and spices.',
                        tags: ['Rice', 'Vegetarian', 'Indian Food'],
                        possibleVisibleIngredients: ['Basmati Rice', 'Carrots', 'Peas'],
                        dietarySuggestion: 'vegetarian',
                      }),
                    },
                  ],
                },
              },
            ],
          }),
        };
      }

      // Voice listing extraction
      if (sysText.includes('extract structured surplus food listing fields')) {
        let extracted = {
          detectedLanguage: 'en',
          foodName: 'Vegetable Meals',
          category: 'meals',
          quantityAvailable: 30,
          quantityUnit: 'plates',
          listingType: 'discounted',
          discountedPrice: 60,
          originalPrice: null,
          preparationDateTime: null,
          pickupDeadline: null,
          description: '30 extra vegetable meals',
        };
        if (userText.includes('బిర్యానీ') || userText.includes('తెలుగు')) {
          extracted = {
            ...extracted,
            detectedLanguage: 'te',
            foodName: 'వెజ్ బిర్యానీ',
            category: 'biryani',
            quantityAvailable: 20,
            discountedPrice: 80,
          };
        } else if (userText.includes('समोसा') || userText.includes('मुफ्त')) {
          extracted = {
            detectedLanguage: 'hi',
            foodName: 'समोसा',
            category: 'snacks',
            quantityAvailable: 40,
            quantityUnit: 'pieces',
            listingType: 'donation',
            discountedPrice: 0,
            originalPrice: null,
            preparationDateTime: null,
            pickupDeadline: null,
            description: '40 free samosas for donation',
          };
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({
            candidates: [{ content: { parts: [{ text: JSON.stringify(extracted) }] } }],
          }),
        };
      }

      // Translation
      if (sysText.includes('precise translator')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: JSON.stringify({
                        translatedText: userText.includes('Veg Thali') ? 'వెజ్ తాలి' : 'అనువాదం చేసిన వివరణ',
                      }),
                    },
                  ],
                },
              },
            ],
          }),
        };
      }

      // RAG chat / Food Safety Advisor
      return {
        ok: true,
        status: 200,
        json: async () => ({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: 'According to [Source 1], cooked rice should be cooled rapidly and stored at or below 5°C (or kept hot above 60°C). SurplusGuard does not certify food as safe.',
                  },
                ],
              },
            },
          ],
        }),
      };
    }

    throw new Error(`Unexpected fetch URL in mock: ${urlStr}`);
  });
};

const seedActors = async () => {
  await User.create({
    name: 'Admin User',
    email: 'admin@ai.test',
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
      .send({ email: 'admin@ai.test', password: 'Password@123' })
  ).body.data.token;

  const restReg = await request(app).post('/api/auth/register').send({
    name: 'Chef Rao',
    email: 'chef@ai.test',
    phone: '9000000002',
    password: 'Password@123',
    role: 'restaurant',
    address: 'Benz Circle, Vijayawada',
    location: { type: 'Point', coordinates: [80.6518, 16.4998] },
    restaurantName: 'Spice Garden',
    restaurantType: 'restaurant',
    ownerName: 'Chef Rao',
    foodSafetyLicenseNumber: 'FSSAI-AI-101',
  });
  restaurantToken = restReg.body.data.token;
  restaurantId = restReg.body.data.restaurant._id;
  await request(app)
    .patch(`/api/admin/verifications/${restaurantId}/approve`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({});

  customerToken = (
    await request(app).post('/api/auth/register').send({
      name: 'Cust One',
      email: 'c1@ai.test',
      phone: '9000000003',
      password: 'Password@123',
      role: 'customer',
      address: 'Labbipet, Vijayawada',
    })
  ).body.data.token;

  customer2Token = (
    await request(app).post('/api/auth/register').send({
      name: 'Cust Two',
      email: 'c2@ai.test',
      phone: '9000000004',
      password: 'Password@123',
      role: 'customer',
      address: 'Patamata, Vijayawada',
    })
  ).body.data.token;

  const n1 = await request(app).post('/api/auth/register').send({
    name: 'NGO A',
    email: 'ngo1@ai.test',
    phone: '9000000005',
    password: 'Password@123',
    role: 'ngo',
    address: 'Patamata, Vijayawada',
    organizationName: 'NGO Alpha',
    organizationType: 'ngo',
    registrationNumber: 'NGO-A1',
    contactPerson: 'Madhavi',
  });
  ngo1Token = n1.body.data.token;
  await request(app)
    .patch(`/api/admin/verifications/${n1.body.data.user._id}/approve`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({});

  const n2 = await request(app).post('/api/auth/register').send({
    name: 'NGO B',
    email: 'ngo2@ai.test',
    phone: '9000000006',
    password: 'Password@123',
    role: 'ngo',
    address: 'Suryaraopet, Vijayawada',
    organizationName: 'NGO Beta',
    organizationType: 'orphanage',
    registrationNumber: 'NGO-B2',
    contactPerson: 'Ramesh',
  });
  ngo2Token = n2.body.data.token;
  await request(app)
    .patch(`/api/admin/verifications/${n2.body.data.user._id}/approve`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({});
};

beforeAll(async () => {
  await setupTestDB();
});

beforeEach(async () => {
  await clearTestDB();
  installMockGeminiFetch();
  await seedActors();
});

afterAll(async () => {
  global.fetch = originalFetch;
  await teardownTestDB();
});

describe('Phase 1-3: RAG Knowledge Base, AI Chatbot, Vision, Voice & Translation', () => {
  it('ingests knowledge doc by admin, blocks non-admin, retrieves RAG citations, and admits missing info', async () => {
    // Non-admin blocked from uploading KB doc
    const unauthUpload = await request(app)
      .post('/api/admin/knowledge-base/upload')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ title: 'Test', rawText: 'Some text' });
    expect(unauthUpload.statusCode).toBe(403);

    // Admin ingests official FSSAI rice storage guidance
    const uploadRes = await request(app)
      .post('/api/admin/knowledge-base/upload')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'FSSAI Cooked Rice Storage Guidelines',
        category: 'storage_temperature',
        isOfficialGuidance: true,
        sourceUrl: 'https://fssai.gov.in/',
        rawText:
          'Cooked rice must be cooled rapidly if stored chilled and held at or below 5°C, or kept hot above 60°C. Never leave cooked rice at room temperature.',
      });
    expect(uploadRes.statusCode).toBe(201);
    expect(uploadRes.body.data.chunkCount).toBeGreaterThan(0);

    const docCount = await KnowledgeDocument.countDocuments({ status: 'indexed' });
    const chunkCount = await DocumentChunk.countDocuments({});
    expect(docCount).toBe(1);
    expect(chunkCount).toBeGreaterThan(0);

    // Food Safety Advisor answers grounded in retrieved chunk with citations
    const advisorRes = await request(app)
      .post('/api/ai/food-safety-advisor')
      .set('Authorization', `Bearer ${restaurantToken}`)
      .send({ question: 'How should cooked rice be stored?' });
    expect(advisorRes.statusCode).toBe(200);
    expect(advisorRes.body.data.groundedInKnowledgeBase).toBe(true);
    expect(advisorRes.body.data.citations.length).toBeGreaterThan(0);
    expect(advisorRes.body.data.citations[0].documentName).toBe(
      'FSSAI Cooked Rice Storage Guidelines'
    );

    // Chatbot admits when information is unavailable (unrelated topic below threshold)
    const chatUnknown = await request(app)
      .post('/api/ai/chat')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ message: 'Explain quantum physics on Mars' });
    expect(chatUnknown.statusCode).toBe(200);
    expect(chatUnknown.body.data.assistantMessage.groundedInKnowledgeBase).toBe(false);
    expect(chatUnknown.body.data.assistantMessage.citations.length).toBe(0);
  });

  it('analyzes food image as editable suggestions without auto-publishing, parses multilingual voice, and caches translations', async () => {
    // Vision analysis returns editable suggestions and does NOT create a FoodListing
    const validJpegHeader = Buffer.concat([
      Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]),
      Buffer.from('fake-jpeg-bytes'),
    ]);
    const visionRes = await request(app)
      .post('/api/ai/food-image-analysis')
      .set('Authorization', `Bearer ${restaurantToken}`)
      .attach('foodImage', validJpegHeader, {
        filename: 'biryani.jpg',
        contentType: 'image/jpeg',
      });
    expect(visionRes.statusCode).toBe(200);
    expect(visionRes.body.data.suggestions.foodName).toBe('Vegetable Biryani');
    expect(visionRes.body.data.suggestions.requiresManualVerification).toBe(true);
    expect(await FoodListing.countDocuments({})).toBe(0);

    // Voice parsing: English, Telugu, Hindi — never invents missing values
    const enVoice = await request(app)
      .post('/api/ai/voice-listing')
      .set('Authorization', `Bearer ${restaurantToken}`)
      .send({
        transcript: 'I have 30 extra vegetable meals available today for 60 rupees each.',
        languageHint: 'en',
      });
    expect(enVoice.statusCode).toBe(200);
    expect(enVoice.body.data.quantityAvailable).toBe(30);
    expect(enVoice.body.data.discountedPrice).toBe(60);
    expect(enVoice.body.data.originalPrice).toBeNull();
    expect(enVoice.body.data.missingFields).toContain('originalPrice');

    const teVoice = await request(app)
      .post('/api/ai/voice-listing')
      .set('Authorization', `Bearer ${restaurantToken}`)
      .send({ transcript: 'తెలుగు వెజ్ బిర్యానీ 20 ప్లేట్లు 80 రూపాయలకు ఉన్నాయి', languageHint: 'te' });
    expect(teVoice.statusCode).toBe(200);
    expect(teVoice.body.data.detectedLanguage).toBe('te');

    const hiVoice = await request(app)
      .post('/api/ai/voice-listing')
      .set('Authorization', `Bearer ${restaurantToken}`)
      .send({ transcript: '40 समोसा मुफ्त दान के लिए उपलब्ध हैं', languageHint: 'hi' });
    expect(hiVoice.statusCode).toBe(200);
    expect(hiVoice.body.data.detectedLanguage).toBe('hi');
    expect(hiVoice.body.data.listingType).toBe('donation');

    // Translation caches and leaves original DB content untouched
    const tr1 = await request(app)
      .post('/api/ai/translate')
      .send({ foodName: 'Veg Thali', description: 'Fresh meal', targetLanguage: 'te' });
    expect(tr1.statusCode).toBe(200);
    expect(tr1.body.data.foodName).toBe('వెజ్ తాలి');
    expect(tr1.body.data.originalFoodName).toBe('Veg Thali');

    const tr2 = await request(app)
      .post('/api/ai/translate')
      .send({ text: 'Veg Thali', targetLanguage: 'te' });
    expect(tr2.body.data.cached).toBe(true);
  });
});

describe('Phase 4-5: Recommendations, Mystery Boxes, Group Orders, Split Donations, Slots, Waitlist, Live Tracking', () => {
  it('filters personalized recommendations by veg preference and budget and supports mystery boxes', async () => {
    const future = new Date(Date.now() + 3600000).toISOString();
    const past = new Date(Date.now() - 3600000).toISOString();

    await request(app)
      .post('/api/food')
      .set('Authorization', `Bearer ${restaurantToken}`)
      .send({
        foodName: 'Veg Thali Mystery Box',
        description: 'Pure vegetarian assortment',
        category: 'meals',
        listingType: 'discounted',
        isMysteryBox: true,
        estimatedContents: ['Rice', 'Dal', 'Sabzi'],
        originalPrice: 180,
        discountedPrice: 80,
        quantityAvailable: 5,
        allergens: ['Dairy'],
        preparationDateTime: past,
        pickupStartTime: new Date().toISOString(),
        pickupDeadline: future,
        foodSafetyDeclaration: { declaredByRestaurant: true },
      });

    await request(app)
      .post('/api/food')
      .set('Authorization', `Bearer ${restaurantToken}`)
      .send({
        foodName: 'Chicken Biryani',
        description: 'Non-veg chicken dum biryani',
        category: 'biryani',
        listingType: 'discounted',
        originalPrice: 280,
        discountedPrice: 150,
        quantityAvailable: 5,
        preparationDateTime: past,
        pickupStartTime: new Date().toISOString(),
        pickupDeadline: future,
        foodSafetyDeclaration: { declaredByRestaurant: true },
      });

    await request(app)
      .put('/api/ai/preferences')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ dietaryPreference: 'veg', maxBudget: 100 });

    const recRes = await request(app)
      .get('/api/ai/recommendations?lng=80.6518&lat=16.4998')
      .set('Authorization', `Bearer ${customerToken}`);
    expect(recRes.statusCode).toBe(200);
    expect(recRes.body.data.recommendations.length).toBe(1);
    expect(recRes.body.data.recommendations[0].listing.foodName).toBe('Veg Thali Mystery Box');
    expect(recRes.body.data.recommendations[0].listing.isMysteryBox).toBe(true);
  });

  it('supports community group ordering, smart pickup slot capacity, and waitlist auto-offer', async () => {
    const slotRes = await request(app)
      .post('/api/pickup-slots')
      .set('Authorization', `Bearer ${restaurantToken}`)
      .send({
        slotLabel: '7:00 PM - 8:00 PM',
        startTime: new Date(Date.now() + 1800000).toISOString(),
        endTime: new Date(Date.now() + 5400000).toISOString(),
        maxCapacity: 1,
      });
    expect(slotRes.statusCode).toBe(201);
    const slotId = slotRes.body.data.slot._id;

    const listRes = await request(app)
      .post('/api/food')
      .set('Authorization', `Bearer ${restaurantToken}`)
      .send({
        foodName: 'Idli Combo',
        description: 'Steamed idlis',
        category: 'breakfast',
        listingType: 'discounted',
        originalPrice: 80,
        discountedPrice: 40,
        quantityAvailable: 3,
        preparationDateTime: new Date().toISOString(),
        pickupStartTime: new Date().toISOString(),
        pickupDeadline: new Date(Date.now() + 7200000).toISOString(),
        foodSafetyDeclaration: { declaredByRestaurant: true },
      });
    const listingId = listRes.body.data.listing._id;

    // Customer 1 books the 1-capacity slot & takes 2 units
    const ord1 = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        items: [{ foodListingId: listingId, quantity: 2 }],
        pickupSlotId: slotId,
      });
    expect(ord1.statusCode).toBe(201);

    // Customer 2 cannot overbook full slot
    const overSlot = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${customer2Token}`)
      .send({
        items: [{ foodListingId: listingId, quantity: 1 }],
        pickupSlotId: slotId,
      });
    expect(overSlot.statusCode).toBe(400);

    // Customer 2 joins waitlist requesting 2 units (currently only 1 left)
    const waitRes = await request(app)
      .post('/api/waitlist')
      .set('Authorization', `Bearer ${customer2Token}`)
      .send({ foodListingId: listingId, requestedQuantity: 2 });
    expect(waitRes.statusCode).toBe(201);
    const waitlistId = waitRes.body.data.waitlistEntry._id;

    // Customer 1 cancels order -> releases slot & triggers waitlist offer to Customer 2
    await request(app)
      .patch(`/api/orders/${ord1.body.data.order._id}/cancel`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({});

    const myWait = await request(app)
      .get('/api/waitlist/my-waitlist')
      .set('Authorization', `Bearer ${customer2Token}`);
    expect(myWait.body.data.entries[0].status).toBe('offered');

    // Customer 2 claims waitlist offer
    const claimRes = await request(app)
      .post(`/api/waitlist/${waitlistId}/claim`)
      .set('Authorization', `Bearer ${customer2Token}`);
    expect(claimRes.statusCode).toBe(201);

    // Remaining 1 unit used in Community Group Order
    const grpRes = await request(app)
      .post('/api/group-orders')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ foodListingId: listingId, quantity: 1 });
    expect(grpRes.statusCode).toBe(201);
    const groupId = grpRes.body.data.groupOrder._id;
    const pickupCode = grpRes.body.data.groupOrder.pickupCode;

    // Restaurant verifies group pickup
    const verifyGrp = await request(app)
      .patch(`/api/group-orders/${groupId}/status`)
      .set('Authorization', `Bearer ${restaurantToken}`)
      .send({ action: 'verify-pickup', pickupCode });
    expect(verifyGrp.statusCode).toBe(200);
    expect(verifyGrp.body.data.groupOrder.status).toBe('completed');
  });

  it('supports split donation allocation across multiple NGOs and live collection tracking', async () => {
    const donListRes = await request(app)
      .post('/api/food')
      .set('Authorization', `Bearer ${restaurantToken}`)
      .send({
        foodName: 'Bulk Rice & Dal Meals',
        description: '100 surplus vegetarian meals',
        category: 'meals',
        listingType: 'donation',
        originalPrice: 0,
        discountedPrice: 0,
        quantityAvailable: 100,
        quantityUnit: 'plates',
        preparationDateTime: new Date().toISOString(),
        pickupStartTime: new Date().toISOString(),
        pickupDeadline: new Date(Date.now() + 7200000).toISOString(),
        foodSafetyDeclaration: { declaredByRestaurant: true },
      });
    const donListingId = donListRes.body.data.listing._id;

    // NGO A requests 40, NGO B requests 60 -> total 100
    const reqA = await request(app)
      .post('/api/donations/request')
      .set('Authorization', `Bearer ${ngo1Token}`)
      .send({
        foodListingId: donListingId,
        requestedQuantity: 40,
        numberOfBeneficiaries: 40,
        contactPerson: 'Madhavi',
        contactPhone: '9000000005',
      });
    expect(reqA.statusCode).toBe(201);

    const reqB = await request(app)
      .post('/api/donations/request')
      .set('Authorization', `Bearer ${ngo2Token}`)
      .send({
        foodListingId: donListingId,
        requestedQuantity: 60,
        numberOfBeneficiaries: 60,
        contactPerson: 'Ramesh',
        contactPhone: '9000000006',
      });
    expect(reqB.statusCode).toBe(201);

    const listingAfterSplit = await FoodListing.findById(donListingId);
    expect(listingAfterSplit.quantityAvailable).toBe(0);
    expect(listingAfterSplit.quantityReserved).toBe(100);

    // Restaurant accepts NGO A request & marks ready -> NGO A updates live tracking
    const donAId = reqA.body.data.donationRequest._id;
    await request(app)
      .patch(`/api/donations/${donAId}/accept`)
      .set('Authorization', `Bearer ${restaurantToken}`);
    await request(app)
      .patch(`/api/donations/${donAId}/ready`)
      .set('Authorization', `Bearer ${restaurantToken}`);

    const trackRes = await request(app)
      .patch(`/api/donations/${donAId}/tracking`)
      .set('Authorization', `Bearer ${ngo1Token}`)
      .send({
        trackingStatus: 'en_route',
        sharingConsent: true,
        coordinates: [80.66, 16.495],
      });
    expect(trackRes.statusCode).toBe(200);
    expect(trackRes.body.data.donationRequest.trackingStatus).toBe('en_route');
    expect(trackRes.body.data.travelEstimate.distanceKm).toBeGreaterThanOrEqual(0);
  });
});
