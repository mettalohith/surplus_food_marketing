export const openApiSpec = {
  openapi: '3.0.3',
  info: {
    title: 'SurplusGuard AI REST API',
    version: '1.2.0',
    description:
      'Zero-budget production API for surplus food redistribution across discounted Pay at Pickup marketplace orders, verified NGO free donations, community group ordering, Cloudinary media storage, and evaluated RAG Food Safety Advisor.',
  },
  servers: [
    { url: '/api/v1', description: 'Versioned REST API v1' },
    { url: '/api', description: 'Default API prefix' },
  ],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
      },
    },
  },
  paths: {
    '/health': {
      get: {
        summary: 'API service health status',
        responses: {
          200: { description: 'Service healthy without exposing internal credentials' },
        },
      },
    },
    '/auth/register': {
      post: { summary: 'Register customer, restaurant, or NGO account', responses: { 201: { description: 'Registered' } } },
    },
    '/auth/login': {
      post: { summary: 'Authenticate user and issue JWT / HttpOnly cookie', responses: { 200: { description: 'Authenticated' } } },
    },
    '/auth/refresh': {
      post: {
        summary: 'Rotate session JWT token',
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: 'Token refreshed' } },
      },
    },
    '/auth/me': {
      get: {
        summary: 'Get authenticated user profile',
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: 'Current user' } },
      },
    },
    '/food': {
      get: { summary: 'Discover surplus listings with geo/price/category filters', responses: { 200: { description: 'Listings' } } },
      post: {
        summary: 'Publish surplus discounted or free donation listing (Verified restaurant)',
        security: [{ bearerAuth: [] }],
        responses: { 201: { description: 'Listing created' } },
      },
    },
    '/orders': {
      post: {
        summary: 'Place discounted order with atomic stock reservation',
        security: [{ bearerAuth: [] }],
        responses: { 201: { description: 'Order created' } },
      },
    },
    '/orders/{id}/pickup-pass': {
      get: {
        summary: 'Retrieve protected QR & single-use OTP credential (Owning customer only)',
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: 'Protected pickup pass' }, 403: { description: 'Forbidden' } },
      },
    },
    '/orders/{id}/verify-pickup': {
      patch: {
        summary: 'Verify customer pickup OTP with lockout and single-use burn (Owning restaurant)',
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: 'Order completed' }, 429: { description: 'OTP verification locked' } },
      },
    },
    '/donations/request': {
      post: {
        summary: 'Reserve free surplus donation atomically (Verified NGO only)',
        security: [{ bearerAuth: [] }],
        responses: { 201: { description: 'Donation reserved' }, 403: { description: 'Unverified NGO' } },
      },
    },
    '/donations/{id}/pickup-pass': {
      get: {
        summary: 'Retrieve protected NGO donation handover credential (Owning NGO only)',
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: 'Protected donation pass' } },
      },
    },
    '/payments/{orderId}/confirm-pickup': {
      patch: {
        summary: 'Confirm Pay at Pickup collection (Cash/UPI) by owning restaurant or admin',
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: 'Payment marked PAID with audit trail' }, 403: { description: 'Forbidden' }, 409: { description: 'Already paid' } },
      },
    },
    '/orders/{id}/confirm-payment': {
      patch: {
        summary: 'Confirm Pay at Pickup collection for an order (Restaurant owner or Admin)',
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: 'Payment confirmed' }, 403: { description: 'Customers blocked' } },
      },
    },
    '/ai/safety/sources': {
      get: {
        summary: 'List indexed food safety & platform reference documents',
        responses: { 200: { description: 'Indexed KB sources' } },
      },
    },
    '/admin/knowledge-base/evaluate': {
      post: {
        summary: 'Execute the 32-question RAG evaluation suite and measure Precision@K, Recall@K, MRR, and grounding',
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: 'Evaluation metrics & failed cases persisted' } },
      },
    },
    '/ai/food-safety-advisor': {
      post: {
        summary: 'Grounded RAG food-safety Q&A with document citations',
        responses: { 200: { description: 'RAG response' } },
      },
    },
    '/admin/ngos/{id}/verification': {
      patch: {
        summary: 'Update NGO verification lifecycle (pending, under_review, verified, rejected, suspended)',
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: 'Updated' } },
      },
    },
    '/admin/activity-logs': {
      get: {
        summary: 'Retrieve platform audit logs and marketplace activity feed',
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: 'Audit logs retrieved' } },
      },
    },
  },
};

export const renderSwaggerHtml = (specUrl = '/api/v1/docs.json') => `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <title>SurplusGuard AI API Documentation</title>
    <style>
      body { font-family: system-ui, -apple-system, sans-serif; margin: 0; background: #f7f8f2; color: #17231d; }
      header { background: #123b2a; color: #f7f8f2; padding: 20px 28px; display: flex; justify-content: space-between; align-items: center; }
      main { max-width: 980px; margin: 24px auto; padding: 0 20px 48px; }
      .card { background: #fff; border: 1px solid #dde9dd; border-radius: 10px; padding: 16px 20px; margin-bottom: 14px; }
      .badge { display: inline-block; padding: 3px 10px; border-radius: 999px; font-size: 12px; font-weight: 700; text-transform: uppercase; background: #dde9dd; color: #123b2a; margin-right: 8px; }
      code { font-family: ui-monospace, monospace; font-size: 14px; }
      a { color: #b8f36b; }
    </style>
  </head>
  <body>
    <header>
      <div><strong>SurplusGuard AI</strong> • OpenAPI 3.0.3 Reference</div>
      <a href="${specUrl}">Download OpenAPI JSON</a>
    </header>
    <main id="routes">Loading API routes...</main>
    <script>
      fetch('${specUrl}').then(r => r.json()).then(spec => {
        const container = document.getElementById('routes');
        container.innerHTML = Object.entries(spec.paths).map(([path, methods]) =>
          Object.entries(methods).map(([m, info]) =>
            '<div class="card"><span class="badge">' + m + '</span><code>' + path + '</code><p>' + (info.summary || '') + '</p></div>'
          ).join('')
        ).join('');
      });
    </script>
  </body>
</html>`;
