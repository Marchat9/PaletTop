# PaletTop — Backend

NestJS REST + WebSocket API for **PaletTop**, a tournament management app for the French game
*Palet*. Handles tournament configuration, team registration, pool/bracket generation, live
scoring, and ranking — backed by PostgreSQL via TypeORM.

For the frontend client, see [`../frontend`](../frontend). For the full project overview, see the
[root README](../README.md).

## Tech stack

- [NestJS](https://nestjs.com/) 11 (Express platform)
- [TypeORM](https://typeorm.io/) + PostgreSQL
- [Socket.IO](https://socket.io/) for real-time updates (`realtime.gateway.ts`)
- `class-validator` / `class-transformer` for request validation

## Prerequisites

- Node.js `20.19+` or `22.12+`
- PostgreSQL `16` (or use the root [`docker-compose.yml`](../docker-compose.yml), which provisions
  one automatically)

## Getting started

```bash
npm install
cp .env.example .env   # adjust DB_* values if not using the defaults below
```

`.env` reference (see [`.env.example`](.env.example)):

| Variable      | Default     | Description                                              |
| ------------- | ----------- | ---------------------------------------------------------- |
| `PORT`        | `3000`      | HTTP port the API listens on                              |
| `DB_HOST`     | `localhost` | PostgreSQL host                                            |
| `DB_PORT`     | `5432`      | PostgreSQL port                                            |
| `DB_USER`     | `postgres`  | PostgreSQL user                                            |
| `DB_PASSWORD` | `postgres`  | PostgreSQL password                                        |
| `DB_NAME`     | `palet`     | PostgreSQL database name                                  |
| `APP_ENV`     | *(unset)*   | Set to `dev-bdd` to drop & resync the schema on every boot instead of running migrations (see below) |

`.env.example` also lists optional settings, with their defaults: automatic cleanup of old
tournaments (`CLEANUP_*`), automatic closing of idle training sessions (`TRAINING_AUTOCLOSE_*`),
weekly deletion of closed training sessions left empty (`TRAINING_CLEANUP_*`), and the
super-admin login (`SUPER_ADMIN_*`). `SUPER_ADMIN_PASSWORD_HASH` (generated with
`npm run hash-password`) and `PASSWORD_PEPPER` are required when `NODE_ENV=production`.

### Running

```bash
npm run start:dev     # watch mode, runs pending migrations on boot
npm run start:devDb   # watch mode, drops & resyncs the schema from entities on every boot
```

Use `start:devDb` only for early local iteration when you don't care about existing data — it
runs with `synchronize: true` and `dropSchema: true` (see `src/database/typeorm.config.ts`). Use
`start:dev` (migrations) everywhere else, including anything resembling shared or persistent data.

The API listens on `http://localhost:3000` by default.

### Database migrations

```bash
npm run migration:generate   # generate a migration from the current entity diff
npm run migration:create     # scaffold an empty migration file
npm run migration:run        # apply pending migrations
npm run migration:revert     # revert the last migration
```

Migrations live in `src/database/migrations/`.

## Building

```bash
npm run build     # compiles to dist/
npm run start     # runs the compiled build (dist/main.js)
```

## Deploying

The simplest path is the root [`docker-compose.yml`](../docker-compose.yml), which builds this
service's `Dockerfile`, provisions a PostgreSQL container, and wires the two together:

```bash
docker compose up --build
```

This is a **development-oriented** compose file (bind-mounted source, `npm run start:dev`,
throwaway default DB credentials) — it is not hardened for exposing a production deployment
directly to the internet. Set real secrets, put it behind a reverse proxy/TLS, etc.

`Dockerfile` is multi-stage: `docker-compose.yml` builds the `dev` target above, but there's also
a `production` target (`npm ci --omit=dev` + `node dist/main.js`, no dev dependencies or
TypeScript source in the final image).
[`docker-check.yml`](../.github/workflows/docker-check.yml) validates it still builds on every PR,
and [`docker-release.yml`](../.github/workflows/docker-release.yml) builds **and publishes** it to
GitHub Container Registry as `ghcr.io/<owner>/<repo>-backend:<version>` (plus a `latest` tag)
whenever a `vX.Y.Z` release is published or promoted from a pre-release. On a pre-release,
[`docker-prerelease.yml`](../.github/workflows/docker-prerelease.yml) publishes the `candidate` tag instead.
Build it yourself with `docker build --target production .`.

To run that published image against a fresh PostgreSQL instance without building anything
locally, use the root [`docker-compose-prod.yml`](../docker-compose-prod.yml). It reads
`DB_NAME`, `DB_USER`, `DB_PASSWORD`, `SUPER_ADMIN_PASSWORD_HASH` (in single quotes: it contains
`$`), `PASSWORD_PEPPER` and `API_BASE_URL` from `.env`, and optionally `TELEGRAM_BOT_TOKEN` and
`TELEGRAM_CHAT_ID` (Telegram notifications, off unless both are set):

```bash
docker compose -f docker-compose-prod.yml up -d
```

Pending migrations run automatically on boot (`migrationsRun` in `src/database/typeorm.config.ts`)
— there's no separate migration step to run, and the production image doesn't ship the TypeScript
source `npm run migration:run` needs anyway. The compose file uses the `latest` images; edit the
`image:` tags to pin a release.

## Testing

```bash
npm run test       # Vitest, single run
npm run test:cov   # Vitest, with coverage
```

Tests are unit-level (no database required) and live alongside the code as `*.spec.ts` files. Runs
automatically in CI on every PR via [`tests.yml`](../.github/workflows/tests.yml).

## Linting & formatting

```bash
npm run lint          # ESLint
npm run lint:fix       # ESLint, auto-fixing what it can
npm run format         # Prettier, write mode
npm run format:check   # Prettier, check-only (used in CI-style checks)
```

## Architecture

- Entities live in `src/entities/` and are auto-discovered via glob (see
  `src/database/typeorm.config.ts`).
- Business logic is organized in `src/modules/`:
  - `tournaments` — teams, pools, matches, sessions, ranking, scoring
  - `training` — training groups, sessions, rounds, leaderboard (own WebSocket gateway)
  - `realtime` — tournament WebSocket gateway
  - `super-admin` — global admin endpoints (tournaments, trainings, clubs)
  - `cleanup` — scheduled deletion of old tournaments and closing of idle training sessions
  - `health` — health check endpoint
- Tournament formats (standard, up-down, championship) are interchangeable strategies under
  `src/modules/tournaments/strategies/` — see the [README](src/modules/tournaments/strategies/README.md)
  there.
- `src/database/typeorm.config.ts` exposes two modes: normal (migrations, no sync) and `dev-bdd`
  (drop + resync from entities on every boot).

## Contributing

See the [root README](../README.md#contributing) for the full contribution workflow. Before
opening a pull request that touches this project:

```bash
npm run lint
npm run format:check
npm test
npm run build
```

## License

GPL-3.0-only — see [`../LICENSE`](../LICENSE).
