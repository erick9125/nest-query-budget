import type { RecordedQuery } from '../../core/models/recorded-query.js';

export interface PrismaQueryEventLike {
  timestamp: Date;
  query: string;
  params: string;
  duration: number;
  target: string;
}

export class PrismaQueryEventMapper {
  map(event: PrismaQueryEventLike): RecordedQuery {
    const parsed = this.parseParameters(event.params);
    const recorded: RecordedQuery = {
      sql: event.query,
      parameters: parsed.parameters,
      durationMs: event.duration,
      source: 'prisma',
      timestamp: event.timestamp,
      parametersAvailable: parsed.available,
    };

    if (event.target) {
      return {
        ...recorded,
        target: event.target,
      };
    }

    return recorded;
  }

  private parseParameters(value: string): {
    parameters: readonly unknown[];
    available: boolean;
  } {
    try {
      const parsed: unknown = JSON.parse(value);
      if (Array.isArray(parsed)) {
        return { parameters: parsed, available: true };
      }
      return { parameters: [parsed], available: true };
    } catch {
      return { parameters: [], available: false };
    }
  }
}
