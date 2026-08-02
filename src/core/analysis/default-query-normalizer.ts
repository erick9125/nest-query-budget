import type { QueryNormalizer } from '../contracts/query-normalizer.js';

export class DefaultQueryNormalizer implements QueryNormalizer {
  normalize(sql: string): string {
    return sql.trim().replace(/\s+/g, ' ');
  }
}
