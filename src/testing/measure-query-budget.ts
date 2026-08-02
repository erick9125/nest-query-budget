import type { QueryBudget } from '../core/models/query-budget.js';
import type { QueryBudgetResult } from '../core/models/query-budget-result.js';
import { defaultQueryBudgetRunner, type QueryBudgetRunner } from './query-budget-runner.js';

export async function measureQueryBudget<T>(
  callback: () => Promise<T> | T,
  budget: QueryBudget = {},
  runner: QueryBudgetRunner = defaultQueryBudgetRunner,
): Promise<QueryBudgetResult & { value: T }> {
  const { value, result } = await runner.measure(budget, callback);
  return {
    ...result,
    value,
  };
}
