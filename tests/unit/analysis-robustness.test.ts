import { describe, expect, it } from 'vitest';
import {
  normalizeParameters,
  parameterSetKey,
} from '../../src/core/analysis/default-query-fingerprinter.js';
import { ExactDuplicateDetector } from '../../src/core/analysis/exact-duplicate-detector.js';
import { RepeatedPatternDetector } from '../../src/core/analysis/repeated-pattern-detector.js';
import { QueryMetricsCalculator } from '../../src/core/analysis/query-metrics-calculator.js';
import { createRecordedQuery } from '../fixtures/recorded-query.js';

/** Args al estilo Prisma: un objeto que se referencia a sí mismo. */
function createCircularParameter(): Record<string, unknown> {
  const node: Record<string, unknown> = { id: 1, name: 'root' };
  node.self = node;
  return node;
}

describe('normalizeParameters', () => {
  it('cuts circular references instead of overflowing the stack', () => {
    const normalized = normalizeParameters([createCircularParameter()]);

    expect(() => JSON.stringify(normalized)).not.toThrow();
    expect(normalized[0]).toMatchObject({ id: 1, name: 'root', self: { __type: 'circular' } });
  });

  it('cuts cycles without collapsing the same object repeated in sibling branches', () => {
    const shared = { id: 7 };

    const normalized = normalizeParameters([{ left: shared, right: shared }]);

    expect(normalized[0]).toEqual({ left: { id: 7 }, right: { id: 7 } });
  });

  it('encodes types JSON does not cover', () => {
    const normalized = normalizeParameters([
      10n,
      Symbol('token'),
      function namedFunction() {},
      new Date('2026-01-01T00:00:00.000Z'),
    ]);

    expect(normalized).toEqual([
      { __type: 'bigint', value: '10' },
      { __type: 'symbol', value: 'Symbol(token)' },
      { __type: 'function', name: 'namedFunction' },
      { __type: 'date', value: '2026-01-01T00:00:00.000Z' },
    ]);
  });

  it('sorts object keys so equal parameters share a key', () => {
    expect(parameterSetKey([{ a: 1, b: 2 }])).toBe(parameterSetKey([{ b: 2, a: 1 }]));
  });
});

describe('detectors with circular parameters', () => {
  it('groups them without throwing', () => {
    const queries = [
      createRecordedQuery({
        sql: 'SELECT * FROM "Author" WHERE id = $1',
        parameters: [createCircularParameter()],
      }),
      createRecordedQuery({
        sql: 'SELECT * FROM "Author" WHERE id = $1',
        parameters: [createCircularParameter()],
      }),
    ];

    const groups = new ExactDuplicateDetector().detect(queries);

    expect(groups).toHaveLength(1);
    expect(groups[0]?.executionCount).toBe(2);
  });
});

describe('RepeatedPatternDetector without readable parameters', () => {
  const detector = new RepeatedPatternDetector();

  // Sin parámetros no se puede distinguir un N+1 de una repetición idéntica. El
  // grupo se reporta marcado como incierto: callarlo dejaba pasar N+1 en silencio.
  it('reports the group marked as uncertain', () => {
    const groups = detector.detect([
      createRecordedQuery({
        sql: 'SELECT * FROM "Author" WHERE id = $1',
        parameters: [],
        parametersAvailable: false,
      }),
      createRecordedQuery({
        sql: 'SELECT * FROM "Author" WHERE id = $1',
        parameters: [],
        parametersAvailable: false,
      }),
    ]);

    expect(groups).toHaveLength(1);
    expect(groups[0]?.executionCount).toBe(2);
    expect(groups[0]?.parametersAvailable).toBe(false);
  });

  it('marks the whole group as uncertain when a single execution lacks parameters', () => {
    const groups = detector.detect([
      createRecordedQuery({ sql: 'SELECT * FROM "Author" WHERE id = $1', parameters: [1] }),
      createRecordedQuery({
        sql: 'SELECT * FROM "Author" WHERE id = $1',
        parameters: [],
        parametersAvailable: false,
      }),
    ]);

    expect(groups).toHaveLength(1);
    expect(groups[0]?.parametersAvailable).toBe(false);
  });

  it('still honours the threshold when parameters are missing', () => {
    const groups = detector.detect(
      [
        createRecordedQuery({
          sql: 'SELECT * FROM "Author" WHERE id = $1',
          parameters: [],
          parametersAvailable: false,
        }),
        createRecordedQuery({
          sql: 'SELECT * FROM "Author" WHERE id = $1',
          parameters: [],
          parametersAvailable: false,
        }),
      ],
      3,
    );

    expect(groups).toHaveLength(0);
  });
});

describe('ExactDuplicateDetector parameter sets', () => {
  // La huella exacta ya incluye los parámetros, así que el grupo tiene por
  // definición un único conjunto: se reporta 1 en vez de calcular un hash inútil.
  it('always reports a single distinct parameter set', () => {
    const groups = new ExactDuplicateDetector().detect([
      createRecordedQuery({ sql: 'SELECT * FROM "Author" WHERE id = $1', parameters: [{ a: 1 }] }),
      createRecordedQuery({ sql: 'SELECT * FROM "Author" WHERE id = $1', parameters: [{ a: 1 }] }),
      createRecordedQuery({ sql: 'SELECT * FROM "Author" WHERE id = $1', parameters: [{ a: 1 }] }),
    ]);

    expect(groups[0]?.distinctParameterSetCount).toBe(1);
  });
});

describe('QueryMetricsCalculator', () => {
  const calculator = new QueryMetricsCalculator();

  it('reports parametersAvailable false when any query lacks parameters', () => {
    const metrics = calculator.calculate([
      createRecordedQuery({ sql: 'SELECT 1' }),
      createRecordedQuery({ sql: 'SELECT 2', parametersAvailable: false }),
    ]);

    expect(metrics.parametersAvailable).toBe(false);
  });

  it('separates repeated pattern groups from their executions', () => {
    const metrics = calculator.calculate([
      createRecordedQuery({ sql: 'SELECT * FROM "Author" WHERE id = $1', parameters: [1] }),
      createRecordedQuery({ sql: 'SELECT * FROM "Author" WHERE id = $1', parameters: [2] }),
      createRecordedQuery({ sql: 'SELECT * FROM "Author" WHERE id = $1', parameters: [3] }),
    ]);

    expect(metrics.repeatedPatternCount).toBe(1);
    expect(metrics.repeatedPatternExecutionCount).toBe(3);
  });

  it('separates exact duplicate groups from redundant executions', () => {
    const metrics = calculator.calculate([
      createRecordedQuery({ sql: 'SELECT 1', parameters: [] }),
      createRecordedQuery({ sql: 'SELECT 1', parameters: [] }),
      createRecordedQuery({ sql: 'SELECT 2', parameters: [] }),
      createRecordedQuery({ sql: 'SELECT 2', parameters: [] }),
    ]);

    expect(metrics.exactDuplicateGroupCount).toBe(2);
    expect(metrics.exactDuplicateCount).toBe(2);
  });

  it('carries the attribution summary through', () => {
    const metrics = calculator.calculate([], {}, {
      unattributedQueryCount: 3,
      degradedAttributionCount: 2,
    });

    expect(metrics.unattributedQueryCount).toBe(3);
    expect(metrics.degradedAttributionCount).toBe(2);
  });

  it('handles many queries without overflowing the stack on maximumDurationMs', () => {
    // Por encima del límite del spread en V8: `Math.max(...durations)` reventaba aquí.
    const queries = Array.from({ length: 150_000 }, (_, index) =>
      createRecordedQuery({ sql: 'SELECT 1', durationMs: index % 7 }),
    );

    expect(() => calculator.calculate(queries)).not.toThrow();
  });
});
