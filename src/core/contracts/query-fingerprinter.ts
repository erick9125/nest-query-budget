export interface QueryFingerprinter {
  structural(normalizedSql: string): string;
  exact(normalizedSql: string, parameters: readonly unknown[]): string;
}
