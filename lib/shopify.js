import crypto from 'node:crypto';

/**
 * Verifies Shopify OAuth query HMAC using timing-safe comparison.
 */
export function verifyShopifyHmac(queryParams, secret) {
  if (!secret || !queryParams || !queryParams.hmac) return false;
  const pairs = [];
  for (const [key, value] of Object.entries(queryParams)) {
    if (key === 'hmac' || key === 'signature') continue;
    pairs.push(`${key}=${Array.isArray(value) ? value.join(',') : value}`);
  }
  pairs.sort();
  const message = pairs.join('&');
  const digest = crypto.createHmac('sha256', secret).update(message).digest('hex');
  const expected = Buffer.from(digest, 'utf8');
  const actual = Buffer.from(String(queryParams.hmac), 'utf8');
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

/**
 * Verifies Shopify webhook X-Shopify-Hmac-Sha256 header (base64).
 */
export function verifyWebhookHmac(rawBody, hmacHeader, secret) {
  if (!secret || !hmacHeader) return false;
  const digest = crypto.createHmac('sha256', secret).update(rawBody || '', 'utf8').digest('base64');
  const expected = Buffer.from(digest, 'utf8');
  const actual = Buffer.from(String(hmacHeader), 'utf8');
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

export function buildOAuthInstallUrl({ shop, apiKey, scopes, redirectUri, state }) {
  const params = new URLSearchParams({
    client_id: apiKey,
    scope: scopes,
    redirect_uri: redirectUri,
    state,
  });
  return `https://${shop}/admin/oauth/authorize?${params.toString()}`;
}
