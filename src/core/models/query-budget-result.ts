import type { QueryBudget } from './query-budget.js';
import type { QueryMetrics } from './query-metrics.js';
import type { QueryViolation } from './query-violation.js';
import type { RecordedQuery } from './recorded-query.js';

export interface QueryBudgetResult {
  readonly passed: boolean;
  readonly budget: QueryBudget;
  readonly metrics: QueryMetrics;
  readonly violations: readonly QueryViolation[];
  readonly queries: readonly RecordedQuery[];
}
