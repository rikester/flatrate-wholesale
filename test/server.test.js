import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { createAppServer } from '../server.js';
import { verifyShopifyHmac, verifyWebhookHmac } from '../lib/shopify.js';

function startTestServer() {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'flatrate-b2b-test-'));
  const { server } = createAppServer({
    port: 0,
    host: '127.0.0.1',
    dataDir: tempDir,
    shopifyApiKey: 'test_key',
    shopifyApiSecret: 'test_secret',
  });

  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({
        baseUrl: `http://127.0.0.1:${addr.port}`,
        close: () =>
          new Promise((done) => {
            server.close(() => {
              fs.rmSync(tempDir, { recursive: true, force: true });
              done();
            });
          }),
      });
    });
  });
}

test('health, landing, and admin pages return HTTP 200', async () => {
  const ctx = await startTestServer();
  try {
    const h = await fetch(`${ctx.baseUrl}/api/health`).then((r) => r.json());
    assert.equal(h.ok, true);
    assert.equal(h.mode.shopifyConfigured, true);

    for (const p of ['/', '/app']) {
      const res = await fetch(`${ctx.baseUrl}${p}`);
      assert.equal(res.status, 200, `Expected 200 for ${p}`);
    }
  } finally {
    await ctx.close();
  }
});

test('cart evaluator enforces wholesale discount and MOQ rules', async () => {
  const ctx = await startTestServer();
  try {
    // Retail shopper gets no discount
    const retail = await fetch(`${ctx.baseUrl}/api/cart/evaluate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customerTags: [],
        items: [{ title: 'Coffee', qty: 12, retailPrice: 40 }],
      }),
    }).then((r) => r.json());
    assert.equal(retail.matchedTier, null);
    assert.equal(retail.retailSubtotal, 480);

    // Gold below MOQ (5 < 12) gets discount but fails MOQ
    const belowMoq = await fetch(`${ctx.baseUrl}/api/cart/evaluate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customerTags: ['wholesale-gold'],
        items: [{ title: 'Coffee', qty: 5, retailPrice: 40 }],
      }),
    }).then((r) => r.json());
    assert.equal(belowMoq.moqMet, false);
    assert.equal(belowMoq.canCheckoutNetTerms, false);
    assert.ok(belowMoq.blockers.length > 0);

    // Gold meeting MOQ & min amount unlocks Net-30
    const unlocked = await fetch(`${ctx.baseUrl}/api/cart/evaluate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customerTags: ['wholesale-gold'],
        items: [{ title: 'Coffee', qty: 20, retailPrice: 40 }],
      }),
    }).then((r) => r.json());
    assert.equal(unlocked.wholesaleSubtotal, 520);
    assert.equal(unlocked.moqMet, true);
    assert.equal(unlocked.canCheckoutNetTerms, true);
  } finally {
    await ctx.close();
  }
});

test('tier CRUD and Net-Terms invoice lifecycle work', async () => {
  const ctx = await startTestServer();
  try {
    const createdTier = await fetch(`${ctx.baseUrl}/api/tiers`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Platinum',
        tag: 'wholesale-platinum',
        discountType: 'percent',
        discountValue: 40,
        minOrderQty: 20,
        minOrderAmount: 500,
        netTerms: 'NET_60',
      }),
    }).then((r) => r.json());
    assert.equal(createdTier.ok, true);

    const del = await fetch(`${ctx.baseUrl}/api/tiers/${createdTier.tier.id}`, { method: 'DELETE' }).then((r) =>
      r.json()
    );
    assert.equal(del.ok, true);

    const inv = await fetch(`${ctx.baseUrl}/api/invoices`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ buyerName: 'Apex Retail', total: 900, netTerms: 'NET_30' }),
    }).then((r) => r.json());
    assert.equal(inv.invoice.status, 'open');

    const paid = await fetch(`${ctx.baseUrl}/api/invoices/${inv.invoice.id}/mark-paid`, {
      method: 'POST',
    }).then((r) => r.json());
    assert.equal(paid.invoice.status, 'paid');
  } finally {
    await ctx.close();
  }
});

test('Shopify OAuth and webhook HMAC verification accept valid and reject invalid signatures', () => {
  const secret = 'shpss_test_secret';
  const params = { shop: 'demo.myshopify.com', timestamp: '1700000000', code: 'abc123' };
  const msg = 'code=abc123&shop=demo.myshopify.com&timestamp=1700000000';
  const validHmac = crypto.createHmac('sha256', secret).update(msg).digest('hex');

  assert.equal(verifyShopifyHmac({ ...params, hmac: validHmac }, secret), true);
  assert.equal(verifyShopifyHmac({ ...params, hmac: '0'.repeat(64) }, secret), false);

  const rawBody = JSON.stringify({ shop_domain: 'demo.myshopify.com' });
  const webhookHmac = crypto.createHmac('sha256', secret).update(rawBody, 'utf8').digest('base64');
  assert.equal(verifyWebhookHmac(rawBody, webhookHmac, secret), true);
  assert.equal(verifyWebhookHmac(rawBody, 'invalid==', secret), false);
});
