# MomHaven Engineering Guide

## Product Context
MomHaven is a mother-centred maternal and child health platform for Kenya. All data in this repository and environment is synthetic demonstration data only; never use, store, or process real patient data.

## Scope Boundaries (Do Not Build)
- AI features
- Partner sharing
- Offline sync
- External health-system integrations
- Administrator console
- Education module
- Clinical diagnosis or interpretation
- Automated thresholds or alerts
- Growth reference curves, centiles, or Z-scores
- System-generated clinical schedules

## Core Domain Rules
- **Provenance & verification:** Keep mother-reported vs clinic-recorded origin, entry author, and verification status separate on every clinical entry.
- **Clinic access control:** Clinic access requires both an approved mother–clinic relationship and an active, mother-issued whole-pregnancy or whole-child grant.
- **Append-only history:** Historical clinical records and audit logs are append-only; corrections must create linked entries rather than overwriting originals.
- **Privacy-safe messaging:** Use neutral, privacy-safe wording for errors, access denials, and notifications.

## Target Folder Layout
- `AGENTS.md` — Repository engineering guide and agent rules
- `prisma.config.ts` — Prisma configuration
- `prisma/` — Prisma schema, migrations, and seed files
- `prisma/sql/` — Raw PostgreSQL constraints, triggers, and SQL assets
- `src/generated/prisma/` — Generated Prisma client output
- `src/app/` — Next.js App Router pages, layouts, and API route handlers
- `src/components/` — Shared UI components
- `src/i18n/en.json` — Externalised user-facing UI strings
- `src/lib/` — Domain logic, validation schemas, auth/grant enforcement, and helpers
- `tests/` — Vitest test suites

## Code Quality Standards
- **Strict TypeScript:** Keep `"strict": true`. Never use `any`, `@ts-ignore`, disabled ESLint rules, skipped tests, or placeholder `TODO`s in finished code.
- **Boundary validation:** Validate all inputs at API and form boundaries with Zod.
- **API contract & caching:** Use the consistent JSON API envelope `{ data, error?: { code, message, fieldErrors? }, meta?: { cursor, total } }` and set `Cache-Control: no-store, private` on all authenticated and API routes.
- **Server & database enforcement:** Enforce roles, record grants, atomic transaction audit logging, linked corrections, and lifecycle boundaries on the server and in PostgreSQL constraints/triggers.
- **Internationalisation & accessibility:** Keep all user-facing UI strings externalised in `src/i18n/en.json` and target WCAG 2.2 AA accessibility.
- **Synthetic-mode safeguards:** Keep `SYNTHETIC_MODE=true` safeguards active, keep values in `.env.example` empty, and restrict seeding to minimal clinics and staff logins only.

## Agent Boundary
- File creation and file edits only.
- Never run shell commands, package installs, database migrations, seeding, Git commands, browser actions, or deployments.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
