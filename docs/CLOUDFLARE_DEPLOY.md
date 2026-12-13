# Publishing BolKhata on Cloudflare Pages

## 1. Included Cloudflare Pages Configuration
- **SPA Routing (`/public/_redirects`)**: Ensures all client routes fall back cleanly to `/index.html`.
- **Edge Security & Caching (`/public/_headers`)**: Applies `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, immutable caching on `/assets/*`, and fresh revalidation on `/index.html`, `/robots.txt`, `/sitemap.xml`, and `/llms.txt`.
- **Zero-CORS API Proxy (`/functions/api/[[path]].ts`)**: Automatically forwards `/api/*` requests from Cloudflare Pages to your hosted backend when `BACKEND_API_URL` is configured.
- **Direct API Fallback (`VITE_API_BASE_URL` + CORS)**: If hosting the API on another domain without the Pages Function proxy, set `VITE_API_BASE_URL` at build time and add your custom domain to `ALLOWED_ORIGINS` on the backend.

## 2. Publish Steps (Cloudflare Dashboard or Wrangler CLI)
1. **Build the production bundle**:
   ```bash
   npm run build
   ```
2. **Deploy via Wrangler CLI**:
   ```bash
   npx wrangler login
   npx wrangler pages deploy dist --project-name=bolkhata
   ```
   Or connect your Git repository in **Cloudflare Dashboard -> Workers & Pages -> Create -> Pages** with:
   - **Framework preset**: `Vite`
   - **Build command**: `npm run build`
   - **Build output directory**: `dist`
3. **Configure Cloudflare Pages Environment Variables**:
   - `BACKEND_API_URL`: Your hosted Node/Cloud Run backend URL (e.g., `https://ais-pre-lmxroinskxtzsehv5ek3ts-580461171693.asia-east1.run.app`).
4. **Authorize Custom Domain in Firebase Authentication**:
   - In **Firebase Console -> Authentication -> Settings -> Authorized domains**, add `<your-project>.pages.dev` and your custom domain so Google Sign-In works seamlessly in production.
5. **Cloudflare Security & Performance**:
   - Enable **SSL/TLS -> Full (Strict)**, **Always Use HTTPS**, **Bot Fight Mode**, and **Brotli** compression.
