export type QueryBudgetViolationType =
  | 'QUERY_COUNT_EXCEEDED'
  | 'EXACT_DUPLICATES_EXCEEDED'
  | 'REPEATED_PATTERNS_EXCEEDED'
  | 'SLOW_QUERIES_EXCEEDED'
  | 'TOTAL_DURATION_EXCEEDED'
  | 'SINGLE_QUERY_DURATION_EXCEEDED'
  | 'UNATTRIBUTED_QUERIES';

export interface QueryViolation {
  readonly type: QueryBudgetViolationType;
  readonly expected: number;
  readonly actual: number;
  readonly message: string;
}
