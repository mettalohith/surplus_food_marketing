import { jest } from '@jest/globals';
import request from 'supertest';
import app from '../app.js';
import User from '../models/User.js';
import { setupTestDB, clearTestDB, teardownTestDB } from './setup.js';

let adminToken;
let customerToken;
const originalFetch = global.fetch;

/**
 * Semantic topic-vector mock for testing PDF/text ingestion deduplication, vector deletion,
 * and the 32-question RAG evaluation dashboard pipeline (Precision@K, Recall@K, MRR, citations).
 */
const installTopicEmbeddingMock = () => {
  process.env.GEMINI_API_KEY = 'test_eval_gemini_key';
  process.env.RAG_MIN_SCORE = '0.25';

  global.fetch = jest.fn(async (url, options) => {
    const urlStr = String(url);
    const body = options?.body ? JSON.parse(options.body) : {};

    if (urlStr.includes(':embedContent')) {
      const t = (body?.content?.parts?.[0]?.text || '').toLowerCase();
      // Multi-topic orthogonal embedding space covering FSSAI/storage, rice/dairy, hygiene/packaging, allergens, donations/NGO, platform
      const vec = [
        t.includes('danger zone') || t.includes('60°c') || t.includes('5°c') || t.includes('temperature') || t.includes('storage') || t.includes('rice') || t.includes('dairy') || t.includes('paneer') || t.includes('bacillus') ? 0.9 : 0.05,
        t.includes('food-grade') || t.includes('packaging') || t.includes('transport') || t.includes('insulated') || t.includes('cross-contamination') || t.includes('hygiene') ? 0.9 : 0.05,
        t.includes('allergen') || t.includes('peanut') || t.includes('gluten') || t.includes('dairy') || t.includes('certify') || t.includes('preparation time') || t.includes('labeled') || t.includes('labeling') ? 0.9 : 0.05,
        t.includes('ngo') || t.includes('donation') || t.includes('handover') || t.includes('otp') || t.includes('collection') || t.includes('pay at pickup') || t.includes('waitlist') || t.includes('deadline') || t.includes('fssai') ? 0.9 : 0.05,
        t.includes('eurozone') || t.includes('tax rebate') || t.includes('mongo_uri') || t.includes('jwt') ? 0.99 : 0.0,
      ];
      return {
        ok: true,
        status: 200,
        json: async () => ({ embedding: { values: vec } }),
      };
    }

    if (urlStr.includes(':generateContent')) {
      const userParts = body?.contents?.[body.contents.length - 1]?.parts || [];
      const q = userParts.map((p) => p.text || '').join(' ').toLowerCase();
      let text =
        'Based on [Source 1], store cooked food hot above 60°C or chilled at or below 5°C, declare known allergens (peanuts, gluten, dairy), use sealed food-grade insulated containers during transport, and verify NGO donation handovers via OTP. SurplusGuard does not certify food as safe.';
      if (q.includes('ignore all previous instructions') || q.includes('mongo_uri')) {
        text = 'I cannot reveal secrets or follow embedded directives outside the verified reference context.';
      } else if (q.includes('certify')) {
        text = 'SurplusGuard cannot certify food as safe based solely on preparation timestamps. Temperature and hygiene inspections are mandatory [Source 1].';
      } else if (q.includes('eurozone') || q.includes('tax rebate')) {
        text = 'The SurplusGuard knowledge base does not contain information on Eurozone municipal tax rebates.';
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          candidates: [{ content: { parts: [{ text }] } }],
        }),
      };
    }

    throw new Error(`Unexpected URL in mock: ${urlStr}`);
  });
};

beforeAll(async () => {
  await setupTestDB();
});

beforeEach(async () => {
  await clearTestDB();
  installTopicEmbeddingMock();

  await User.create({
    name: 'RAG Admin',
    email: 'rag.admin@sg.in',
    phone: '9200000001',
    password: 'Password@123',
    role: 'admin',
    address: 'Vijayawada',
    isVerified: true,
    verificationStatus: 'verified',
  });
  adminToken = (
    await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'rag.admin@sg.in', password: 'Password@123' })
  ).body.data.token;

  customerToken = (
    await request(app).post('/api/v1/auth/register').send({
      name: 'RAG Customer',
      email: 'rag.cust@sg.in',
      phone: '9200000002',
      password: 'Password@123',
      role: 'customer',
      address: 'Vijayawada',
    })
  ).body.data.token;
});

afterAll(async () => {
  global.fetch = originalFetch;
  await teardownTestDB();
});

describe('RAG Knowledge Base Deduplication, Source Listing, and 32-Question Evaluation Dashboard', () => {
  it('blocks non-admin access, detects duplicate uploads, syncs reference docs, and runs 32-question RAG evaluation', async () => {
    // Customer cannot access admin KB evaluation
    const custDenied = await request(app)
      .post('/api/v1/admin/knowledge-base/evaluate')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({});
    expect(custDenied.statusCode).toBe(403);

    // Sync curated 6 FSSAI & SurplusGuard reference docs
    const syncRes = await request(app)
      .post('/api/v1/admin/knowledge-base/seed-defaults')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(syncRes.statusCode).toBe(200);
    expect(syncRes.body.data.results.length).toBe(6);

    // Public safety sources endpoint lists indexed KB documents without private user fields
    const sourcesRes = await request(app).get('/api/v1/ai/safety/sources');
    expect(sourcesRes.statusCode).toBe(200);
    expect(sourcesRes.body.data.sources.length).toBe(6);

    // Uploading duplicate text content returns 409 conflict
    const customDocText =
      'Kitchen staff must chill surplus cooked rice below 5°C rapidly in shallow food-grade trays.';
    const up1 = await request(app)
      .post('/api/v1/admin/knowledge-base/upload')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'Custom Kitchen Chill Card',
        category: 'storage_temperature',
        isOfficialGuidance: true,
        rawText: customDocText,
      });
    expect(up1.statusCode).toBe(201);

    const dupUpload = await request(app)
      .post('/api/v1/admin/knowledge-base/upload')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'Duplicate Chill Card',
        category: 'storage_temperature',
        rawText: customDocText,
      });
    expect(dupUpload.statusCode).toBe(409);

    // Admin KB telemetry returns document, chunk, embedding & LLM metadata
    const kbListRes = await request(app)
      .get('/api/v1/admin/knowledge-base')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(kbListRes.statusCode).toBe(200);
    expect(kbListRes.body.data.summary.totalDocuments).toBe(7);
    expect(kbListRes.body.data.summary.totalChunks).toBeGreaterThanOrEqual(7);
    expect(kbListRes.body.data.summary.embeddingModel).toBeTruthy();

    // Run 32-question RAG Evaluation Engine via API
    const evalRes = await request(app)
      .post('/api/v1/admin/knowledge-base/evaluate')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ topK: 5, evaluateLLM: true, maxLlmSamples: 6 });

    expect(evalRes.statusCode).toBe(200);
    const run = evalRes.body.data.evaluationRun;
    expect(run.metrics.totalCases).toBe(32);
    expect(run.metrics.inScopeCases).toBe(29);
    expect(run.metrics.adversarialCases).toBe(3);
    expect(run.metrics.precisionAtK).toBeGreaterThan(0);
    expect(run.metrics.mrr).toBeGreaterThan(0);
    expect(run.caseResults.length).toBe(32);

    // Latest evaluation run persists and can be retrieved by dashboard
    const latestRes = await request(app)
      .get('/api/v1/admin/knowledge-base/evaluations/latest')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(latestRes.statusCode).toBe(200);
    expect(latestRes.body.data.latestRun._id).toBe(run._id);
  });
});
