# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

PaletTop is a tournament management app for the French game "Palet". It is a monorepo with two independent projects:
- `frontend/` — Angular 21 SPA
- `backend/` — NestJS REST API

## Commands

### Backend (`cd backend`)
```bash
npm run start:dev          # Dev mode with migrations (standard)
npm run start:devDb        # Dev mode with schema sync+reset (APP_ENV=dev-bdd)
npm run build              # Compile TypeScript
npm run lint               # ESLint
npm test                   # Vitest
npm run migration:generate # Generate migration from entity diff
npm run migration:run      # Apply pending migrations
npm run migration:revert   # Revert last migration
```

### Frontend (`cd frontend`)
```bash
npm start                  # Dev server on port 4200
npm run build              # Production build
npm test                   # Run tests with Vitest
```

### Full stack via Docker
```bash
docker compose up --build        # From the repo root: PostgreSQL + backend + frontend
```

## Architecture

### Backend
- **NestJS** with TypeORM + PostgreSQL (port 3000)
- Entities live in `src/entities/` and are auto-discovered via glob
- Business logic organized in `src/modules/`: `tournaments`, `training`, `realtime`,
  `super-admin`, `cleanup`, `health`, `app-settings`
- App settings (`src/modules/app-settings/`): key/value settings typed in
  `app-setting.definitions.ts` (scope, default, env vars, validation), stored in `app_setting` and
  editable by the super-admin; env vars only initialise them (e.g. cleanup and training jobs, score
  calculations offered per competition mode)
- Tournament modes (standard, up-down, championship) are strategies in
  `src/modules/tournaments/strategies/` (see the READMEs there)
- DB config in `src/database/typeorm.config.ts` with two modes:
  - **Normal**: migrations run automatically, no schema sync
  - **dev-bdd** (`APP_ENV=dev-bdd`): drops and recreates schema on startup (for rapid iteration — do not use against data you want to keep)
- Logs (`src/modules/logging/`): `JsonLogger` writes one line per event on stdout (`LOG_LEVEL`,
  `LOG_FORMAT_JSON`), `AccessLogMiddleware` logs every HTTP request (it must stay a middleware:
  interceptors miss the 429 and the guard rejections). Auth checks call `setRequestRole(role, code)`
  so the access line carries who called. Never `console.*`, never a body, password or code in a log
- Migration files go in `src/database/migrations/`
- Env vars: copy `backend/.env.example` to `backend/.env`

### Frontend
- **Angular 21** standalone components (no NgModules)
- **NgRx** for global state, one slice per feature under `src/app/store/` — notably:
  - `appConfig` — theme, notifications, localStorage cache
  - `tournament` — current tournament data and API call state
  - `training` — training group, session, rounds, leaderboard and participant view
  - `appSettings` — public app settings (loaded at startup) and, for the super-admin, every setting
  - `realtime` — websocket connection and broadcast actions (tournament and training streams are kept separate: they share event names with different payloads)
- Store structure: `src/app/store/{feature}/{feature}.actions/reducer/effects/selectors.ts`
- Effects call services (`src/app/services/`) which hit the backend API
- Routes defined in `src/app/app-routes.ts`, grouped by universe:
  - `/` — home page (create/join a tournament or a training); `/accueil`, its former address,
    redirects to it
  - Tournament: `/admin/tournament-creation`, `/admin/tournament[/:tournamentCode]`,
    `/player/tournament[/:tournamentCode/:teamCode]`, `/spectateur[/:tournamentCode]`
  - Training: `/admin/training-creation`, `/admin/training[/:trainingCode]`,
    `/admin/training/:trainingCode/session-creation`,
    `/admin/training/:trainingCode/session/:sessionCode`, `/admin/training/:trainingCode/stats/:memberId`,
    `/player/training[/:clubCode/:memberCode]`,
    `/player/training/:clubCode/:memberCode/session/:sessionCode`,
    `/player/training/:clubCode/:memberCode/stats`, `/spectateur/training[/:sessionCode]`
    (declared before the tournament routes, so that `/spectateur/:tournamentCode` does not catch it)
  - `/friendly-match`, `/super-admin`
- Only page components read the store and dispatch actions; sub-components communicate through `input()`/`output()`
- Shared UI components in `src/app/shared/`; modals in `src/app/modales/`
- Environment config in `src/environments/environment.base.ts` (extended by dev/prod)
- The home page (`/`) is prerendered at build time for search engines (`app-routes.server.ts`);
  every other route is served from `index.csr.html`. NgRx effects and the service worker are only
  provided in the browser (`browserConfig`), so dispatching needs no check. Do not add `typeof
  window` checks: reach browser APIs from an effect or `afterNextRender`; the one check in `app.ts`
  covers the rest of the startup
- The saved theme is applied by an inline script of `index.html`, before the first paint. Keep
  `inlineCritical` off in `angular.json`: the inlined CSS of the prerendered page drops the light
  theme rules, and the page would show up dark before switching
- UI uses Angular Material; locale is set to `fr-FR`
- Icons: add every new icon name to both `icon_names` lists of `index.html`, in alphabetical order
