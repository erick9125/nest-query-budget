import type { RecordedQuery } from '../models/recorded-query.js';

export class SlowQueryDetector {
  /**
   * `slowQueryThresholdMs` clasifica, no es un límite: una query de exactamente
   * 100 ms con umbral 100 se considera lenta ("tarda 100 ms o más"). Los límites del
   * budget sí son estrictos y solo se incumplen al superarlos.
   */
  detect(queries: readonly RecordedQuery[], thresholdMs: number): readonly RecordedQuery[] {
    return queries.filter((query) => query.durationMs >= thresholdMs);
  }
}
