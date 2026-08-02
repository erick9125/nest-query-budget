import type { QueryBudget } from '../core/models/query-budget.js';
import type { QueryBudgetResult } from '../core/models/query-budget-result.js';
import { QueryBudgetExceededError } from './query-budget-exceeded.error.js';
import { defaultQueryBudgetRunner, type QueryBudgetRunner } from './query-budget-runner.js';

export interface ExpectQueryBudgetHandle {
  run<T>(callback: () => Promise<T> | T): Promise<T>;
  measure<T>(callback: () => Promise<T> | T): Promise<{ value: T; result: QueryBudgetResult }>;
}

export function expectQueryBudget(
  budget: QueryBudget,
  runner: QueryBudgetRunner = defaultQueryBudgetRunner,
): ExpectQueryBudgetHandle {
  return {
    async run<T>(callback: () => Promise<T> | T): Promise<T> {
      const { value, result } = await runner.measure(budget, callback);
      if (!result.passed) {
        throw new QueryBudgetExceededError(result);
      }
      return value;
    },
    async measure<T>(
      callback: () => Promise<T> | T,
    ): Promise<{ value: T; result: QueryBudgetResult }> {
      return runner.measure(budget, callback);
    },
  };
}
