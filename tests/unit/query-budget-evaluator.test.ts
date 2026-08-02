import { describe, expect, it } from 'vitest';
import { QueryMetricsCalculator } from '../../src/core/analysis/query-metrics-calculator.js';
import { QueryBudgetEvaluator } from '../../src/core/budget/query-budget-evaluator.js';
import { ConsoleReportFormatter } from '../../src/reporting/console-report-formatter.js';
import { createRecordedQuery } from '../fixtures/recorded-query.js';

describe('QueryBudgetEvaluator', () => {
  const calculator = new QueryMetricsCalculator();
  const evaluator = new QueryBudgetEvaluator();

  it('passes when metrics stay within budget', () => {
    const queries = [createRecordedQuery({ sql: 'SELECT 1', durationMs: 5 })];
    const metrics = calculator.calculate(queries, { slowQueryThresholdMs: 50 });
    const result = evaluator.evaluate({ maxQueries: 2 }, metrics, queries);
    expect(result.passed).toBe(true);
    expect(result.violations).toHaveLength(0);
  });

  it('fails for query count, duplicates, patterns, slow queries and durations', () => {
    const queries = [
      createRecordedQuery({
        sql: 'SELECT * FROM "Author" WHERE id = $1',
        parameters: [1],
        durationMs: 120,
      }),
      createRecordedQuery({
        sql: 'SELECT * FROM "Author" WHERE id = $1',
        parameters: [2],
        durationMs: 130,
      }),
      createRecordedQuery({
        sql: 'SELECT * FROM "Author" WHERE id = $1',
        parameters: [2],
        durationMs: 10,
      }),
    ];

    const budget = {
      maxQueries: 1,
      maxExactDuplicates: 0,
      maxRepeatedPatterns: 0,
      maxSlowQueries: 0,
      maxTotalDurationMs: 100,
      maxSingleQueryDurationMs: 100,
      slowQueryThresholdMs: 50,
      repeatedPatternThreshold: 2,
      scopeLabel: 'GET /orders',
    };

    const metrics = calculator.calculate(queries, budget);
    const result = evaluator.evaluate(budget, metrics, queries);

    expect(result.passed).toBe(false);
    expect(result.violations.map((violation) => violation.type)).toEqual(
      expect.arrayContaining([
        'QUERY_COUNT_EXCEEDED',
        'EXACT_DUPLICATES_EXCEEDED',
        'REPEATED_PATTERNS_EXCEEDED',
        'SLOW_QUERIES_EXCEEDED',
        'TOTAL_DURATION_EXCEEDED',
        'SINGLE_QUERY_DURATION_EXCEEDED',
      ]),
    );

    const report = new ConsoleReportFormatter().format(result);
    expect(report).toContain('Database query budget exceeded');
    expect(report).toContain('Scope: GET /orders');
    expect(report).toContain('Possible N+1 query pattern');
    expect(report).toContain('Executions:');
    expect(report).toContain('Distinct parameter sets:');
    expect(report).not.toContain('N+1 confirmed');
  });

  it('allows partial budgets', () => {
    const queries = [
      createRecordedQuery({ sql: 'SELECT 1', durationMs: 1 }),
      createRecordedQuery({ sql: 'SELECT 1', durationMs: 1 }),
    ];
    const metrics = calculator.calculate(queries);
    const result = evaluator.evaluate({ maxQueries: 1 }, metrics, queries);
    expect(result.violations).toHaveLength(1);
    expect(result.violations[0]?.type).toBe('QUERY_COUNT_EXCEEDED');
  });
});
