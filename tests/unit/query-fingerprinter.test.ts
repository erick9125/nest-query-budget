import { describe, expect, it } from 'vitest';
import {
  DefaultQueryFingerprinter,
  normalizeParameters,
} from '../../src/core/analysis/default-query-fingerprinter.js';

describe('DefaultQueryFingerprinter', () => {
  const fingerprinter = new DefaultQueryFingerprinter();

  it('creates stable structural fingerprints', () => {
    const sql = 'SELECT * FROM "Author" WHERE id = $1';
    expect(fingerprinter.structural(sql)).toBe(fingerprinter.structural(sql));
  });

  it('creates different exact fingerprints for different parameters', () => {
    const sql = 'SELECT * FROM "Author" WHERE id = $1';
    expect(fingerprinter.exact(sql, [1])).not.toBe(fingerprinter.exact(sql, [2]));
  });

  it('normalizes object key order deterministically', () => {
    expect(normalizeParameters([{ b: 2, a: 1 }])).toEqual([{ a: 1, b: 2 }]);
  });

  it('handles bigint and dates consistently', () => {
    const value = normalizeParameters([1n, new Date('2026-01-01T00:00:00.000Z')]);
    expect(value).toEqual([
      { __type: 'bigint', value: '1' },
      { __type: 'date', value: '2026-01-01T00:00:00.000Z' },
    ]);
  });
});
