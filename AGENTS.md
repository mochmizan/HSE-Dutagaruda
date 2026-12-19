# HSE Dutagaruda (`viaannn`)

HSE Inspection Platform monorepo (Hydrant, APAR, P3K, Safety Patrol, Peta Proyek).

## Layout

- `packages/shared` (`@viaannn/shared`): DTOs, status calculators, dates, P3K catalog.
- `apps/api` (`@viaannn/api`): Hono + Drizzle (Postgres 17) + Better Auth + Garage S3.
- `apps/web` (`@viaannn/web`): Vite + React + TypeScript + Tailwind v4 SPA.
- `infra/`: Docker Compose (`docker-compose.yml`, `docker-compose.vps.yml`, `docker-compose.prod.yml`), Caddy, Dockerfile.

## Commands

- `bun run build`: builds `@viaannn/shared` -> `@viaannn/api` -> `@viaannn/web`. Do not rename `@viaannn/web`.
- `bun run typecheck`: typechecks shared and api.
- `bun run test`: runs the unit test suite.
- `bun run doctor`: pre-flight checks.
- Live API gate: `docker compose -f infra/docker-compose.yml exec -T -e CHECK_BASE=http://caddy:80 api bun run src/check.ts`

## Rules

- TypeScript strict, zero-error builds.
- User-facing UI uses Indonesian K3 labels, `tabular-nums` on numbers/dates, dark mode everywhere, and `Esc` + backdrop close on modals.
- Chain all Hono route registrations (`.get(...).post(...).route(...)`) so `AppType` stays typed.
- Scope all API handlers with `requireSession` + `companyId(c)` (only `GET /api/projects/aktif` runs without active org).
- Reports are final on save (no approval workflow).
