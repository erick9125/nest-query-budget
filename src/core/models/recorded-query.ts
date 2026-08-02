export interface RecordedQuery {
  readonly sql: string;
  readonly parameters: readonly unknown[];
  readonly durationMs: number;
  readonly source: 'prisma';
  readonly target?: string;
  readonly timestamp: Date;
  readonly parametersAvailable?: boolean;
}
