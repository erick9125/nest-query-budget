import type { QueryNormalizer } from '../contracts/query-normalizer.js';
import type { QueryGroup } from '../models/query-metrics.js';
import type { RecordedQuery } from '../models/recorded-query.js';
import { DefaultQueryNormalizer } from './default-query-normalizer.js';
import { parameterSetKey } from './default-query-fingerprinter.js';

export interface MutableQueryGroup {
  readonly fingerprint: string;
  readonly normalizedSql: string;
  executionCount: number;
  readonly parameterSetKeys: Set<string>;
  /** `false` si alguna ejecución del grupo llegó sin parámetros legibles. */
  parametersAvailable: boolean;
  readonly sampleParameters: readonly unknown[];
  totalDurationMs: number;
  maximumDurationMs: number;
}

export type QueryFingerprintStrategy = (normalizedSql: string, query: RecordedQuery) => string;

export interface GroupingOptions {
  /**
   * Calcular cuántos conjuntos de parámetros distintos tiene cada grupo. Cuesta un
   * hash por query, así que solo se pide donde el dato se usa.
   */
  readonly trackParameterSets?: boolean;
}

/**
 * Agrupa queries por huella. La estrategia de huella decide qué significa "la misma
 * query": el SQL normalizado a secas, o el SQL junto con sus parámetros.
 */
export class QueryGrouper {
  constructor(private readonly normalizer: QueryNormalizer = new DefaultQueryNormalizer()) {}

  group(
    queries: readonly RecordedQuery[],
    fingerprintOf: QueryFingerprintStrategy,
    options: GroupingOptions = {},
  ): MutableQueryGroup[] {
    const groups = new Map<string, MutableQueryGroup>();

    for (const query of queries) {
      const normalizedSql = this.normalizer.normalize(query.sql);
      const fingerprint = fingerprintOf(normalizedSql, query);
      const available = query.parametersAvailable !== false;
      const existing = groups.get(fingerprint);

      if (!existing) {
        groups.set(fingerprint, {
          fingerprint,
          normalizedSql,
          executionCount: 1,
          parameterSetKeys: options.trackParameterSets
            ? new Set([parameterSetKey(query.parameters)])
            : new Set<string>(),
          parametersAvailable: available,
          sampleParameters: query.parameters,
          totalDurationMs: query.durationMs,
          maximumDurationMs: query.durationMs,
        });
        continue;
      }

      existing.executionCount += 1;
      if (options.trackParameterSets) {
        existing.parameterSetKeys.add(parameterSetKey(query.parameters));
      }
      existing.parametersAvailable &&= available;
      existing.totalDurationMs += query.durationMs;
      existing.maximumDurationMs = Math.max(existing.maximumDurationMs, query.durationMs);
    }

    return [...groups.values()];
  }
}

export function toQueryGroup(
  group: MutableQueryGroup,
  distinctParameterSetCount = group.parameterSetKeys.size,
): QueryGroup {
  return {
    fingerprint: group.fingerprint,
    normalizedSql: group.normalizedSql,
    executionCount: group.executionCount,
    distinctParameterSetCount,
    parametersAvailable: group.parametersAvailable,
    sampleParameters: group.sampleParameters,
    totalDurationMs: group.totalDurationMs,
    maximumDurationMs: group.maximumDurationMs,
  };
}

export function byExecutionCountDesc(a: QueryGroup, b: QueryGroup): number {
  return b.executionCount - a.executionCount;
}
