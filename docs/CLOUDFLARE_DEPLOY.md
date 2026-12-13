# Deploying BolKhata on Cloudflare (Workers Assets & Pages)

## Option 1: Cloudflare Workers & Pages Git Import (Default `npx wrangler deploy`)
When importing this repository via **Cloudflare Dashboard -> Workers & Pages -> Create -> Import a repository**, Cloudflare runs:
- **Build command**: `npm run build`
- **Deploy command**: `npx wrangler deploy`

`wrangler.toml` is configured with `main = "worker.ts"` and `[assets] directory = "./dist"` so `npx wrangler deploy` builds and deploys the SPA + `/api/*` edge proxy automatically.

### Required Cloudflare Environment Variable
In **Cloudflare Dashboard -> Settings -> Variables and Secrets**, add:
- `BACKEND_API_URL` = `https://ais-pre-lmxroinskxtzsehv5ek3ts-580461171693.asia-east1.run.app`

## Option 2: Classic Cloudflare Pages (No Deploy Command)
If creating a classic **Pages** project ("Looking to deploy Pages? Get started"):
- **Build command**: `npm run build`
- **Build output directory**: `dist`
- **Deploy command**: Leave blank (Pages uploads `dist` automatically; do not put `npx wrangler deploy` here).
- Set `BACKEND_API_URL` in **Pages -> Settings -> Environment Variables** so `functions/api/[[path]].ts` proxies `/api/*`.

## Firebase Authorized Domains & Security
1. Add your `*.workers.dev`, `*.pages.dev`, and custom domain under **Firebase Console -> Authentication -> Settings -> Authorized domains** so Google Sign-In works in production.
2. Enable **SSL/TLS -> Full (Strict)**, **Always Use HTTPS**, and **Bot Fight Mode** in Cloudflare.
