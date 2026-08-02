export interface QueryGroup {
  readonly fingerprint: string;
  readonly normalizedSql: string;
  readonly executionCount: number;
  readonly distinctParameterSetCount: number;
  /**
   * `false` si alguna ejecución llegó sin parámetros legibles. En ese caso
   * `distinctParameterSetCount` no es concluyente.
   */
  readonly parametersAvailable: boolean;
  /** Parámetros de la primera ejecución del grupo, para el reporte detallado. */
  readonly sampleParameters: readonly unknown[];
  readonly totalDurationMs: number;
  readonly maximumDurationMs: number;
}

export interface QueryMetrics {
  readonly queryCount: number;
  /** Ejecuciones redundantes: total del grupo menos una por grupo duplicado. */
  readonly exactDuplicateCount: number;
  /** Número de grupos con duplicados exactos. */
  readonly exactDuplicateGroupCount: number;
  /** Número de grupos con patrón repetido (no de ejecuciones). */
  readonly repeatedPatternCount: number;
  /** Ejecuciones totales que caen dentro de grupos con patrón repetido. */
  readonly repeatedPatternExecutionCount: number;
  readonly slowQueryCount: number;
  readonly totalDurationMs: number;
  readonly maximumDurationMs: number;
  /** Queries observadas que no pudieron atribuirse a este scope con certeza. */
  readonly unattributedQueryCount: number;
  /** Operaciones registradas sin su SQL real por ambigüedad de correlación. */
  readonly degradedAttributionCount: number;
  /** `false` si alguna query llegó sin parámetros legibles. */
  readonly parametersAvailable: boolean;
  readonly exactDuplicateGroups: readonly QueryGroup[];
  readonly repeatedPatternGroups: readonly QueryGroup[];
}
