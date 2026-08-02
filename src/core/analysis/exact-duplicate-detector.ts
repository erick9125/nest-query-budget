import type { QueryFingerprinter } from '../contracts/query-fingerprinter.js';
import type { QueryNormalizer } from '../contracts/query-normalizer.js';
import type { QueryGroup } from '../models/query-metrics.js';
import type { RecordedQuery } from '../models/recorded-query.js';
import { DefaultQueryFingerprinter } from './default-query-fingerprinter.js';
import { DefaultQueryNormalizer } from './default-query-normalizer.js';
import { QueryGrouper, byExecutionCountDesc, toQueryGroup } from './query-grouper.js';

/**
 * Agrupa por SQL normalizado **y** parámetros: la misma query repetida con los mismos
 * valores, que casi siempre es trabajo redundante que podría cachearse o unirse.
 */
export class ExactDuplicateDetector {
  private readonly grouper: QueryGrouper;

  constructor(
    normalizer: QueryNormalizer = new DefaultQueryNormalizer(),
    private readonly fingerprinter: QueryFingerprinter = new DefaultQueryFingerprinter(),
  ) {
    this.grouper = new QueryGrouper(normalizer);
  }

  detect(queries: readonly RecordedQuery[]): readonly QueryGroup[] {
    return this.grouper
      .group(queries, (normalizedSql, query) =>
        this.fingerprinter.exact(normalizedSql, query.parameters),
      )
      .filter((group) => group.executionCount > 1)
      // La huella ya incluye los parámetros, así que un grupo exacto tiene por
      // definición un único conjunto de parámetros: no hace falta calcularlo.
      .map((group) => toQueryGroup(group, 1))
      .sort(byExecutionCountDesc);
  }
}
