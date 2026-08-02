import type { RecordedQuery } from '../../src/core/models/recorded-query.js';

export function createRecordedQuery(
  overrides: Partial<RecordedQuery> & Pick<RecordedQuery, 'sql'> = {
    sql: 'SELECT 1',
  },
): RecordedQuery {
  return {
    sql: overrides.sql,
    parameters: overrides.parameters ?? [],
    durationMs: overrides.durationMs ?? 1,
    source: overrides.source ?? 'prisma',
    timestamp: overrides.timestamp ?? new Date('2026-01-01T00:00:00.000Z'),
    ...(overrides.target !== undefined ? { target: overrides.target } : {}),
    ...(overrides.parametersAvailable !== undefined
      ? { parametersAvailable: overrides.parametersAvailable }
      : {}),
  };
}
