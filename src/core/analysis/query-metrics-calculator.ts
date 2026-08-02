import type { QueryBudget } from '../models/query-budget.js';
import type { QueryMetrics } from '../models/query-metrics.js';
import type { RecordedQuery } from '../models/recorded-query.js';
import { ExactDuplicateDetector } from './exact-duplicate-detector.js';
import { RepeatedPatternDetector } from './repeated-pattern-detector.js';
import { SlowQueryDetector } from './slow-query-detector.js';

/** Datos que aporta el scope de medición, no las queries en sí. */
export interface AttributionSummary {
  readonly unattributedQueryCount?: number;
  readonly degradedAttributionCount?: number;
}

export class QueryMetricsCalculator {
  constructor(
    private readonly exactDuplicateDetector = new ExactDuplicateDetector(),
    private readonly repeatedPatternDetector = new RepeatedPatternDetector(),
    private readonly slowQueryDetector = new SlowQueryDetector(),
  ) {}

  calculate(
    queries: readonly RecordedQuery[],
    budget: QueryBudget = {},
    attribution: AttributionSummary = {},
  ): QueryMetrics {
    const repeatedPatternThreshold = budget.repeatedPatternThreshold ?? 2;
    const slowQueryThresholdMs = budget.slowQueryThresholdMs ?? 100;

    const exactDuplicateGroups = this.exactDuplicateDetector.detect(queries);
    const repeatedPatternGroups = this.repeatedPatternDetector.detect(
      queries,
      repeatedPatternThreshold,
    );
    const slowQueries = this.slowQueryDetector.detect(queries, slowQueryThresholdMs);

    const totalDurationMs = queries.reduce((sum, query) => sum + query.durationMs, 0);
    // reduce y no Math.max(...spread): un scope con muchas queries desbordaría la pila.
    const maximumDurationMs = queries.reduce(
      (maximum, query) => Math.max(maximum, query.durationMs),
      0,
    );

    const exactDuplicateCount = exactDuplicateGroups.reduce(
      (sum, group) => sum + (group.executionCount - 1),
      0,
    );
    const repeatedPatternExecutionCount = repeatedPatternGroups.reduce(
      (sum, group) => sum + group.executionCount,
      0,
    );

    return {
      queryCount: queries.length,
      exactDuplicateCount,
      exactDuplicateGroupCount: exactDuplicateGroups.length,
      repeatedPatternCount: repeatedPatternGroups.length,
      repeatedPatternExecutionCount,
      slowQueryCount: slowQueries.length,
      totalDurationMs,
      maximumDurationMs,
      unattributedQueryCount: attribution.unattributedQueryCount ?? 0,
      degradedAttributionCount: attribution.degradedAttributionCount ?? 0,
      parametersAvailable: queries.every((query) => query.parametersAvailable !== false),
      exactDuplicateGroups,
      repeatedPatternGroups,
    };
  }
}
