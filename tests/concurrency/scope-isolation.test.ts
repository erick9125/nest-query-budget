import { describe, expect, it } from 'vitest';
import { QueryBudgetContext } from '../../src/context/query-budget-context.js';
import { createRecordedQuery } from '../fixtures/recorded-query.js';

describe('concurrency isolation', () => {
  it('does not mix queries across concurrent scopes', async () => {
    const context = new QueryBudgetContext();

    const results = await Promise.all(
      Array.from({ length: 20 }, (_, index) =>
        context.run(async () => {
          context.record(createRecordedQuery({ sql: `Q-${index}` }));
          await Promise.all([
            Promise.resolve().then(() =>
              context.record(createRecordedQuery({ sql: `Q-${index}-A` })),
            ),
            Promise.resolve().then(() =>
              context.record(createRecordedQuery({ sql: `Q-${index}-B` })),
            ),
          ]);
          return context.snapshot().map((query) => query.sql);
        }),
      ),
    );

    for (const [index, sqls] of results.entries()) {
      expect(sqls).toEqual([`Q-${index}`, `Q-${index}-A`, `Q-${index}-B`]);
    }
  });

  it('keeps consecutive tests isolated', async () => {
    const context = new QueryBudgetContext();

    await context.run(async () => {
      context.record(createRecordedQuery({ sql: 'ONE' }));
    });

    await context.run(async () => {
      expect(context.snapshot()).toEqual([]);
      context.record(createRecordedQuery({ sql: 'TWO' }));
      expect(context.snapshot().map((query) => query.sql)).toEqual(['TWO']);
    });
  });
});
