import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { QueryBudgetContext } from '../../src/context/query-budget-context.js';
import { expectQueryBudget } from '../../src/testing/expect-query-budget.js';
import { measureQueryBudget } from '../../src/testing/measure-query-budget.js';
import { QueryBudgetExceededError } from '../../src/testing/query-budget-exceeded.error.js';
import { QueryBudgetRunner } from '../../src/testing/query-budget-runner.js';
import {
  seedAuthorsAndPosts,
  startPostgresFixture,
  stopPostgresFixture,
  type IntegrationPrismaClient,
} from '../fixtures/postgres.js';

describe('Prisma PostgreSQL integration', () => {
  let prisma: IntegrationPrismaClient;
  let context: QueryBudgetContext;
  let runner: QueryBudgetRunner;

  beforeAll(async () => {
    const fixture = await startPostgresFixture();
    prisma = fixture.prisma;
    context = fixture.context;
    runner = new QueryBudgetRunner(context);
    await seedAuthorsAndPosts(prisma);
  }, 180_000);

  afterAll(async () => {
    await stopPostgresFixture();
  });

  it('captures real Prisma query events inside a scope', async () => {
    const result = await measureQueryBudget(async () => prisma.post.findMany(), {}, runner);

    expect(result.metrics.queryCount).toBeGreaterThan(0);
    expect(result.queries[0]?.source).toBe('prisma');
    expect(result.queries[0]?.sql.toLowerCase()).toContain('post');
    expect(result.queries[0]?.durationMs).toBeGreaterThanOrEqual(0);
    expect(result.queries[0]?.target).toBeTruthy();
  });

  it('ignores queries executed outside the measurement scope', async () => {
    await prisma.author.count();

    const result = await measureQueryBudget(async () => prisma.post.count(), {}, runner);

    expect(result.metrics.queryCount).toBe(1);
  });

  it('detects repeated author lookups from an N+1 style flow', async () => {
    await expect(
      expectQueryBudget(
        {
          maxQueries: 3,
          maxRepeatedPatterns: 1,
          scopeLabel: 'GET /posts/problematic',
        },
        runner,
      ).run(async () => {
        const posts = await prisma.post.findMany();
        for (const post of posts) {
          await prisma.author.findUnique({
            where: { id: post.authorId },
          });
        }
      }),
    ).rejects.toBeInstanceOf(QueryBudgetExceededError);
  });

  it('keeps an optimized include query within budget', async () => {
    await expectQueryBudget(
      {
        maxQueries: 3,
        maxExactDuplicates: 0,
        scopeLabel: 'GET /posts/optimized',
      },
      runner,
    ).run(async () => {
      await prisma.post.findMany({
        include: {
          author: true,
        },
      });
    });
  });

  it('isolates concurrent Prisma measurements', async () => {
    const [first, second] = await Promise.all([
      measureQueryBudget(async () => prisma.author.findMany(), {}, runner),
      measureQueryBudget(async () => prisma.post.findMany(), {}, runner),
    ]);

    expect(first.metrics.queryCount).toBeGreaterThan(0);
    expect(second.metrics.queryCount).toBeGreaterThan(0);
    expect(first.queries.every((query) => query.sql.toLowerCase().includes('author'))).toBe(true);
    expect(second.queries.every((query) => query.sql.toLowerCase().includes('post'))).toBe(true);
  });

  // La atribución nunca adivina: o sabe de qué scope viene la query, o lo dice.
  it('attributes concurrent scopes without losing queries', async () => {
    const [first, second] = await Promise.all([
      measureQueryBudget(async () => prisma.author.findMany(), {}, runner),
      measureQueryBudget(async () => prisma.post.findMany(), {}, runner),
    ]);

    for (const result of [first, second]) {
      expect(result.metrics.unattributedQueryCount).toBe(0);

      // Cuando la ventana de correlación fue ambigua se registra la operación, no
      // su SQL. Eso se declara en las métricas, no se disfraza de medición exacta.
      const degraded = result.queries.filter((query) => query.target === 'prisma:extension');
      expect(degraded).toHaveLength(result.metrics.degradedAttributionCount);
      expect(degraded.every((query) => query.sql.startsWith('prisma.'))).toBe(true);
    }
  });

  it('records raw SQL with exact attribution when scopes run sequentially', async () => {
    const result = await measureQueryBudget(async () => prisma.author.findMany(), {}, runner);

    expect(result.metrics.unattributedQueryCount).toBe(0);
    expect(result.metrics.degradedAttributionCount).toBe(0);
    expect(result.metrics.parametersAvailable).toBe(true);
    expect(result.queries.every((query) => query.sql.toLowerCase().includes('select'))).toBe(true);
  });
});
