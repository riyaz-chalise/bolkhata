# BolKhata — Architecture, Database, Android & Deployment Guide

## 1. Product Architecture
- **Frontend**: React 19, TypeScript, Tailwind CSS v4, TanStack Query, Zod, Recharts, Motion (`motion/react`), Lucide Icons, IndexedDB (`src/lib/offline-queue.ts`).
- **Mobile (Android)**: Capacitor (`capacitor.config.ts`) wrapping the responsive React + TypeScript bundle (`dist/`), sharing the exact same `/api/*` backend, microphone capture, camera receipt scanning, and IndexedDB offline sync queue.
- **Backend**: Express (`server.ts`) with Firebase Admin ID token verification (`src/middleware/auth.ts`), strict `businessId` RBAC membership enforcement, rate limiting, and Drizzle ORM connected to Cloud SQL PostgreSQL.
- **AI Voice & Receipt Pipeline**: Server-side `@google/genai` (`gemini-4-hydrogen`) via `src/services/ai-voice-engine.ts`. Produces strict Zod-validated `ai_proposals` awaiting explicit owner confirmation before calling `postAtomicFinancialTransaction`.

## 2. Database Schema (PostgreSQL)
Defined in `src/db/schema.ts` and deployed via Drizzle Kit:
- Identity & RBAC: `profiles`, `businesses`, `branches`, `memberships`, `employees`
- Parties & Inventory: `customers`, `suppliers`, `categories`, `products`, `inventory_balances`, `stock_movements`
- Double-Entry Ledger: `accounts`, `journal_entries`, `journal_lines`, `transactions`, `transaction_entries`, `payments`, `expenses`
- Operations & AI: `orders`, `order_items`, `invoices`, `business_tasks`, `voice_sessions`, `ai_proposals`, `audit_logs`, `notifications`
- Monetization: `subscription_plans`, `subscriptions`, `subscription_inquiries`

## 3. API Endpoints
- `GET /api/me` — Authenticated user profile, businesses, and subscription plans
- `POST /api/businesses` — Bootstrap new business, Chart of Accounts, main branch, and opening cash journal entry
- `GET /api/businesses/:businessId/snapshot` — Full business state & verified Trial Balance
- `POST /api/businesses/:businessId/transactions` — Idempotent atomic double-entry posting (supports `offline_sync`)
- `POST /api/businesses/:businessId/transactions/:txId/reverse` — Immutable reversal journal entry
- `POST /api/businesses/:businessId/ai/interpret` — Text, audio, or receipt image -> `ai_proposals`
- `POST /api/businesses/:businessId/ai/proposals/:proposalId/confirm` — Confirm & post proposal
- `POST /api/businesses/:businessId/subscriptions/inquire` — Order Pro Khata (NPR 199/mo) & notify Team `9803800080` (Founder: Riyaz Chalise)

## 4. Android Capacitor Build Steps
1. Build web bundle: `npm run build`
2. Initialize Capacitor Android (one-time): `npx cap add android`
3. Sync web assets & permissions: `npx cap sync android`
4. Open in Android Studio: `npx cap open android`

## 5. MVP Testing Checklist
- [x] Double-entry debits === credits enforced (`npm test`)
- [x] Idempotency keys prevent duplicate posting on retries/offline sync
- [x] AI proposals require explicit confirmation and flag ambiguous customer names
- [x] Business isolation enforced on every `/api/businesses/:businessId/*` route
- [x] Subscription order inquiry persisted & connected to team `9803800080`
