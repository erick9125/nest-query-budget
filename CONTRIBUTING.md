# Contributing

Thanks for contributing to Nest Query Budget.

## Development setup

1. Use Node.js 20+.
2. Install dependencies with `npm install`.
3. Run `npm run check`. It needs no Docker.
4. Install Docker only for the integration tests (`npm run check:full`).

## Scripts

- `npm run check` — lint, typecheck, unit tests, build, package verification
- `npm run check:full` — the same plus the integration tests (needs Docker)
- `npm run test` — unit, concurrency, and integration tests
- `npm run test:unit` — unit and concurrency tests, no Docker
- `npm run test:integration` — Prisma + PostgreSQL tests via Testcontainers
- `npm run lint` — ESLint
- `npm run typecheck` — TypeScript without emit
- `npm run build` — compile `src/` to `dist/esm` and `dist/cjs`
- `npm run verify:package` — install-free check that the built package can be
  consumed from CommonJS and ESM, and that the root pulls no `@nestjs` modules
  (run it after `build`)

## Guidelines

- Prefer small, focused pull requests.
- Add tests for behavior changes.
- Keep the public API stable and documented.
- Do not log raw query parameters in default reports.
- Reject nested scopes until a deliberate nesting policy exists.
- Say “possible N+1”, never “N+1 confirmed”.

## Commit style

Use clear, imperative messages focused on why the change exists.
