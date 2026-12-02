# MomHaven

MomHaven is a mother-centred maternal and child health record-keeping platform built for Kenya. It enables mothers to maintain their pregnancy, birth, immunization, and early-childhood growth records in one private account, and to selectively share whole-pregnancy or whole-child records with connected clinics under revocable, audited permissions.

> **Record-Keeping Scope Notice**
> MomHaven is a personal and collaborative maternal and child health record-keeping platform—**not** a clinical diagnostic tool or automated decision-support system. It helps mothers and healthcare teams keep accurate longitudinal records and does not replace care from qualified healthcare professionals.

---

## Scope & Deliberate Boundaries

MomHaven focuses strictly on mother-controlled longitudinal record keeping, provenance separation, clinic collaboration under explicit consent, and neutral visit reminders. By design, the following are **not** built:

- AI features or automated clinical interpretation/diagnosis
- Automated clinical thresholds, danger-sign alerts, or medical advice
- Growth reference curves, centiles, or Z-scores (growth charts plot recorded measurements by date only)
- System-generated clinical visit schedules
- Partner sharing, administrator console, offline sync, education module, or external health-system integrations

---

## Tech Stack

- **Framework:** Next.js 16 (`App Router`, Turbopack, React 19)
- **Language:** TypeScript (`"strict": true`, zero `any`, zero `@ts-ignore`)
- **Styling:** Tailwind CSS v4 (`@tailwindcss/turbopack`), Lucide icons, self-hosted Google fonts (`Plus Jakarta Sans` & `Inter` via `next/font/google`)
- **Database & ORM:** PostgreSQL with Prisma ORM 7 (`@prisma/adapter-pg`), plus PostgreSQL triggers, `CHECK` constraints, and partial unique indexes enforcing append-only clinical and audit integrity
- **Validation:** Zod v4 at all API route and form boundaries
- **Email:** Resend (account-security emails and privacy-safe neutral reminder emails, failing closed in production when unconfigured)
- **Testing:** Vitest (unit and live-database API integration suites)

---

## Core Workflows & Domain Rules

### 1. Roles, Authentication & Session Security
- **Three roles:**
  - `MOTHER` — owns maternal/child records, manages clinic connections and sharing grants, records self-reported entries and linked corrections on her own entries, requests corrections on clinic entries, and manages personal reminders and preferences.
  - `CLINIC_ACCOUNT_HOLDER` — approves/declines mother connection requests, creates and removes individual healthcare worker logins (`ACTIVE` / `REMOVED`), atomically transfers the facility's designated verifier, and has read-only visibility on actively granted records.
  - `HEALTHCARE_WORKER` — views actively granted records, adds clinic-recorded entries, applies linked corrections to their facility's or mother-reported entries, resolves mother correction requests, and manages clinic next-visit reminders and attendance. A worker marked `isDesignatedVerifier` can verify their own clinic's unverified entries.
- **Scanner-safe email verification & enumeration protection:** Mother registration (`POST /api/auth/register`) and verification resend (`POST /api/auth/resend-verification`) return uniform neutral `200` responses regardless of whether an email exists. The verification page requires an explicit user click to consume tokens and immediately scrubs `?token=` from browser history.
- **Sessions, rate limiting & origin checks:** Opaque hashed session tokens stored in PostgreSQL (`HttpOnly`, `SameSite=Lax` cookie `momhaven_session`), 24-hour mother TTL, 30-minute clinic staff idle timeout, sliding-window IP/email rate limiting (`429` with `Retry-After`) across auth endpoints, and same-origin verification on state-changing routes.
- **Caching & security headers:** All JSON API responses set `Cache-Control: no-store, private` via `src/lib/api.ts`. `next.config.ts` emits `Content-Security-Policy-Report-Only`, `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, and `Permissions-Policy` globally, with `Referrer-Policy: no-referrer` on `/verify-email` and `/reset-password`.

### 2. Clinic Connections, Whole-Record Grants & Instant Revocation
- Clinic access requires **both** an `APPROVED` mother–clinic relationship and an `ACTIVE` mother-issued `PREGNANCY` or `CHILD` grant after acknowledging the current sharing notice version.
- Pending connection requests reveal only the mother's name and request date until approved. Reading the clinic relationship list logs a `CLINIC_RELATIONSHIP_LIST_VIEWED` audit event.
- Revoking a grant or ending a clinic relationship immediately cuts off clinic access and logs a neutral, privacy-safe notification (`N_1`, `N_2`, `N_3`).
- **Child-only scope isolation (AC-21):** Maternal obstetric summary (`gravida` and `parity`) is returned on granted pregnancy views and never exposed on child-only grants (`/api/clinic/children/[id]`).

### 3. Clinic Staff & Designated Verifier Management
- Clinic account holders can provision new healthcare worker logins (`POST /api/clinic/staff`), atomically transfer designated-verifier authority to any active staff member in their facility (`POST /api/clinic/staff/[staffId]/verifier`), and remove staff logins (`POST /api/clinic/staff/[staffId]/remove`).
- Removing the active designated verifier is blocked with `409 Conflict` while other active staff exist until verifier authority is reassigned.

### 4. Append-Only Provenance, Verification & Linked Corrections
- Every clinical entry records its origin (`MOTHER_REPORTED`, `CLINIC_RECORDED`, or `SYSTEM_GENERATED`), author account, creating clinic (if clinic-recorded), timestamp, and verification state (`NOT_APPLICABLE`, `UNVERIFIED`, or `VERIFIED`).
- Historical clinical subtables and `audit_events` are append-only (enforced in application logic, PostgreSQL triggers, and single-current-record partial unique indexes). Corrections create a new linked `record_entries` row referencing `predecessor_entry_id` with a required `correction_reason` while flipping the prior version's `is_current` to `false`.
- New or corrected clinic entries always start unverified (`UNVERIFIED`) until verified by that clinic's designated verifier (`POST /api/clinic/entries/[entryId]/verify`, handling concurrent duplicates with `409 Conflict`).
- Mothers can directly add linked corrections only to their own current `MOTHER_REPORTED` entries (`/api/mother/entries/[entryId]/correct`, `/api/mother/obstetric`, `/api/pregnancies/[id]/dating`, `/api/pregnancies/[id]/anc/[entryId]/correct`). For `CLINIC_RECORDED` entries, mothers submit a correction request (`/api/correction-requests`) for the responsible clinic to correct or decline.

### 5. Atomic Audit Logging
- Sensitive reads and state changes run inside `runAuditedTransaction` (`src/lib/audit.ts`), which writes an `audit_events` record inside the same PostgreSQL transaction (`maxWait: 10_000`, `timeout: 20_000`). If the audit write fails, the entire transaction rolls back (fail-closed).

### 6. Pregnancy, Birth & Child Lifecycle Rules
- **Pregnancy dating:** Gestational week estimates (`Week N (Estimate)`) appear only on `ACTIVE` pregnancies, preferring clinic LMP over mother LMP while preserving dating history.
- **Birth & child proposals:** Birth reports create newborn outcomes and `ChildProfileProposal` records (`PENDING`, or `ON_HOLD` when mother and clinic reports conflict on live-birth vs stillbirth outcome). A confirmed `ChildProfile` is created only after explicit mother confirmation.
- **6th-birthday tracking cutoff:** Early childhood tracking covers children under 6 years old. On or after a child's 6th birthday (`Africa/Nairobi`), effective state transitions to `TRACKING_ENDED`, blocking new immunizations/growth entries and cancelling future `PLANNED` reminders while keeping history readable.
- **Child death & reversal:** Recording a child's death cancels all `PLANNED` reminders linked to that child. If a mother later reverses her own `MOTHER_REPORTED` death entry back to `ACTIVE`, the original `DECEASED` lifecycle entry remains preserved in history and **previously cancelled reminders are never restored**.

### 7. Reminders, Quiet Hours & Scheduled Endpoints
- Mothers can create personal or record-linked reminders, reschedule (creating a linked replacement while keeping the prior plan as `SUPERSEDED`), cancel, or mark done (`"This records that you marked it done. It does not record clinic attendance."`).
- Clinic staff can add next-visit reminders on actively granted records and record clinic attendance independently of the mother's completion status (rejecting future timestamps with `400` and concurrent duplicates with `409`).
- Mothers control in-app/email delivery channels, `Africa/Nairobi` quiet hours, and global reminder opt-out (`/reminders/preferences`). Clinics can never view reminder preferences, and account-security emails are never affected by opt-out.
- Outbound reminder emails use a strictly neutral template with zero pregnancy, child, clinic, or clinical details.
- **Scheduled internal endpoints** (authenticated via `x-cron-secret` matching `CRON_SECRET`):
  - `POST /api/internal/reminders/dispatch` — claims delivery attempts atomically before sending and dispatches due reminders respecting opt-out, quiet hours (`DEFERRED`), and past-date rules.
  - `POST /api/internal/lifecycle/sweep` — marks children on/after their 6th birthday as `TRACKING_ENDED`, expires past-date `PLANNED` reminders, and cancels reminders on inactive records.

---

## Project Structure

```text
momhaven/
├── AGENTS.md                  # Repository engineering guide and scope rules
├── eslint.config.mjs          # ESLint 9 flat config (Next.js Core Web Vitals + TypeScript)
├── next.config.ts             # Next.js 16 Turbopack, CSP-Report-Only, and security headers config
├── package.json               # Scripts and dependencies (includes postinstall prisma generate)
├── prisma.config.ts           # Prisma 7 CLI & migration/seed configuration
├── tsconfig.json              # Strict TypeScript configuration
├── vercel.json                # Vercel deployment region configuration (dub1)
├── vitest.config.mts          # Vitest configuration (sequential execution, @/ alias)
├── prisma/
│   ├── schema.prisma          # PostgreSQL data model and enums
│   ├── migrations/            # Prisma migrations, raw SQL triggers, constraints, and partial indexes
│   └── seed.ts                # Facility & initial staff login seed script
├── public/                    # Static icons and web assets
├── src/
│   ├── app/                   # Next.js App Router pages, layouts, and API route handlers
│   │   ├── api/               # REST-style JSON API endpoints (envelope: { data, error?, meta? })
│   │   ├── clinic/            # Clinic workspace pages (overview, requests, records, reminders, staff)
│   │   ├── children/          # Mother child list, add existing child, and child detail pages
│   │   ├── pregnancies/       # Mother pregnancy creation, detail, and birth reporting pages
│   │   ├── reminders/         # Mother reminders list and preferences pages
│   │   ├── profile/           # Mother profile, obstetric summary, and account settings
│   │   └── help/              # Plain-English Mother Help & Support page
│   ├── components/            # Shared UI shells, forms, plots, and interactive client views
│   ├── generated/prisma/      # Generated Prisma 7 client output (ignored by ESLint)
│   ├── i18n/en.json           # Externalised user-facing English copy
│   └── lib/                   # Domain logic, auth/session/grant guards, rate limiter, audit, clock, email, i18n
└── tests/                     # Vitest unit and live-DB API integration test suites
```

---

## Environment Variables

Copy `.env.example` to `.env` for local development. All values in `.env.example` are intentionally empty—never commit real credentials.

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Primary pooled PostgreSQL connection URL used by the application runtime. |
| `DIRECT_URL` | Direct unpooled PostgreSQL connection URL used by Prisma migrations and seeding. |
| `APP_URL` | Canonical base URL of the MomHaven web application (used for email links and origin checks). |
| `RESEND_API_KEY` | Resend API key for outbound transactional verification, password-reset, and neutral reminder emails. |
| `RESEND_FROM_EMAIL` | Verified sender email address used for outbound Resend messages. |
| `CRON_SECRET` | Shared secret required in the `x-cron-secret` header to authorize scheduled internal dispatch and lifecycle sweep endpoints. |
| `TEST_FAULT_SECRET` | Shared secret enabling controlled audit-failure fault injection during automated tests (`NODE_ENV=test` only). |

---

## Local Setup & Verification Commands

1. Install dependencies and generate the Prisma 7 client:
   ```bash
   npm install
   npm run db:generate
   ```
2. Apply database migrations and seed initial partner clinics and staff logins:
   ```bash
   npm run db:migrate:deploy
   npm run db:seed
   ```
3. Run quality checks and test suites:
   ```bash
   npm run typecheck   # Strict TypeScript check (tsc --noEmit)
   npm run lint        # ESLint (eslint-config-next core-web-vitals + typescript)
   npm test            # Vitest unit and integration suites (vitest run)
   npm run build       # Production Next.js build verification
   ```
4. Start the local development server:
   ```bash
   npm run dev
   ```

---

## Deployment Notes (Vercel)

- **Prisma Client Generation:** `package.json` includes `"postinstall": "prisma generate"` so Vercel automatically generates `src/generated/prisma` prior to `next build`.
- **Region Pinning:** `vercel.json` pins serverless execution to `dub1` (EU West / Dublin) to minimise latency to EU-hosted PostgreSQL databases.
- **Database Migrations:** Run `npm run db:migrate:deploy` against the target database before promoting a new release.
- **Scheduled Jobs:** Configure an external scheduler (or Vercel Cron) to send authenticated `POST` requests with `x-cron-secret: <CRON_SECRET>` to:
  - `/api/internal/reminders/dispatch` (e.g. every 15 minutes)
  - `/api/internal/lifecycle/sweep` (e.g. daily shortly after `00:00 Africa/Nairobi`)
- **CSP Rollout:** `Content-Security-Policy-Report-Only` is enabled globally in `next.config.ts` so browser violation reports can be observed in staging before tightening to an enforcing `Content-Security-Policy`.
