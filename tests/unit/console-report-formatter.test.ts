import { describe, expect, it } from 'vitest';
import { ConsoleReportFormatter } from '../../src/reporting/console-report-formatter.js';
import type { QueryBudget } from '../../src/core/models/query-budget.js';
import type { QueryBudgetResult } from '../../src/core/models/query-budget-result.js';
import type { QueryGroup, QueryMetrics } from '../../src/core/models/query-metrics.js';

const formatter = new ConsoleReportFormatter();

function createGroup(overrides: Partial<QueryGroup> = {}): QueryGroup {
  return {
    fingerprint: overrides.fingerprint ?? 'fingerprint',
    normalizedSql: overrides.normalizedSql ?? 'SELECT * FROM "Author" WHERE id = $1',
    executionCount: overrides.executionCount ?? 2,
    distinctParameterSetCount: overrides.distinctParameterSetCount ?? 2,
    parametersAvailable: overrides.parametersAvailable ?? true,
    sampleParameters: overrides.sampleParameters ?? [1],
    totalDurationMs: overrides.totalDurationMs ?? 4,
    maximumDurationMs: overrides.maximumDurationMs ?? 3,
  };
}

function createResult(
  metrics: Partial<QueryMetrics> = {},
  budget: QueryBudget = {},
  passed = true,
): QueryBudgetResult {
  return {
    passed,
    budget,
    metrics: {
      queryCount: 0,
      exactDuplicateCount: 0,
      exactDuplicateGroupCount: 0,
      repeatedPatternCount: 0,
      repeatedPatternExecutionCount: 0,
      slowQueryCount: 0,
      totalDurationMs: 0,
      maximumDurationMs: 0,
      unattributedQueryCount: 0,
      degradedAttributionCount: 0,
      parametersAvailable: true,
      exactDuplicateGroups: [],
      repeatedPatternGroups: [],
      ...metrics,
    },
    violations: [],
    queries: [],
  };
}

describe('ConsoleReportFormatter', () => {
  // El encabezado antes decía siempre "exceeded", incluso en un reporte aprobado.
  it('picks the header from passed', () => {
    expect(formatter.format(createResult({}, {}, true))).toContain(
      'Database query budget met',
    );
    expect(formatter.format(createResult({}, {}, false))).toContain(
      'Database query budget exceeded',
    );
  });

  it('shows the scope label when the budget has one', () => {
    const report = formatter.format(createResult({}, { scopeLabel: 'GET /authors' }));

    expect(report).toContain('Scope: GET /authors');
  });

  // Patrones repetidos y duplicados exactos son problemas distintos: arreglar uno no
  // dice nada del otro, así que el reporte tiene que mostrar ambas secciones.
  it('shows repeated patterns and exact duplicates together', () => {
    const report = formatter.format(
      createResult({
        repeatedPatternGroups: [
          createGroup({ normalizedSql: 'SELECT * FROM "Post" WHERE "authorId" = $1' }),
        ],
        exactDuplicateGroups: [
          createGroup({ normalizedSql: 'SELECT * FROM "Author" WHERE id = $1' }),
        ],
      }),
    );

    expect(report).toContain('Possible N+1 query pattern');
    expect(report).toContain('SELECT * FROM "Post" WHERE "authorId" = $1');
    expect(report).toContain('Repeated exact query');
    expect(report).toContain('SELECT * FROM "Author" WHERE id = $1');
  });

  it('caps each section at three groups and counts the rest', () => {
    const report = formatter.format(
      createResult({
        repeatedPatternGroups: Array.from({ length: 5 }, (_, index) =>
          createGroup({ normalizedSql: `SELECT ${index}` }),
        ),
      }),
    );

    expect(report).toContain('SELECT 0');
    expect(report).toContain('SELECT 2');
    expect(report).not.toContain('SELECT 3');
    expect(report).toContain('... and 2 more groups');
  });

  it('uses the singular form for a single hidden group', () => {
    const report = formatter.format(
      createResult({
        exactDuplicateGroups: Array.from({ length: 4 }, (_, index) =>
          createGroup({ normalizedSql: `SELECT ${index}` }),
        ),
      }),
    );

    expect(report).toContain('... and 1 more group\n');
  });

  it('omits sections with no findings', () => {
    const report = formatter.format(createResult());

    expect(report).not.toContain('Possible N+1 query pattern');
    expect(report).not.toContain('Repeated exact query');
  });

  it('prints violation messages', () => {
    const result: QueryBudgetResult = {
      ...createResult({}, {}, false),
      violations: [
        { type: 'QUERY_COUNT_EXCEEDED', expected: 3, actual: 9, message: 'Query count\nActual: 9' },
      ],
    };

    expect(formatter.format(result)).toContain('Query count\nActual: 9');
  });

  describe('parameter details', () => {
    it('hides values and explains how to show them by default', () => {
      const report = formatter.format(
        createResult({ repeatedPatternGroups: [createGroup({ sampleParameters: ['secret'] })] }),
      );

      expect(report).not.toContain('secret');
      expect(report).toContain('Parameter values are hidden');
    });

    // La opción antes solo imprimía que no mostraba nada.
    it('shows real values when includeParameterDetails is on', () => {
      const report = formatter.format(
        createResult(
          { repeatedPatternGroups: [createGroup({ sampleParameters: ['author-42'] })] },
          { includeParameterDetails: true },
        ),
      );

      expect(report).toContain('First parameters: ["author-42"]');
      expect(report).not.toContain('Parameter values are hidden');
    });

    it('renders an empty parameter list as (none)', () => {
      const report = formatter.format(
        createResult(
          { repeatedPatternGroups: [createGroup({ sampleParameters: [] })] },
          { includeParameterDetails: true },
        ),
      );

      expect(report).toContain('First parameters: (none)');
    });

    it('does not blow up on circular parameters', () => {
      const circular: Record<string, unknown> = { id: 1 };
      circular.self = circular;

      const report = formatter.format(
        createResult(
          { repeatedPatternGroups: [createGroup({ sampleParameters: [circular] })] },
          { includeParameterDetails: true },
        ),
      );

      expect(report).toContain('"__type":"circular"');
    });
  });

  describe('uncertainty notes', () => {
    it('says parameter sets are unknown when parameters were not readable', () => {
      const report = formatter.format(
        createResult({
          parametersAvailable: false,
          repeatedPatternGroups: [createGroup({ parametersAvailable: false })],
        }),
      );

      expect(report).toContain('Distinct parameter sets: unknown');
      expect(report).toContain('some queries arrived without readable parameters');
    });

    it('warns about queries that could not be attributed', () => {
      const report = formatter.format(createResult({ unattributedQueryCount: 2 }));

      expect(report).toContain('Note: 2 queries could not be attributed to this scope');
    });

    it('warns about operation-level granularity', () => {
      const report = formatter.format(createResult({ degradedAttributionCount: 1 }));

      expect(report).toContain('Note: 1 operation recorded at operation level');
    });

    it('stays quiet when attribution was clean', () => {
      const report = formatter.format(createResult());

      expect(report).not.toContain('could not be attributed');
      expect(report).not.toContain('operation level');
      expect(report).not.toContain('without readable parameters');
    });
  });

  it('truncates very long SQL', () => {
    const longSql = `SELECT ${'x'.repeat(500)}`;

    const report = formatter.format(
      createResult({ repeatedPatternGroups: [createGroup({ normalizedSql: longSql })] }),
    );

    expect(report).toContain('...');
    expect(report).not.toContain(longSql);
  });
});
