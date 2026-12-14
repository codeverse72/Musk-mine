# MUSK MINE — Production Backend

Node.js, TypeScript, Express, and Supabase PostgreSQL backend for the **MUSK MINE** Telegram Mini App.

---

## 1. Backend Architecture

The backend follows a modular layered architecture:

- **Config (`src/config/`)**: Zod-validated environment (`env.ts`), Supabase + `pg` connection pool (`supabase.ts`), authoritative 8-tier rocket catalog (`rockets.ts`), and versioned economy settings (`economy.ts`).
- **Database (`src/database/`)**: Versioned SQL migrations (`migrations/`), seeds (`seeds/`), and transactional repository abstraction (`PostgresRepository` with `BEGIN`/`COMMIT`/`FOR UPDATE` locking + `MemoryRepository` for isolated unit/integration tests).
- **Services (`src/services/`)**: Pure business logic and atomic financial operations:
  - `telegram.service.ts`: HMAC-SHA256 `WebApp.initData` signature verification, user onboarding, JWT sessions, revocation.
  - `energy.service.ts`: Exact timestamp-based regeneration & consumption (`decimal.js`), bounded `[0, capacity]`.
  - `mining.service.ts`: Exact elapsed-time settlement, energy exhaustion cutoffs, daily/global emission & liability caps.
  - `rocket.service.ts`: Authoritative catalog pricing, idempotent USDT & USD wallet purchases, non-stacking activation.
  - `wallet.service.ts`: Token sales (`10,000 MUSK = $1.00`), atomic `MUSK` + `USD` ledger updates.
  - `deposit.service.ts` & `blockchain/`: Separate chain verifiers (`tonVerifier.ts`, `trc20Verifier.ts`, `bep20Verifier.ts`) that fail closed when unconfigured; single `$2` verification credit per account.
  - `withdrawal.service.ts`: Verification gate (`$2` deposit OR `20` verified referrals), atomic reservation, admin approval/payout/rejection release.
  - `referral.service.ts`: Unique Telegram identity checks, anti-self-referral, `20` verified referral unlock.
  - `admin.service.ts`: Separate admin auth (`scrypt` + optional RFC 6238 TOTP MFA), RBAC (`SUPER_ADMIN`, `ADMIN`, `SUPPORT`, `FINANCE`, `MODERATOR`), audit logging, economy versioning.
- **Routes & Modules (`src/modules/`, `src/routes/`)**:
  - Versioned `/api/v1/*` REST API + OpenAPI 3.1 docs (`/api/v1/docs`, `/api/v1/openapi.json`).
  - Frontend compatibility router (`/api/*`) matching the existing React + Vite frontend (`src/services/api.ts`).
- **Jobs (`src/jobs/reconciliation.ts`)**: On-demand financial ledger consistency check (no background worker required on Render Free).

---

## 2. Local Windows Setup & Node.js Requirements

- **Node.js**: `>= 20.0.0` LTS (tested on `v25.9.0`) and `npm`.
- **Git**: For pushing to GitHub and deploying to Render.

```powershell
cd C:\Users\wanie\.gemini\antigravity\scratch\musk-mine\backend
npm install
copy .env.example .env
```

---

## 3. Supabase Project Creation & Database Setup

1. Create a free project in [Supabase](https://supabase.com/).
2. In **Project Settings → API**, copy:
   - `Project URL` → `SUPABASE_URL`
   - `service_role` secret key → `SUPABASE_SERVICE_ROLE_KEY` (**never expose to frontend**)
3. In **Project Settings → Database → Connection string (URI)**, copy the PostgreSQL URI → `DATABASE_URL` (use the Session/Transaction Pooler URI for IPv4 compatibility on Render Free).

---

## 4. Database Migration & Seed Process

Run SQL migrations and seed the 8 rockets + initial `economy_settings` (`version = 1`):

```powershell
npm run db:migrate
npm run db:seed
```

Migrations are tracked in `schema_migrations` so re-running `npm run db:migrate` is idempotent.

---

## 5. Environment Variables

Configure `.env` (never commit `.env` to Git):

| Variable | Description |
|---|---|
| `NODE_ENV` | `development`, `test`, or `production` |
| `PORT` | HTTP port (`4000` locally; injected by Render in production) |
| `HOST` | `0.0.0.0` |
| `BOT_TOKEN` | Telegram BotFather token for HMAC validation (backend only) |
| `BOT_USERNAME` | `MuskMineBot` |
| `TELEGRAM_INIT_DATA_MAX_AGE_SECONDS` | Max age of `initData` in seconds (`86400`) |
| `SUPABASE_URL` | Supabase project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase service-role key (backend only) |
| `DATABASE_URL` | PostgreSQL connection string |
| `JWT_SECRET` | Strong random secret (`>= 32` chars) for user sessions |
| `ADMIN_JWT_SECRET` | Separate strong secret for admin sessions |
| `ADMIN_SETUP_SECRET` | One-time secret used to bootstrap the initial `SUPER_ADMIN` |
| `FRONTEND_URL` | Comma-separated CORS origins (e.g., `https://musk-mine.vercel.app`) |
| `TREASURY_TON_ADDRESS`, `TON_API_KEY` | TON USDT receiving wallet & TON Center API key |
| `TREASURY_TRC20_ADDRESS`, `TRONGRID_API_KEY` | TRC-20 USDT wallet & TronGrid API key |
| `TREASURY_BEP20_ADDRESS`, `BSC_RPC_URL` | BEP-20 USDT wallet & BSC JSON-RPC URL |
| `MIN_DEPOSIT_CONFIRMATIONS` | Required confirmations (`3`) |

---

## 6. Telegram BotFather Configuration

1. Open `@BotFather` in Telegram.
2. Ensure `/setdomain` or Web App URL points to your deployed frontend (`https://musk-mine.vercel.app`).
3. Ensure `BOT_TOKEN` on Render matches `@MuskMineBot`.
4. Never embed `BOT_TOKEN` in any `VITE_*` frontend variable.

---

## 7. Local Backend Startup

```powershell
npm run dev
```

Verify health & docs:
- Health: `http://localhost:4000/health`
- Swagger UI: `http://localhost:4000/api/v1/docs`
- OpenAPI JSON: `http://localhost:4000/api/v1/openapi.json`

---

## 8. Frontend Connection

In your frontend Vercel project (or local `.env.local`), set:

```env
VITE_API_BASE_URL=https://your-render-service.onrender.com
VITE_TELEGRAM_BOT_USERNAME=MuskMineBot
```

The backend exposes both `/api/v1/*` and compatibility endpoints under `/api/*` matching `src/services/api.ts`.

---

## 9. API Endpoint Documentation

### Public & Auth
- `GET /health` — Service & database connectivity status
- `GET /api/v1/openapi.json` / `GET /api/v1/docs` — OpenAPI 3.1 spec & Swagger UI
- `POST /api/v1/auth/telegram` — Validates `initData` HMAC-SHA256, onboards/retrieves user, returns JWT
- `GET /api/v1/auth/session` — Returns active authenticated user session
- `POST /api/v1/auth/logout` — Revokes active session token

### User, Mining & Energy
- `GET /api/v1/users/me` — Profile + settled balances
- `GET /api/v1/mining/status` — Settles elapsed intervals & returns live mining, power, and energy state
- `POST /api/v1/mining/toggle` — Pauses or resumes mining
- `GET /api/v1/energy/status` — Current capacity, available energy, regen, and consumption

### Rockets, Wallet, Deposits, Withdrawals, Referrals
- `GET /api/v1/rockets`, `GET /api/v1/rockets/owned`, `POST /api/v1/rockets/purchase`, `POST /api/v1/rockets/activate`, `GET /api/v1/rockets/purchases`
- `GET /api/v1/wallet/balance`, `GET /api/v1/wallet/transactions`, `GET /api/v1/tokens/balance`, `POST /api/v1/tokens/sell`
- `GET /api/v1/deposits`, `POST /api/v1/deposits`, `POST /api/v1/deposits/submit`
- `GET /api/v1/withdrawals/eligibility`, `POST /api/v1/withdrawals`, `GET /api/v1/withdrawals`, `GET /api/v1/withdrawals/:id`
- `GET /api/v1/referrals/stats`, `GET /api/v1/referrals/list`, `POST /api/v1/referrals/verify`
- `GET /api/v1/transactions` — Immutable `financial_ledger` entries

### Admin (`/api/v1/admin/*`)
- `POST /api/v1/admin/auth/bootstrap` — One-time `SUPER_ADMIN` creation using `ADMIN_SETUP_SECRET`
- `POST /api/v1/admin/auth/login` — Admin login (`email`, `password`, optional `totpCode`)
- `GET /api/v1/admin/dashboard`, `GET /api/v1/admin/analytics`
- `GET /api/v1/admin/users`, `GET /api/v1/admin/users/:id`, `POST /api/v1/admin/users/:id/block`, `POST /api/v1/admin/users/:id/unblock`, `POST /api/v1/admin/users/:id/adjust-usd`
- `GET /api/v1/admin/withdrawals`, `POST /api/v1/admin/withdrawals/:id/approve`, `POST /api/v1/admin/withdrawals/:id/reject`
- `GET /api/v1/admin/deposits`, `GET /api/v1/admin/transactions`, `GET /api/v1/admin/economy`, `PATCH /api/v1/admin/economy`, `GET /api/v1/admin/audit-logs`

---

## 10. Admin Account Setup

Once deployed, bootstrap the first `SUPER_ADMIN`:

```bash
curl -X POST https://your-backend.onrender.com/api/v1/admin/auth/bootstrap \
  -H "Content-Type: application/json" \
  -d '{"setupSecret":"<ADMIN_SETUP_SECRET>","email":"admin@yourdomain.com","password":"<12+ char password>","enableTotp":true}'
```

Save the returned `totpSecret` in your authenticator app if `enableTotp: true`.

---

## 11. Render Free Deployment

1. Push the repository to GitHub.
2. In Render, create a **Blueprint** from `backend/render.yaml` (or a **Web Service** with `Root Directory: backend`, `Build Command: npm ci && npm run build`, `Start Command: npm start`, `Health Check Path: /health`).
3. Populate the secret environment variables (`BOT_TOKEN`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL`, `ADMIN_SETUP_SECRET`, `FRONTEND_URL`).
4. Run `npm run db:migrate` and `npm run db:seed` against your Supabase database before routing live traffic.

---

## 12. Production Security

- **Telegram Auth**: Verifies `WebApp.initData` HMAC-SHA256 using `BOT_TOKEN` and rejects expired/tampered payloads. Never trusts `initDataUnsafe` or client-supplied balances/prices.
- **Row-Level Locking & Ledger**: `financial_ledger` is append-only (enforced by PostgreSQL trigger `trg_prevent_financial_ledger_mutation`). All balance updates run inside `BEGIN ... COMMIT` with `FOR UPDATE` locks.
- **Headers, CORS & Rate Limits**: `helmet`, explicit `FRONTEND_URL` CORS allowlist, and separate rate limiters for auth & financial mutations.
- **RLS**: Row Level Security is enabled on all 23 Supabase tables so direct `anon` key access is denied.

---

## 13. Testing Instructions

```powershell
npm test
npm run lint
npm run build
```

All tests use `Vitest` + `Supertest` and verify mining rates, virtual power units, exact decimal MUSK-to-USD conversions, energy regeneration/depletion/downtime settlement, rocket purchase idempotency, blockchain deposit verification failure modes, referral & deposit unlock rules, withdrawal reservation/rejection/payout locks, Telegram HMAC security, concurrent overspend prevention, and admin RBAC/audit logs.

---

## 14. Troubleshooting

- **Render Free cold starts**: Normal (`~15–30s` wake-up). Mining and energy use stored `TIMESTAMPTZ` values, so no rewards or energy recovery are lost while sleeping.
- **PostgreSQL IPv4 connection errors on Render**: Use Supabase's **Connection Pooler** URI (`port 6543` or `5432` pooler host) in `DATABASE_URL`.
- **Blockchain verifier returns `503 NETWORK_UNAVAILABLE`**: Configure the network's treasury address and RPC/API key (`TREASURY_*` + `TON_API_KEY` / `TRONGRID_API_KEY` / `BSC_RPC_URL`). The backend intentionally fails closed rather than faking confirmations.
