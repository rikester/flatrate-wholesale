import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { loadDotEnv, createConfig } from './lib/config.js';
import { Store } from './lib/store.js';
import { evaluateWholesaleCart } from './lib/pricing.js';
import { verifyShopifyHmac, verifyWebhookHmac, buildOAuthInstallUrl } from './lib/shopify.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PUBLIC_DIR = path.join(__dirname, 'public');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};

function sendJson(res, statusCode, body) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(JSON.stringify(body));
}

function sendFile(res, filePath) {
  if (!fs.existsSync(filePath)) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
    return;
  }
  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, {
    'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
    'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=300',
  });
  res.end(fs.readFileSync(filePath));
}

function readRawBody(req, maxBytes = 1024 * 256) {
  return new Promise((resolve, reject) => {
    let raw = '';
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(new Error('Request body too large'));
        req.destroy();
        return;
      }
      raw += chunk.toString('utf8');
    });
    req.on('end', () => resolve(raw));
    req.on('error', reject);
  });
}

async function readJsonBody(req) {
  const raw = await readRawBody(req);
  if (!raw.trim()) return {};
  return JSON.parse(raw);
}

export function createAppServer(configOverrides = {}) {
  const config = createConfig(configOverrides);
  const store = new Store(config.dataDir);

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const pathname = url.pathname;
    const method = (req.method || 'GET').toUpperCase();

    try {
      if (method === 'GET' && pathname === '/api/health') {
        return sendJson(res, 200, {
          ok: true,
          mode: { shopifyConfigured: config.shopifyConfigured },
          counts: store.getCounts(),
        });
      }

      if (method === 'GET' && pathname === '/api/config/public') {
        return sendJson(res, 200, {
          shopifyConfigured: config.shopifyConfigured,
          stripeGrowthUrl: config.stripeGrowthUrl,
          stripeProUrl: config.stripeProUrl,
        });
      }

      // Wholesale Tiers CRUD
      if (method === 'GET' && pathname === '/api/tiers') {
        return sendJson(res, 200, { ok: true, tiers: store.listTiers() });
      }

      if (method === 'POST' && pathname === '/api/tiers') {
        const body = await readJsonBody(req);
        if (!body.tag) {
          return sendJson(res, 400, { error: 'Customer tag is required' });
        }
        const tier = store.createTier(body);
        return sendJson(res, 200, { ok: true, tier });
      }

      if (method === 'DELETE' && pathname.startsWith('/api/tiers/')) {
        const id = decodeURIComponent(pathname.slice('/api/tiers/'.length));
        const deleted = store.deleteTier(id);
        return sendJson(res, deleted ? 200 : 404, { ok: deleted });
      }

      // Cart & MOQ Evaluator
      if (method === 'POST' && pathname === '/api/cart/evaluate') {
        const body = await readJsonBody(req);
        const result = evaluateWholesaleCart({
          customerTags: body.customerTags || [],
          items: Array.isArray(body.items) ? body.items : [],
          tiers: store.listTiers(),
        });
        return sendJson(res, 200, { ok: true, ...result });
      }

      // Net-Terms Invoices
      if (method === 'GET' && pathname === '/api/invoices') {
        return sendJson(res, 200, { ok: true, invoices: store.listInvoices() });
      }

      if (method === 'POST' && pathname === '/api/invoices') {
        const body = await readJsonBody(req);
        const invoice = store.createInvoice(body);
        return sendJson(res, 200, { ok: true, invoice });
      }

      if (method === 'POST' && pathname.startsWith('/api/invoices/') && pathname.endsWith('/mark-paid')) {
        const id = decodeURIComponent(pathname.slice('/api/invoices/'.length, -'/mark-paid'.length));
        const invoice = store.markInvoicePaid(id);
        if (!invoice) return sendJson(res, 404, { error: 'Invoice not found' });
        return sendJson(res, 200, { ok: true, invoice });
      }

      // Shopify OAuth
      if (method === 'GET' && pathname === '/auth/shopify') {
        const shop = String(url.searchParams.get('shop') || '').trim().toLowerCase();
        if (!shop.endsWith('.myshopify.com')) {
          return sendJson(res, 400, { error: 'Valid *.myshopify.com shop parameter required' });
        }
        if (!config.shopifyConfigured) {
          return sendJson(res, 503, { error: 'SHOPIFY_API_KEY and SHOPIFY_API_SECRET not configured yet' });
        }
        const installUrl = buildOAuthInstallUrl({
          shop,
          apiKey: config.shopifyApiKey,
          scopes: config.shopifyScopes,
          redirectUri: `${config.appUrl}/auth/shopify/callback`,
          state: crypto.randomBytes(12).toString('hex'),
        });
        res.writeHead(302, { Location: installUrl });
        return res.end();
      }

      if (method === 'GET' && pathname === '/auth/shopify/callback') {
        const params = Object.fromEntries(url.searchParams.entries());
        if (config.shopifyConfigured && !verifyShopifyHmac(params, config.shopifyApiSecret)) {
          return sendJson(res, 401, { error: 'Invalid Shopify HMAC' });
        }
        const shop = String(params.shop || '').trim().toLowerCase();
        if (!shop) return sendJson(res, 400, { error: 'Missing shop' });
        store.upsertShop({ shop, scope: config.shopifyScopes });
        res.writeHead(302, { Location: `/app?shop=${encodeURIComponent(shop)}` });
        return res.end();
      }

      // Shopify Mandatory GDPR & Uninstall Webhooks
      if (method === 'POST' && pathname === '/webhooks/shopify') {
        const raw = await readRawBody(req);
        const hmac = req.headers['x-shopify-hmac-sha256'];
        if (config.shopifyConfigured && !verifyWebhookHmac(raw, hmac, config.shopifyApiSecret)) {
          return sendJson(res, 401, { error: 'Invalid webhook HMAC' });
        }
        const topic = String(req.headers['x-shopify-topic'] || '');
        const shop = String(req.headers['x-shopify-shop-domain'] || '');
        if (topic === 'app/uninstalled' && shop) {
          store.uninstallShop(shop);
        }
        return sendJson(res, 200, { ok: true, topic });
      }

      // Static routes
      if (method === 'GET') {
        if (pathname === '/' || pathname === '/index.html') {
          return sendFile(res, path.join(PUBLIC_DIR, 'index.html'));
        }
        if (pathname === '/app' || pathname === '/app.html') {
          return sendFile(res, path.join(PUBLIC_DIR, 'app.html'));
        }
        const safeRel = path.normalize(pathname).replace(/^(\.\.[/\\])+/, '');
        const target = path.join(PUBLIC_DIR, safeRel);
        if (target.startsWith(PUBLIC_DIR) && fs.existsSync(target) && fs.statSync(target).isFile()) {
          return sendFile(res, target);
        }
      }

      return sendJson(res, 404, { error: 'Not found' });
    } catch (err) {
      return sendJson(res, 500, { error: err?.message || 'Internal server error' });
    }
  });

  return { server, config, store };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isMain) {
  loadDotEnv();
  const { server, config } = createAppServer();
  server.listen(config.port, config.host, () => {
    console.log(
      `[FlatRate B2B] Listening on http://${config.host}:${config.port} (Shopify OAuth: ${
        config.shopifyConfigured ? 'LIVE' : 'Demo Mode'
      })`
    );
  });
}
