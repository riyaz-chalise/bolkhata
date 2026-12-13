# Deploying BolKhata on Cloudflare (Workers Assets & Pages)

## Option 1: Cloudflare Workers & Pages Git Import (Default `npx wrangler deploy`)
When importing this repository via **Cloudflare Dashboard -> Workers & Pages -> Create -> Import a repository**, Cloudflare runs:
- **Build command**: `npm run build`
- **Deploy command**: `npx wrangler deploy`

`wrangler.toml` is configured with `main = "worker.ts"` and `[assets] directory = "./dist"` (`not_found_handling = "single-page-application"`) so `npx wrangler deploy` builds and deploys the SPA + `/api/*` edge proxy automatically.

### Backend Environment Variable (Pre-configured)
`wrangler.toml` (`[vars]`) and `worker.ts` already pre-configure:
- `BACKEND_API_URL` = `https://ais-pre-lmxroinskxtzsehv5ek3ts-580461171693.asia-east1.run.app`

You can override it anytime in **Cloudflare Dashboard -> Settings -> Variables and Secrets**.

## Option 2: Classic Cloudflare Pages (No Deploy Command)
If creating a classic **Pages** project ("Looking to deploy Pages? Get started"):
- **Build command**: `npm run build`
- **Build output directory**: `dist`
- **Deploy command**: Leave blank (Pages uploads `dist` automatically; do not put `npx wrangler deploy` here).
- `functions/api/[[path]].ts` proxies `/api/*` automatically (and honors `BACKEND_API_URL` if set in **Pages -> Settings -> Environment Variables**).

## Firebase Authorized Domains & Security
1. Add your `*.workers.dev`, `*.pages.dev`, and custom domain under **Firebase Console -> Authentication -> Settings -> Authorized domains** so Google Sign-In works in production.
2. Enable **SSL/TLS -> Full (Strict)**, **Always Use HTTPS**, and **Bot Fight Mode** in Cloudflare.
