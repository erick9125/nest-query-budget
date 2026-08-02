# Changelog

## 0.1.0

### Added

- AsyncLocalStorage-based query measurement scopes
- Prisma query event adapter and mapper
- Operation-window attribution: engine events are correlated with the Prisma
  operation that produced them, so a query is never assigned to a scope by guess
- Exact duplicate and repeated pattern detection
- Slow query and duration metrics
- Budget evaluator with actionable console reports
- `measureQueryBudget` and `expectQueryBudget` testing helpers
- Optional NestJS `QueryBudgetModule` / `QueryBudgetService`, exposed from the
  `/nest` subpath, with `forRoot()`, `forRootAsync()` and `enabled: false`
- Dual ESM + CommonJS build, so a default `nest new` (CommonJS + Jest) project
  can `require()` the package
- `includeParameterDetails` to opt into parameter values in reports, and
  `redactParameters` on the module to forbid it project-wide
- `allowUnattributedQueries` to accept measurement gaps when scopes overlap
- Unit, concurrency, and PostgreSQL Testcontainers integration tests
- Example NestJS + Prisma + PostgreSQL application

### Notes on measurement semantics

- Queries that cannot be attributed to a scope fail the budget by default: a
  measurement that missed queries must not report success.
- With overlapping Prisma operations, attribution degrades to operation-level
  granularity (`prisma.post.findMany` instead of raw SQL) and is reported in
  `degradedAttributionCount` rather than presented as an exact measurement.
- Group counts and execution counts are distinct metrics: `maxRepeatedPatterns`
  limits groups, `maxExactDuplicates` limits redundant executions.
- A query is slow at `durationMs >= slowQueryThresholdMs`.
- When Prisma reports no readable parameters, repeated-pattern groups are still
  reported and flagged as uncertain instead of being silently dropped.
