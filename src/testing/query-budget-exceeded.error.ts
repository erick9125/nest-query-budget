import type { QueryBudgetResult } from '../core/models/query-budget-result.js';
import { ConsoleReportFormatter } from '../reporting/console-report-formatter.js';

export class QueryBudgetExceededError extends Error {
  readonly result: QueryBudgetResult;

  constructor(result: QueryBudgetResult, formatter = new ConsoleReportFormatter()) {
    super(formatter.format(result));
    this.name = 'QueryBudgetExceededError';
    this.result = result;
  }
}
