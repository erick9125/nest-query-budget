import type { QueryViolation } from '../models/query-violation.js';

export class QueryBudgetViolationFactory {
  create(
    type: QueryViolation['type'],
    expected: number,
    actual: number,
    label: string,
  ): QueryViolation {
    return {
      type,
      expected,
      actual,
      message: `${label}\nExpected: <= ${expected}\nActual:   ${actual}`,
    };
  }

  createUnattributed(actual: number): QueryViolation {
    return {
      type: 'UNATTRIBUTED_QUERIES',
      expected: 0,
      actual,
      message: [
        'Unattributed queries',
        `${actual} quer${actual === 1 ? 'y was' : 'ies were'} observed while several measurement`,
        'scopes were active, so they could not be assigned to this one. Measure scopes',
        'sequentially, or set `allowUnattributedQueries: true` to accept the gap.',
      ].join('\n'),
    };
  }
}
