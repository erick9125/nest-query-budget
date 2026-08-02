import { setImmediate as yieldToEventLoop } from 'node:timers/promises';
import { QueryMetricsCalculator } from '../core/analysis/query-metrics-calculator.js';
import { QueryBudgetEvaluator } from '../core/budget/query-budget-evaluator.js';
import type { QueryBudget } from '../core/models/query-budget.js';
import type { QueryBudgetResult } from '../core/models/query-budget-result.js';
import {
  defaultQueryBudgetContext,
  type QueryBudgetContext,
} from '../context/query-budget-context.js';

export class QueryBudgetRunner {
  constructor(
    private readonly context: QueryBudgetContext = defaultQueryBudgetContext,
    private readonly calculator: QueryMetricsCalculator = new QueryMetricsCalculator(),
    private readonly evaluator: QueryBudgetEvaluator = new QueryBudgetEvaluator(),
  ) {}

  async measure<T>(
    budget: QueryBudget,
    callback: () => Promise<T> | T,
  ): Promise<{
    value: T;
    result: QueryBudgetResult;
  }> {
    return this.context.run(async () => {
      const value = await callback();

      // Los eventos del engine se emiten fuera del AsyncLocalStorage y pueden llegar
      // un tick después de que resuelva la operación. Cedemos el event loop dentro
      // del scope para que los rezagados aún cuenten.
      await yieldToEventLoop();

      const queries = this.context.snapshot();
      const metrics = this.calculator.calculate(queries, budget, {
        unattributedQueryCount: this.context.unattributedQueryCount(),
        degradedAttributionCount: this.context.degradedAttributionCount(),
      });
      const result = this.evaluator.evaluate(budget, metrics, queries);
      return { value, result };
    });
  }
}

export const defaultQueryBudgetRunner = new QueryBudgetRunner();
