import { describe, expect, it } from 'vitest';
import { DefaultQueryNormalizer } from '../../src/core/analysis/default-query-normalizer.js';

describe('DefaultQueryNormalizer', () => {
  const normalizer = new DefaultQueryNormalizer();

  it('trims and collapses whitespace including newlines', () => {
    const sql = `  SELECT   id\nFROM  "Author"  \n WHERE id = $1  `;
    expect(normalizer.normalize(sql)).toBe('SELECT id FROM "Author" WHERE id = $1');
  });

  it('is deterministic for the same SQL', () => {
    const sql = 'SELECT  *\nFROM "Post"';
    expect(normalizer.normalize(sql)).toBe(normalizer.normalize(sql));
  });

  it('preserves semantic differences', () => {
    expect(normalizer.normalize('SELECT * FROM "Author" ORDER BY id')).not.toBe(
      normalizer.normalize('SELECT * FROM "Author"'),
    );
  });

  it('keeps placeholders and identifiers', () => {
    const sql = 'SELECT "Author"."id" FROM "Author" WHERE "Author"."id" = $1';
    expect(normalizer.normalize(sql)).toBe(
      'SELECT "Author"."id" FROM "Author" WHERE "Author"."id" = $1',
    );
  });
});
