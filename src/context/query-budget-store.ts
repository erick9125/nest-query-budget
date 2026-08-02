import type { RecordedQuery } from '../core/models/recorded-query.js';

export interface QueryBudgetStore {
  readonly id: string;
  readonly queries: RecordedQuery[];
  /**
   * Queries observadas mientras varios scopes estaban activos y que no pudieron
   * atribuirse a uno concreto. Se reportan en vez de adivinar un dueño.
   */
  unattributedQueryCount: number;
  /**
   * Operaciones registradas con granularidad de operación (`prisma.model.op`) en
   * lugar del SQL real, porque su ventana de correlación fue ambigua.
   */
  degradedAttributionCount: number;
}
