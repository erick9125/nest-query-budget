import { describe, expect, it } from 'vitest';
import {
  NestedQueryBudgetScopeError,
  QueryBudgetContext,
} from '../../src/context/query-budget-context.js';
import { createRecordedQuery } from '../fixtures/recorded-query.js';

describe('QueryBudgetContext', () => {
  it('records queries inside an active scope', async () => {
    const context = new QueryBudgetContext();

    await context.run(async () => {
      context.record(createRecordedQuery({ sql: 'SELECT 1' }));
      expect(context.snapshot()).toHaveLength(1);
      expect(context.isActive()).toBe(true);
    });
  });

  it('ignores queries outside a scope', () => {
    const context = new QueryBudgetContext();
    context.record(createRecordedQuery({ sql: 'SELECT 1' }));
    expect(context.snapshot()).toEqual([]);
    expect(context.isActive()).toBe(false);
  });

  it('returns an immutable snapshot copy', async () => {
    const context = new QueryBudgetContext();

    await context.run(async () => {
      context.record(createRecordedQuery({ sql: 'SELECT 1' }));
      const snapshot = context.snapshot();
      (snapshot as unknown as unknown[]).push(createRecordedQuery({ sql: 'SELECT 2' }));
      expect(context.snapshot()).toHaveLength(1);
    });
  });

  it('supports await and Promise.all within a scope', async () => {
    const context = new QueryBudgetContext();

    await context.run(async () => {
      await Promise.all([
        Promise.resolve().then(() => context.record(createRecordedQuery({ sql: 'A' }))),
        Promise.resolve().then(() => context.record(createRecordedQuery({ sql: 'B' }))),
      ]);
      expect(context.snapshot()).toHaveLength(2);
    });
  });

  it('isolates concurrent scopes', async () => {
    const context = new QueryBudgetContext();

    const [first, second] = await Promise.all([
      context.run(async () => {
        context.record(createRecordedQuery({ sql: 'FIRST' }));
        await new Promise((resolve) => setTimeout(resolve, 20));
        return context.snapshot().map((query) => query.sql);
      }),
      context.run(async () => {
        context.record(createRecordedQuery({ sql: 'SECOND' }));
        await new Promise((resolve) => setTimeout(resolve, 5));
        return context.snapshot().map((query) => query.sql);
      }),
    ]);

    expect(first).toEqual(['FIRST']);
    expect(second).toEqual(['SECOND']);
  });

  it('cleans up after errors and does not contaminate the next run', async () => {
    const context = new QueryBudgetContext();

    await expect(
      context.run(async () => {
        context.record(createRecordedQuery({ sql: 'FAIL' }));
        throw new Error('boom');
      }),
    ).rejects.toThrow('boom');

    expect(context.isActive()).toBe(false);

    await context.run(async () => {
      expect(context.snapshot()).toEqual([]);
      context.record(createRecordedQuery({ sql: 'OK' }));
      expect(context.snapshot()).toHaveLength(1);
    });
  });

  it('rejects nested scopes', async () => {
    const context = new QueryBudgetContext();

    await expect(
      context.run(async () =>
        context.run(async () => {
          return undefined;
        }),
      ),
    ).rejects.toBeInstanceOf(NestedQueryBudgetScopeError);
  });
});
