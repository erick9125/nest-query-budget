import type { QueryBudgetResult } from '../models/query-budget-result.js';

export interface ReportFormatter {
  format(result: QueryBudgetResult): string;
}
