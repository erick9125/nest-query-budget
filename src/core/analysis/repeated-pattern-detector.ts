import type { QueryFingerprinter } from '../contracts/query-fingerprinter.js';
import type { QueryNormalizer } from '../contracts/query-normalizer.js';
import type { QueryGroup } from '../models/query-metrics.js';
import type { RecordedQuery } from '../models/recorded-query.js';
import { DefaultQueryFingerprinter } from './default-query-fingerprinter.js';
import { DefaultQueryNormalizer } from './default-query-normalizer.js';
import { QueryGrouper, byExecutionCountDesc, toQueryGroup } from './query-grouper.js';

/**
 * Agrupa por SQL normalizado ignorando los parámetros: la misma consulta repetida con
 * identificadores distintos, la firma típica de un N+1.
 */
export class RepeatedPatternDetector {
  private readonly grouper: QueryGrouper;

  constructor(
    normalizer: QueryNormalizer = new DefaultQueryNormalizer(),
    private readonly fingerprinter: QueryFingerprinter = new DefaultQueryFingerprinter(),
  ) {
    this.grouper = new QueryGrouper(normalizer);
  }

  detect(queries: readonly RecordedQuery[], threshold = 2): readonly QueryGroup[] {
    return this.grouper
      .group(queries, (normalizedSql) => this.fingerprinter.structural(normalizedSql), {
        trackParameterSets: true,
      })
      .filter((group) => {
        if (group.executionCount < threshold) {
          return false;
        }
        // Sin parámetros legibles no se puede distinguir un N+1 de una repetición
        // idéntica. Reportamos el grupo marcado como incierto en vez de callarlo:
        // un falso positivo se revisa, un N+1 que nadie ve llega a producción.
        if (!group.parametersAvailable) {
          return true;
        }
        return group.parameterSetKeys.size > 1;
      })
      .map((group) => toQueryGroup(group))
      .sort(byExecutionCountDesc);
  }
}
