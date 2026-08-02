import type { QueryBudget } from '../models/query-budget.js';
import type { QueryBudgetResult } from '../models/query-budget-result.js';
import type { QueryMetrics } from '../models/query-metrics.js';
import type { QueryBudgetViolationType, QueryViolation } from '../models/query-violation.js';
import type { RecordedQuery } from '../models/recorded-query.js';
import { QueryBudgetViolationFactory } from './query-budget-violation-factory.js';

interface BudgetCheck {
  readonly type: QueryBudgetViolationType;
  readonly label: string;
  readonly limitOf: (budget: QueryBudget) => number | undefined;
  readonly actualOf: (metrics: QueryMetrics) => number;
}

const CHECKS: readonly BudgetCheck[] = [
  {
    type: 'QUERY_COUNT_EXCEEDED',
    label: 'Query count',
    limitOf: (budget) => budget.maxQueries,
    actualOf: (metrics) => metrics.queryCount,
  },
  {
    type: 'EXACT_DUPLICATES_EXCEEDED',
    label: 'Exact duplicates',
    limitOf: (budget) => budget.maxExactDuplicates,
    actualOf: (metrics) => metrics.exactDuplicateCount,
  },
  {
    type: 'REPEATED_PATTERNS_EXCEEDED',
    label: 'Repeated query patterns',
    limitOf: (budget) => budget.maxRepeatedPatterns,
    actualOf: (metrics) => metrics.repeatedPatternCount,
  },
  {
    type: 'SLOW_QUERIES_EXCEEDED',
    label: 'Slow queries',
    limitOf: (budget) => budget.maxSlowQueries,
    actualOf: (metrics) => metrics.slowQueryCount,
  },
  {
    type: 'TOTAL_DURATION_EXCEEDED',
    label: 'Total database time',
    limitOf: (budget) => budget.maxTotalDurationMs,
    actualOf: (metrics) => metrics.totalDurationMs,
  },
  {
    type: 'SINGLE_QUERY_DURATION_EXCEEDED',
    label: 'Single query duration',
    limitOf: (budget) => budget.maxSingleQueryDurationMs,
    actualOf: (metrics) => metrics.maximumDurationMs,
  },
];

export class QueryBudgetEvaluator {
  constructor(private readonly violationFactory = new QueryBudgetViolationFactory()) {}

  evaluate(
    budget: QueryBudget,
    metrics: QueryMetrics,
    queries: readonly RecordedQuery[],
  ): QueryBudgetResult {
    const violations: QueryViolation[] = [];

    for (const check of CHECKS) {
      const limit = check.limitOf(budget);
      const actual = check.actualOf(metrics);
      if (limit !== undefined && actual > limit) {
        violations.push(this.violationFactory.create(check.type, limit, actual, check.label));
      }
    }

    // Una medición incompleta no puede declararse aprobada: el budget habría pasado
    // por no haber visto las queries, no por cumplirse.
    if (metrics.unattributedQueryCount > 0 && budget.allowUnattributedQueries !== true) {
      violations.push(this.violationFactory.createUnattributed(metrics.unattributedQueryCount));
    }

    return {
      passed: violations.length === 0,
      budget,
      metrics,
      violations,
      queries,
    };
  }
}
