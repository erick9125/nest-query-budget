export interface QueryBudget {
  readonly maxQueries?: number;
  /** Máximo de ejecuciones redundantes (no de grupos). */
  readonly maxExactDuplicates?: number;
  /** Máximo de grupos con patrón repetido (no de ejecuciones). */
  readonly maxRepeatedPatterns?: number;
  readonly maxSlowQueries?: number;
  readonly maxTotalDurationMs?: number;
  readonly maxSingleQueryDurationMs?: number;
  /** A partir de cuántos ms se clasifica una query como lenta. Por defecto 100. */
  readonly slowQueryThresholdMs?: number;
  /** Ejecuciones mínimas para considerar un patrón repetido. Por defecto 2. */
  readonly repeatedPatternThreshold?: number;
  readonly scopeLabel?: string;
  /**
   * Incluir los valores de los parámetros en el reporte. Desactivado por defecto:
   * los parámetros pueden llevar tokens, correos o datos de negocio a la salida de CI.
   */
  readonly includeParameterDetails?: boolean;
  /**
   * No fallar cuando haya queries que no pudieron atribuirse a este scope. Por
   * defecto el budget falla, para que medir scopes en paralelo no pase en silencio.
   */
  readonly allowUnattributedQueries?: boolean;
}
