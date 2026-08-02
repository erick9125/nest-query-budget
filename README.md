# Nest Query Budget

Define and enforce database query budgets in your NestJS tests.

Nest Query Budget captures Prisma queries inside isolated execution scopes
and helps detect excessive query counts, exact duplicates, repeated query
patterns, possible N+1 issues, slow queries, and database performance
regressions before production.

## The problem

ORM convenience can hide costly access patterns. An endpoint that looks fine
in local development may issue dozens of SQL statements under realistic data,
repeat the same query with different identifiers, or accumulate slow round
trips that only show up in production.

## What this library solves

Version `0.1.0` focuses on measurement and assertion for Prisma:

- Capture Prisma query events within an isolated scope
- Count queries
- Detect exact duplicates
- Detect repeated structural patterns (possible N+1)
- Identify slow queries
- Measure total and maximum duration
- Compare metrics against an optional budget
- Fail tests with an actionable report
- Measure without failing for diagnostics

## Installation

```bash
npm install --save-dev @erickmorales91/nest-query-budget
```

Peer dependencies (install in your app as needed):

- `@nestjs/common` / `@nestjs/core` `>=10` (optional unless you use the Nest module)
- `@prisma/client` `>=6`
- `reflect-metadata` `>=0.2`
- `rxjs` `>=7`

## Prisma setup

Enable query events and instrument the client:

```ts
import { PrismaClient } from '@prisma/client';
import { instrumentPrismaClient } from '@erickmorales91/nest-query-budget';

const prisma = instrumentPrismaClient(
  new PrismaClient({
    log: [
      {
        emit: 'event',
        level: 'query',
      },
    ],
  }),
);
```

`instrumentPrismaClient()` attaches Prisma query events and a client extension.
It returns the extended client — **use the returned value**, not the one you
passed in.

By default it records into the shared measurement context, which is the same
one `expectQueryBudget()`, `measureQueryBudget()` and `QueryBudgetModule` use.
Pass your own `QueryBudgetContext` only if you pass it to the module too;
otherwise the client records in one place and the service reads another.

### How queries are attributed

Prisma's engine emits query events outside the caller's `AsyncLocalStorage`, so
the library cannot simply read the current scope. It resolves the owner in three
steps, most exact first:

1. **Operation window.** Engine events arrive before the operation's promise
   resolves. While a single Prisma operation is in flight, that window
   identifies the owner exactly.
2. **Sole active scope.** For queries with no operation attached (raw SQL, or
   work behind an HTTP boundary) the library falls back to the only measurement
   scope that is open.
3. **No guessing.** With two or more scopes open at once, a query that cannot be
   placed is counted as *unattributed* in every one of them, and the client
   extension records the operation at operation-level granularity
   (`prisma.post.findMany` instead of raw SQL).

Unattributed queries fail the budget by default — a measurement that missed
queries must not report success. Set `allowUnattributedQueries: true` to accept
the gap, or measure your scopes sequentially to avoid it.

## Basic usage

```ts
import { expectQueryBudget } from '@erickmorales91/nest-query-budget';

await expectQueryBudget({
  maxQueries: 6,
  maxExactDuplicates: 0,
  maxRepeatedPatterns: 1,
  maxSlowQueries: 0,
  maxTotalDurationMs: 120,
  scopeLabel: 'GET /orders',
}).run(async () => {
  await request(app.getHttpServer()).get('/orders').expect(200);
});
```

The library does not depend on Supertest or HTTP. You can measure services,
use cases, jobs, and isolated Prisma calls:

```ts
await expectQueryBudget({ maxQueries: 3 }).run(() =>
  ordersService.findAllWithAuthors(),
);
```

## Measure without asserting

```ts
import { measureQueryBudget } from '@erickmorales91/nest-query-budget';

const result = await measureQueryBudget(async () => {
  await ordersService.findAll();
});

console.log(result.metrics);
```

## Metrics

`QueryMetrics` includes:

| Metric | Meaning |
| --- | --- |
| `queryCount` | Queries attributed to the scope |
| `exactDuplicateCount` | Redundant **executions** (group total minus one per group) |
| `exactDuplicateGroupCount` | Number of duplicated groups |
| `repeatedPatternCount` | Number of repeated-pattern **groups** |
| `repeatedPatternExecutionCount` | Executions falling inside those groups |
| `slowQueryCount` | Queries at or above `slowQueryThresholdMs` |
| `totalDurationMs` / `maximumDurationMs` | Sum and worst single query |
| `unattributedQueryCount` | Queries observed but not assignable to this scope |
| `degradedAttributionCount` | Operations recorded without their raw SQL |
| `parametersAvailable` | `false` if any query arrived without readable parameters |
| `exactDuplicateGroups` / `repeatedPatternGroups` | The grouped findings |

Counts of *groups* and counts of *executions* are deliberately separate:
`maxRepeatedPatterns` limits groups, `maxExactDuplicates` limits redundant
executions.

All budget fields are optional. Configure only the limits you care about.

A query is classified as slow at `durationMs >= slowQueryThresholdMs`: the
threshold is the point where a query is already too slow, not the point it must
pass.

## Exact duplicates vs repeated patterns

**Exact duplicate:** same normalized SQL and same parameters.

**Repeated pattern:** same normalized SQL with different parameter sets.
This may indicate a possible N+1, but it can also be intentional work.
Reports say `Possible N+1 query pattern`, never `N+1 confirmed`.

## Sensitive parameters

Parameters are used for fingerprints and metrics, but reports **never print
their values by default** — only counts:

```text
Distinct parameter sets: 10
```

Tokens, emails and business data end up in query parameters, and CI output is
usually more public than the database. Opt in per budget when you need the
values to debug:

```ts
await expectQueryBudget({
  maxQueries: 6,
  includeParameterDetails: true,
}).run(() => ordersService.findAll());
```

To make sure no test can ever leak them, set `redactParameters: true` on the
Nest module. It overrides `includeParameterDetails` — the project-wide setting
wins over any individual budget:

```ts
QueryBudgetModule.forRoot({ redactParameters: true });
```

When Prisma does not report readable parameters for a query, the library says
so instead of pretending the count is meaningful:

```text
Distinct parameter sets: unknown (Prisma did not report parameters for this query)
```

Such groups are still reported: an unverifiable N+1 that nobody sees reaches
production, while a false positive only costs a review.

## Example N+1 report

```text
Database query budget exceeded
Scope: GET /orders

Query count
Expected: <= 6
Actual:   17

Exact duplicates
Expected: <= 0
Actual:   4

Repeated query patterns
Expected: <= 1
Actual:   10

Total database time
Expected: <= 120
Actual:   184

Possible N+1 query pattern
SELECT "public"."Author".* FROM "public"."Author" WHERE "public"."Author"."id" = $1
Executions: 10
Distinct parameter sets: 10

Repeated exact query
SELECT "public"."Setting".* FROM "public"."Setting" WHERE "public"."Setting"."key" = $1
Executions: 4
Distinct parameter sets: 1

Parameter values are hidden. Set `includeParameterDetails: true` to show them
(they may contain tokens or personal data).
```

Both findings are always reported together: fixing the duplicates says nothing
about the N+1, and vice versa.

## NestJS integration

The Nest module lives in the `/nest` subpath, so importing the root never pulls
in `@nestjs/common`:

```ts
import { Module } from '@nestjs/common';
import { QueryBudgetModule } from '@erickmorales91/nest-query-budget/nest';

@Module({
  imports: [
    QueryBudgetModule.forRoot({
      slowQueryThresholdMs: 100,
      enabled: process.env.NODE_ENV === 'test',
    }),
  ],
})
export class AppModule {}
```

With `enabled: false` the service runs your callback untouched and never fails,
so you can leave the calls in place and only turn measurement on in tests.

`forRootAsync()` is available when the options come from config:

```ts
QueryBudgetModule.forRootAsync({
  inject: [ConfigService],
  useFactory: (config: ConfigService) => ({
    enabled: config.get('QUERY_BUDGET_ENABLED') === 'true',
  }),
});
```

Inject `QueryBudgetService` when you prefer DI over the standalone helpers:
`service.measure(callback, budget)` returns the result, `service.expect(budget,
callback)` throws `QueryBudgetExceededError` when the budget is exceeded.

## Compatibility

- Node.js `>=20`
- ESM **and** CommonJS (dual build; works with a default `nest new` + Jest setup)
- TypeScript, with types for both module formats
- Prisma Client query events
- NestJS optional module helpers

Validated integration tests use PostgreSQL `17` via Testcontainers.

## Limitations (0.1.0)

- Prisma only (no TypeORM / MikroORM / Drizzle yet)
- Nested measurement scopes are rejected
- SQL normalization is conservative (whitespace only)
- Duration budgets can vary with Docker, CI load, and cold starts
- No production monitoring, OpenTelemetry, baselines, or dashboards
- Repeated patterns are evidence, not confirmed N+1 detection
- Prisma may batch some `Promise.all(findUnique...)` calls; sequential
  lookups are a clearer N+1 demonstration
- Prisma query events lose `AsyncLocalStorage`. Overlapping operations degrade
  to operation-level granularity, and overlapping *scopes* produce unattributed
  queries that fail the budget. Measure scopes sequentially for exact SQL.

## Duration guidance

Count-based budgets can be strict. Time-based budgets should include
tolerance. Prisma durations reflect client send → database response time, not
only PostgreSQL executor time.

## Roadmap

- **0.2.0:** filters, migration exclusion, configurable redaction, JSON reports
- **0.3.0:** TypeORM adapter, optional Nest interceptor / decorator
- **0.4.0:** baselines and CI-oriented reporting
- **1.0.0:** stable API after real-world usage and broader adapter maturity

## Contributing

See [CONTRIBUTING.md](./CONTRIBUTING.md).

## Security

See [SECURITY.md](./SECURITY.md).

## License

MIT
