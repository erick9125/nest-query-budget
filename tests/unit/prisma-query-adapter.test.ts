import { describe, expect, it } from 'vitest';
import { PrismaQueryEventMapper } from '../../src/adapters/prisma/prisma-query-event-mapper.js';
import { PrismaQueryAdapter } from '../../src/adapters/prisma/prisma-query-adapter.js';
import { QueryBudgetContext } from '../../src/context/query-budget-context.js';

describe('PrismaQueryEventMapper', () => {
  const mapper = new PrismaQueryEventMapper();

  it('maps SQL, parameters, duration and target', () => {
    const recorded = mapper.map({
      timestamp: new Date('2026-01-01T00:00:00.000Z'),
      query: 'SELECT 1',
      params: '[1,"a"]',
      duration: 12,
      target: 'quaint::connector::metrics',
    });

    expect(recorded).toEqual({
      sql: 'SELECT 1',
      parameters: [1, 'a'],
      durationMs: 12,
      source: 'prisma',
      target: 'quaint::connector::metrics',
      timestamp: new Date('2026-01-01T00:00:00.000Z'),
      parametersAvailable: true,
    });
  });

  it('tolerates unparseable parameters', () => {
    const recorded = mapper.map({
      timestamp: new Date('2026-01-01T00:00:00.000Z'),
      query: 'SELECT 1',
      params: 'not-json',
      duration: 3,
      target: 'client',
    });

    expect(recorded.parameters).toEqual([]);
    expect(recorded.parametersAvailable).toBe(false);
  });
});

describe('PrismaQueryAdapter', () => {
  it('records only while a scope is active', async () => {
    const context = new QueryBudgetContext();
    let listener: ((event: {
      timestamp: Date;
      query: string;
      params: string;
      duration: number;
      target: string;
    }) => void) | undefined;

    const client = {
      $on(_eventType: 'query', callback: typeof listener) {
        listener = callback;
      },
    };

    const adapter = new PrismaQueryAdapter(client, context);
    adapter.attach();

    listener?.({
      timestamp: new Date(),
      query: 'BEFORE',
      params: '[]',
      duration: 1,
      target: 't',
    });

    await context.run(async () => {
      listener?.({
        timestamp: new Date(),
        query: 'INSIDE',
        params: '[42]',
        duration: 5,
        target: 't',
      });
      expect(context.snapshot()).toHaveLength(1);
      expect(context.snapshot()[0]?.sql).toBe('INSIDE');
    });

    listener?.({
      timestamp: new Date(),
      query: 'AFTER',
      params: '[]',
      duration: 1,
      target: 't',
    });

    expect(context.snapshot()).toEqual([]);
  });

  it('does not throw when no scope is active', () => {
    const context = new QueryBudgetContext();
    let listener: ((event: {
      timestamp: Date;
      query: string;
      params: string;
      duration: number;
      target: string;
    }) => void) | undefined;

    const client = {
      $on(_eventType: 'query', callback: typeof listener) {
        listener = callback;
      },
    };

    new PrismaQueryAdapter(client, context).attach();
    expect(() =>
      listener?.({
        timestamp: new Date(),
        query: 'SELECT 1',
        params: '[]',
        duration: 1,
        target: 't',
      }),
    ).not.toThrow();
  });
});
