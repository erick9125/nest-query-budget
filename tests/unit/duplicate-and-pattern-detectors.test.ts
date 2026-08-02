import { describe, expect, it } from 'vitest';
import { ExactDuplicateDetector } from '../../src/core/analysis/exact-duplicate-detector.js';
import { RepeatedPatternDetector } from '../../src/core/analysis/repeated-pattern-detector.js';
import { createRecordedQuery } from '../fixtures/recorded-query.js';

describe('ExactDuplicateDetector', () => {
  const detector = new ExactDuplicateDetector();

  it('detects same SQL and same parameters', () => {
    const groups = detector.detect([
      createRecordedQuery({ sql: 'SELECT * FROM "Author" WHERE id = $1', parameters: [42] }),
      createRecordedQuery({ sql: 'SELECT * FROM "Author" WHERE id = $1', parameters: [42] }),
      createRecordedQuery({ sql: 'SELECT * FROM "Author" WHERE id = $1', parameters: [42] }),
    ]);

    expect(groups).toHaveLength(1);
    expect(groups[0]?.executionCount).toBe(3);
    expect(groups[0]?.distinctParameterSetCount).toBe(1);
  });

  it('does not mark queries with different parameters as exact duplicates', () => {
    const groups = detector.detect([
      createRecordedQuery({ sql: 'SELECT * FROM "Author" WHERE id = $1', parameters: [41] }),
      createRecordedQuery({ sql: 'SELECT * FROM "Author" WHERE id = $1', parameters: [42] }),
    ]);

    expect(groups).toHaveLength(0);
  });

  it('accumulates group duration', () => {
    const groups = detector.detect([
      createRecordedQuery({
        sql: 'SELECT 1',
        parameters: [],
        durationMs: 10,
      }),
      createRecordedQuery({
        sql: 'SELECT 1',
        parameters: [],
        durationMs: 15,
      }),
    ]);

    expect(groups[0]?.totalDurationMs).toBe(25);
    expect(groups[0]?.maximumDurationMs).toBe(15);
  });
});

describe('RepeatedPatternDetector', () => {
  const detector = new RepeatedPatternDetector();

  it('groups same SQL with different parameters', () => {
    const groups = detector.detect([
      createRecordedQuery({ sql: 'SELECT * FROM "Author" WHERE id = $1', parameters: [41] }),
      createRecordedQuery({ sql: 'SELECT * FROM "Author" WHERE id = $1', parameters: [42] }),
      createRecordedQuery({ sql: 'SELECT * FROM "Author" WHERE id = $1', parameters: [43] }),
    ]);

    expect(groups).toHaveLength(1);
    expect(groups[0]?.executionCount).toBe(3);
    expect(groups[0]?.distinctParameterSetCount).toBe(3);
  });

  it('respects the minimum threshold', () => {
    const groups = detector.detect(
      [
        createRecordedQuery({ sql: 'SELECT * FROM "Author" WHERE id = $1', parameters: [1] }),
        createRecordedQuery({ sql: 'SELECT * FROM "Author" WHERE id = $1', parameters: [2] }),
      ],
      3,
    );

    expect(groups).toHaveLength(0);
  });

  it('does not treat exact duplicates as repeated patterns', () => {
    const groups = detector.detect([
      createRecordedQuery({ sql: 'SELECT * FROM "Author" WHERE id = $1', parameters: [42] }),
      createRecordedQuery({ sql: 'SELECT * FROM "Author" WHERE id = $1', parameters: [42] }),
      createRecordedQuery({ sql: 'SELECT * FROM "Author" WHERE id = $1', parameters: [42] }),
    ]);

    expect(groups).toHaveLength(0);
  });
});
