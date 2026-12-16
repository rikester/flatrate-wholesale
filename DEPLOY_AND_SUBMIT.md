# FlatRate B2B — Shopify Partner & App Store Submission Guide (10 Minutes)

Everything is already built, tested, and deployed to Render (`$0/mo`). Complete these 3 steps to go live on the Shopify App Store:

## 1. Register on Shopify Partners (`$19` one-time App Store fee)
1. Go to [Shopify Partners](https://partners.shopify.com/) → **Apps** → **Create app** → **Create app manually**.
2. Name: **FlatRate B2B — Wholesale & Net Terms**.
3. Copy your **Client ID** (`SHOPIFY_API_KEY`) and **Client Secret** (`SHOPIFY_API_SECRET`).

## 2. Wire URLs & Env Vars
1. In your Shopify Partner app **Configuration**:
   - **App URL:** `https://your-render-url.onrender.com/app`
   - **Allowed redirection URL(s):** `https://your-render-url.onrender.com/auth/shopify/callback`
   - **GDPR / Compliance Webhooks:** `https://your-render-url.onrender.com/webhooks/shopify`
2. In your **Render Dashboard** → `flatrate-wholesale` → **Environment**:
   - `APP_URL=https://your-render-url.onrender.com`
   - `SHOPIFY_API_KEY=<Client ID>`
   - `SHOPIFY_API_SECRET=<Client Secret>`
   - *(Optional)* `STRIPE_GROWTH_URL` (`$49/mo`) and `STRIPE_PRO_URL` (`$99/mo`)

## 3. Submit to Shopify App Store
1. Create a free Development Store in Shopify Partners and install your app via `https://your-render-url.onrender.com/auth/shopify?shop=YOUR-DEV-STORE.myshopify.com` to test.
2. Paste the pre-written listing copy from `store/APP_STORE_LISTING.md` and privacy policy from `store/PRIVACY_POLICY.md`.
3. Submit for review (100% faceless brand listing).
