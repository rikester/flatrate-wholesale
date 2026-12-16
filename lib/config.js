import fs from 'node:fs';
import path from 'node:path';

/**
 * Loads key=value pairs from .env if present and not already set in process.env.
 */
export function loadDotEnv(envPath = path.join(process.cwd(), '.env')) {
  if (!fs.existsSync(envPath)) return;
  const raw = fs.readFileSync(envPath, 'utf8');
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let val = trimmed.slice(eqIdx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (process.env[key] === undefined) {
      process.env[key] = val;
    }
  }
}

export function createConfig(overrides = {}) {
  const port = Number(overrides.port ?? process.env.PORT ?? 3000);
  const host = String(overrides.host ?? process.env.HOST ?? '0.0.0.0');
  const dataDir = path.resolve(String(overrides.dataDir ?? process.env.DATA_DIR ?? path.join(process.cwd(), 'data')));
  const shopifyApiKey = String(overrides.shopifyApiKey ?? process.env.SHOPIFY_API_KEY ?? '').trim();
  const shopifyApiSecret = String(overrides.shopifyApiSecret ?? process.env.SHOPIFY_API_SECRET ?? '').trim();

  return {
    port,
    host,
    dataDir,
    appUrl: String(overrides.appUrl ?? process.env.APP_URL ?? `http://localhost:${port}`).trim().replace(/\/$/, ''),
    shopifyApiKey,
    shopifyApiSecret,
    shopifyScopes: String(
      overrides.shopifyScopes ?? process.env.SHOPIFY_SCOPES ?? 'read_products,write_discounts,read_customers,write_draft_orders'
    ).trim(),
    shopifyConfigured: Boolean(shopifyApiKey && shopifyApiSecret),
    stripeGrowthUrl: String(overrides.stripeGrowthUrl ?? process.env.STRIPE_GROWTH_URL ?? '').trim(),
    stripeProUrl: String(overrides.stripeProUrl ?? process.env.STRIPE_PRO_URL ?? '').trim(),
  };
}
