export interface QueryNormalizer {
  normalize(sql: string): string;
}
