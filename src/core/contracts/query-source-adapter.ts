import type { RecordedQuery } from '../models/recorded-query.js';

export interface QuerySourceAdapter {
  attach(): void;
  detach(): void;
  isAttached(): boolean;
}

export interface QueryEventRecorder {
  record(query: RecordedQuery): void;
  isActive(): boolean;
}
