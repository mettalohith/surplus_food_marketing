import { jest } from '@jest/globals';
import request from 'supertest';
import app from '../app.js';
import User from '../models/User.js';
import KnowledgeDocument from '../models/KnowledgeDocument.js';
import DocumentChunk from '../models/DocumentChunk.js';
import { setupTestDB, clearTestDB, teardownTestDB } from './setup.js';

const originalFetch = global.fetch;
const originalGeminiKey = process.env.GEMINI_API_KEY;
let adminToken;

const buildSelectablePdfBuffer = (text = 'SurplusGuard Partner Verification Guidelines') => {
  const safeText = String(text).replace(/[()\\]/g, ' ');
  const streamContent = `BT /F1 12 Tf 72 720 Td (${safeText}) Tj ET`;
  return Buffer.from(
    `%PDF-1.4\n` +
      `1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n` +
      `2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n` +
      `3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj\n` +
      `4 0 obj << /Length ${streamContent.length} >> stream\n${streamContent}\nendstream\nendobj\n` +
      `5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n` +
      `xref\n0 6\n0000000000 65535 f \n0000000009 00000 n \n0000000058 00000 n \n0000000115 00000 n \n0000000241 00000 n \n0000000360 00000 n \n` +
      `trailer << /Size 6 /Root 1 0 R >>\nstartxref\n430\n%%EOF\n`,
    'utf8'
  );
};

// Valid PDF structure with no selectable text (empty stream / scanned-like)
const EMPTY_TEXT_PDF_BUFFER = Buffer.from(
  `%PDF-1.4\n` +
    `1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n` +
    `2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n` +
    `3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] >> endobj\n` +
    `xref\n0 4\n0000000000 65535 f \n0000000009 00000 n \n0000000058 00000 n \n0000000115 00000 n \n` +
    `trailer << /Size 4 /Root 1 0 R >>\nstartxref\n190\n%%EOF\n`,
  'utf8'
);

const installHealthyGeminiMock = () => {
  process.env.GEMINI_API_KEY = 'AIzaSyMockValidKeyForJestOfflineSuite001';
  process.env.RAG_MIN_SCORE = '0.2';

  global.fetch = jest.fn(async (url, options) => {
    const urlStr = String(url);
    const body = options?.body ? JSON.parse(options.body) : {};

    if (urlStr.includes(':embedContent')) {
      const txt = (body?.content?.parts?.[0]?.text || '').toLowerCase();
      const vec = [
        txt.includes('partner') || txt.includes('restaurant') || txt.includes('fssai') || txt.includes('approve')
          ? 0.92
          : 0.25,
        txt.includes('ngo') || txt.includes('donation') || txt.includes('expires') || txt.includes('expire')
          ? 0.92
          : 0.25,
        txt.includes('storage') || txt.includes('markdown') || txt.includes('pdf') ? 0.85 : 0.2,
      ];
      return {
        ok: true,
        status: 200,
        json: async () => ({ embedding: { values: vec } }),
      };
    }

    if (urlStr.includes(':generateContent')) {
      const sys = body?.systemInstruction?.parts?.[0]?.text || '';
      const userParts = body?.contents?.[body.contents.length - 1]?.parts || [];
      const userText = userParts.map((p) => p.text || '').join(' ');
      if (sys.includes('Health diagnostic check')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            candidates: [{ content: { parts: [{ text: 'OK' }] } }],
          }),
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: `Based on retrieved platform documents [Source 1]: guidelines for "${userText}" are documented in the knowledge base.`,
                  },
                ],
              },
            },
          ],
        }),
      };
    }

    return { ok: false, status: 404, json: async () => ({}) };
  });
};

beforeAll(async () => {
  await setupTestDB();
});

beforeEach(async () => {
  await clearTestDB();
  installHealthyGeminiMock();

  await User.create({
    name: 'KB Admin',
    email: 'kb-admin@sg.in',
    phone: '9111111111',
    password: 'Password@123',
    role: 'admin',
    address: 'HQ',
    isVerified: true,
    verificationStatus: 'verified',
  });
  const loginRes = await request(app)
    .post('/api/auth/login')
    .send({ email: 'kb-admin@sg.in', password: 'Password@123' });
  adminToken = loginRes.body.data.token;
});

afterAll(async () => {
  global.fetch = originalFetch;
  if (originalGeminiKey === undefined) {
    delete process.env.GEMINI_API_KEY;
  } else {
    process.env.GEMINI_API_KEY = originalGeminiKey;
  }
  await teardownTestDB();
});

describe('RAG PDF Extraction, Text Fallback, Classification, and Gemini Authentication', () => {
  it('1-3. extracts selectable PDF, TXT, and MD files cleanly and embeds chunks', async () => {
    const pdfBuf = buildSelectablePdfBuffer(
      'SurplusGuard partner verification requires valid FSSAI license and clean storage guidelines.'
    );
    const pdfRes = await request(app)
      .post('/api/admin/knowledge-base/upload')
      .set('Authorization', `Bearer ${adminToken}`)
      .field('title', 'Partner Verification PDF')
      .field('category', 'platform_guide')
      .field('isOfficialGuidance', 'false')
      .attach('document', pdfBuf, { filename: 'partner-guide.pdf', contentType: 'application/pdf' });

    expect(pdfRes.statusCode).toBe(201);
    expect(pdfRes.body.data.extractionMethod).toBe('pdf_text');
    expect(pdfRes.body.data.usedFallback).toBe(false);
    expect(pdfRes.body.data.extractedTextLength).toBeGreaterThan(20);
    expect(pdfRes.body.data.chunkCount).toBe(1);

    const txtRes = await request(app)
      .post('/api/admin/knowledge-base/upload')
      .set('Authorization', `Bearer ${adminToken}`)
      .field('title', 'Storage Temperature TXT')
      .field('category', 'storage_temperature')
      .attach('document', Buffer.from('Cooked rice must be cooled rapidly and kept below 5C.', 'utf8'), {
        filename: 'rice-storage.txt',
        contentType: 'text/plain',
      });
    expect(txtRes.statusCode).toBe(201);
    expect(txtRes.body.data.extractionMethod).toBe('text_file');

    const mdRes = await request(app)
      .post('/api/admin/knowledge-base/upload')
      .set('Authorization', `Bearer ${adminToken}`)
      .field('title', 'NGO Handover MD')
      .field('category', 'demo_test')
      .field('isOfficialGuidance', 'true') // server must keep demo_test unverified!
      .attach('document', Buffer.from('# NGO Pickup Rules\nVerified NGOs request donations safely.', 'utf8'), {
        filename: 'ngo-rules.md',
        contentType: 'text/markdown',
      });
    expect(mdRes.statusCode).toBe(201);
    expect(mdRes.body.data.extractionMethod).toBe('text_file');
    expect(mdRes.body.data.document.isOfficialGuidance).toBe(false);

    const storedChunks = await DocumentChunk.countDocuments({});
    expect(storedChunks).toBe(3);
  });

  it('4-5. uses pasted rawText fallback for image-only/unreadable PDFs, and uses PDF text first without double-indexing when both exist', async () => {
    const fallbackRes = await request(app)
      .post('/api/admin/knowledge-base/upload')
      .set('Authorization', `Bearer ${adminToken}`)
      .field('title', 'Scanned PDF with Fallback')
      .field('category', 'platform_guide')
      .field('rawText', 'Restaurants submit FSSAI license numbers during registration for admin review.')
      .attach('document', EMPTY_TEXT_PDF_BUFFER, {
        filename: 'scanned-doc.pdf',
        contentType: 'application/pdf',
      });

    expect(fallbackRes.statusCode).toBe(201);
    expect(fallbackRes.body.data.usedFallback).toBe(true);
    expect(fallbackRes.body.data.extractionMethod).toBe('pasted_text_fallback');

    const bothRes = await request(app)
      .post('/api/admin/knowledge-base/upload')
      .set('Authorization', `Bearer ${adminToken}`)
      .field('title', 'Selectable PDF Plus Text')
      .field('category', 'platform_guide')
      .field('rawText', 'This fallback text should NOT replace valid PDF text.')
      .attach('document', buildSelectablePdfBuffer('When a food donation expires it is automatically closed.'), {
        filename: 'expiry-policy.pdf',
        contentType: 'application/pdf',
      });

    expect(bothRes.statusCode).toBe(201);
    expect(bothRes.body.data.usedFallback).toBe(false);
    expect(bothRes.body.data.extractionMethod).toBe('pdf_text');
    const savedChunk = await DocumentChunk.findOne({ documentId: bothRes.body.data.document._id });
    expect(savedChunk.content).toContain('automatically closed');
    expect(savedChunk.content).not.toContain('fallback text should NOT replace');
  });

  it('6-10. rejects scanned PDF without fallback, empty docs, duplicates, invalid format, and >15MB uploads', async () => {
    // 5. Scanned PDF with no fallback
    const noFallback = await request(app)
      .post('/api/admin/knowledge-base/upload')
      .set('Authorization', `Bearer ${adminToken}`)
      .field('title', 'Scanned PDF Only')
      .attach('document', EMPTY_TEXT_PDF_BUFFER, {
        filename: 'scanned-only.pdf',
        contentType: 'application/pdf',
      });
    expect(noFallback.statusCode).toBe(400);
    expect(noFallback.body.message.toLowerCase()).toContain('selectable text');

    // 6. Empty document
    const emptyDoc = await request(app)
      .post('/api/admin/knowledge-base/upload')
      .set('Authorization', `Bearer ${adminToken}`)
      .field('title', 'Empty Doc')
      .attach('document', Buffer.alloc(0), { filename: 'empty.txt', contentType: 'text/plain' });
    expect(emptyDoc.statusCode).toBe(400);

    // 7. Duplicate document
    const docText = 'Admin can approve pending restaurants from the Verification Management console.';
    const first = await request(app)
      .post('/api/admin/knowledge-base/upload')
      .set('Authorization', `Bearer ${adminToken}`)
      .field('title', 'Original Approval Guide')
      .field('rawText', docText);
    expect(first.statusCode).toBe(201);

    const dup = await request(app)
      .post('/api/admin/knowledge-base/upload')
      .set('Authorization', `Bearer ${adminToken}`)
      .field('title', 'Duplicate Approval Guide')
      .field('rawText', docText);
    expect(dup.statusCode).toBe(409);

    // 8. Invalid file format
    const badFormat = await request(app)
      .post('/api/admin/knowledge-base/upload')
      .set('Authorization', `Bearer ${adminToken}`)
      .field('title', 'Invalid EXE')
      .attach('document', Buffer.from('MZ...'), {
        filename: 'malware.exe',
        contentType: 'application/octet-stream',
      });
    expect(badFormat.statusCode).toBe(400);

    // 9. File larger than 15 MB
    const bigBuf = Buffer.alloc(15 * 1024 * 1024 + 512, 'a');
    const tooLarge = await request(app)
      .post('/api/admin/knowledge-base/upload')
      .set('Authorization', `Bearer ${adminToken}`)
      .field('title', 'Too Large File')
      .attach('document', bigBuf, { filename: 'huge.txt', contentType: 'text/plain' });
    expect(tooLarge.statusCode).toBe(400);
    expect(tooLarge.body.message.toLowerCase()).toContain('size limit');
  });

  it('handles Gemini missing key, invalid API key (401), rate limit (429), and grounded Admin RAG queries cleanly', async () => {
    // 1. Seed a concise SurplusGuard policy doc for RAG retrieval
    await request(app)
      .post('/api/admin/knowledge-base/upload')
      .set('Authorization', `Bearer ${adminToken}`)
      .field('title', 'SurplusGuard Platform Handbook')
      .field('category', 'platform_guide')
      .field(
        'rawText',
        'Partner verification guidelines require restaurants to submit a valid FSSAI license number and verified contact details so admins can approve them. Verified NGOs can request free food donations. When a food donation expires past its pickupDeadline it is automatically closed.'
      );

    // 2. Test all 5 required Admin Assistant RAG questions cleanly with healthy Gemini mock
    const questions = [
      'What guidelines govern SurplusGuard partner verification?',
      'What documents should a restaurant submit?',
      'How can an NGO request free food donations?',
      'How can an admin approve a restaurant?',
      'What happens when a food donation expires?',
    ];

    for (const q of questions) {
      const chatRes = await request(app)
        .post('/api/ai/chat')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ message: q, mode: 'assistant', language: 'en' });

      expect(chatRes.statusCode).toBe(200);
      expect(chatRes.body.data.assistantMessage.groundedInKnowledgeBase).toBe(true);
      expect(chatRes.body.data.assistantMessage.citations.length).toBeGreaterThan(0);
    }

    // Diagnostic auth endpoint succeeds without leaking key
    const authOk = await request(app)
      .get('/api/ai/test-auth')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(authOk.statusCode).toBe(200);
    expect(authOk.body.data.authStatus).toBe('ok');
    expect(JSON.stringify(authOk.body)).not.toContain(process.env.GEMINI_API_KEY);

    // 3. Simulate HTTP 400 "API key not valid" from Google Gemini REST API
    global.fetch = jest.fn(async () => ({
      ok: false,
      status: 400,
      json: async () => ({
        error: {
          code: 400,
          message: 'API key not valid. Please pass a valid API key.',
          details: [{ reason: 'API_KEY_INVALID' }],
        },
      }),
    }));

    const invalidAuthDiag = await request(app)
      .get('/api/ai/test-auth')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(invalidAuthDiag.body.data.authStatus).toBe('invalid_key');
    expect(invalidAuthDiag.body.data.diagnosticMessage).toBe(
      'Gemini authentication failed. Please check the server configuration.'
    );

    const invalidChatRes = await request(app)
      .post('/api/ai/chat')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ message: 'What guidelines govern SurplusGuard partner verification?' });
    expect(invalidChatRes.statusCode).toBe(502);
    expect(invalidChatRes.body.code).toBe('AI_PROVIDER_AUTH_FAILED');
    expect(invalidChatRes.body.message).toBe(
      'Gemini authentication failed. Please check the server configuration.'
    );

    // 4. Simulate Rate Limit 429
    global.fetch = jest.fn(async () => ({
      ok: false,
      status: 429,
      json: async () => ({ error: { message: 'Resource exhausted' } }),
    }));
    const rateLimitRes = await request(app)
      .post('/api/ai/chat')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ message: 'Hello?' });
    expect(rateLimitRes.statusCode).toBe(429);
    expect(rateLimitRes.body.code).toBe('AI_PROVIDER_RATE_LIMITED');
    expect(rateLimitRes.body.message).toBe('The AI assistant is temporarily busy. Please try again.');

    // 5. Simulate Gemini Unavailable 503
    global.fetch = jest.fn(async () => ({
      ok: false,
      status: 503,
      json: async () => ({ error: { message: 'Service temporarily unavailable' } }),
    }));
    const unavailableRes = await request(app)
      .post('/api/ai/chat')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ message: 'Hello?' });
    expect(unavailableRes.statusCode).toBe(503);
    expect(unavailableRes.body.code).toBe('AI_PROVIDER_UNAVAILABLE');

    // 6. Simulate Permission / Config Denied 403 -> mapped to HTTP 502 AI_PROVIDER_CONFIG_ERROR
    global.fetch = jest.fn(async () => ({
      ok: false,
      status: 403,
      json: async () => ({ error: { message: 'Generative Language API has not been used in project or it is disabled' } }),
    }));
    const permRes = await request(app)
      .post('/api/ai/chat')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ message: 'Hello?' });
    expect(permRes.statusCode).toBe(502);
    expect(permRes.body.code).toBe('AI_PROVIDER_CONFIG_ERROR');

    // 7. Simulate Missing API Key -> HTTP 502 AI_PROVIDER_CONFIG_ERROR
    delete process.env.GEMINI_API_KEY;
    const missingDiag = await request(app)
      .get('/api/ai/test-auth')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(missingDiag.body.data.authStatus).toBe('missing_key');
    expect(missingDiag.body.data.diagnosticMessage).toBe('AI assistant configuration is incomplete.');

    const missingChatRes = await request(app)
      .post('/api/ai/chat')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ message: 'Hello?' });
    expect(missingChatRes.statusCode).toBe(502);
    expect(missingChatRes.body.code).toBe('AI_PROVIDER_CONFIG_ERROR');
    expect(missingChatRes.body.message).toBe('AI assistant configuration is incomplete.');

    // 8. Genuine Admin JWT expiration / invalid token -> HTTP 401 AUTH_TOKEN_INVALID
    const invalidJwtRes = await request(app)
      .post('/api/admin/knowledge-base/evaluate')
      .set('Authorization', 'Bearer expired.invalid.jwt')
      .send({});
    expect(invalidJwtRes.statusCode).toBe(401);
    expect(invalidJwtRes.body.code).toBe('AUTH_TOKEN_INVALID');

    // 9. Non-admin (customer) user attempting Admin Analyse / RAG Eval -> HTTP 403 AUTH_FORBIDDEN
    const custReg = await request(app).post('/api/auth/register').send({
      name: 'NonAdmin Customer',
      email: 'nonadmin-cust@test.local',
      password: 'Password@123',
      role: 'customer',
      phone: '9876543210',
      address: 'Benz Circle, Vijayawada',
    });
    expect(custReg.statusCode).toBe(201);
    const nonAdminToken = custReg.body.data.token;
    const forbiddenRes = await request(app)
      .post('/api/admin/knowledge-base/evaluate')
      .set('Authorization', `Bearer ${nonAdminToken}`)
      .send({});
    expect(forbiddenRes.statusCode).toBe(403);
    expect(forbiddenRes.body.code).toBe('AUTH_FORBIDDEN');
  });
});
