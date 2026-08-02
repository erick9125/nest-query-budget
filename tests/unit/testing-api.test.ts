import { describe, expect, it } from 'vitest';
import { QueryBudgetContext } from '../../src/context/query-budget-context.js';
import { expectQueryBudget } from '../../src/testing/expect-query-budget.js';
import { measureQueryBudget } from '../../src/testing/measure-query-budget.js';
import { QueryBudgetExceededError } from '../../src/testing/query-budget-exceeded.error.js';
import { QueryBudgetRunner } from '../../src/testing/query-budget-runner.js';
import { createRecordedQuery } from '../fixtures/recorded-query.js';

describe('measureQueryBudget and expectQueryBudget', () => {
  it('measures without failing', async () => {
    const context = new QueryBudgetContext();
    const runner = new QueryBudgetRunner(context);

    const result = await measureQueryBudget(
      async () => {
        context.record(createRecordedQuery({ sql: 'SELECT 1' }));
        return 'ok';
      },
      {},
      runner,
    );

    expect(result.value).toBe('ok');
    expect(result.metrics.queryCount).toBe(1);
    expect(result.passed).toBe(true);
  });

  it('throws a clear budget error when limits are exceeded', async () => {
    const context = new QueryBudgetContext();
    const runner = new QueryBudgetRunner(context);

    await expect(
      expectQueryBudget({ maxQueries: 0, scopeLabel: 'service.findAll' }, runner).run(async () => {
        context.record(createRecordedQuery({ sql: 'SELECT 1' }));
      }),
    ).rejects.toBeInstanceOf(QueryBudgetExceededError);

    try {
      await expectQueryBudget({ maxQueries: 0, scopeLabel: 'service.findAll' }, runner).run(
        async () => {
          context.record(createRecordedQuery({ sql: 'SELECT 1' }));
        },
      );
    } catch (error) {
      expect(error).toBeInstanceOf(QueryBudgetExceededError);
      const message = (error as Error).message;
      expect(message).toContain('Database query budget exceeded');
      expect(message).toContain('Scope: service.findAll');
      expect(message).toContain('Query count');
      expect(message).toContain('Expected: <= 0');
      expect(message).toContain('Actual:   1');
    }
  });

  it('preserves the original exception and skips budget evaluation', async () => {
    const context = new QueryBudgetContext();
    const runner = new QueryBudgetRunner(context);

    await expect(
      expectQueryBudget({ maxQueries: 0 }, runner).run(async () => {
        context.record(createRecordedQuery({ sql: 'SELECT 1' }));
        throw new Error('Business operation failed');
      }),
    ).rejects.toThrow('Business operation failed');

    await context.run(async () => {
      expect(context.snapshot()).toEqual([]);
    });
  });
});
