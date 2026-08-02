import type { QueryEventRecorder } from '../../core/contracts/query-source-adapter.js';
import type { QuerySourceAdapter } from '../../core/contracts/query-source-adapter.js';
import type { RecordedQuery } from '../../core/models/recorded-query.js';
import {
  defaultQueryBudgetContext,
  type QueryBudgetContext,
} from '../../context/query-budget-context.js';
import { PrismaOperationRegistry } from './prisma-operation-registry.js';
import {
  PrismaQueryEventMapper,
  type PrismaQueryEventLike,
} from './prisma-query-event-mapper.js';

export interface PrismaQueryClientLike {
  $on(eventType: 'query', callback: (event: PrismaQueryEventLike) => void): void;
  $extends?(extension: {
    query: {
      $allOperations: (args: {
        model?: string;
        operation: string;
        args: unknown;
        query: (args: unknown) => Promise<unknown>;
      }) => Promise<unknown>;
    };
  }): unknown;
}

export class PrismaQueryAdapter implements QuerySourceAdapter {
  private attached = false;
  private listenerRegistered = false;
  private readonly handler: (event: PrismaQueryEventLike) => void;

  constructor(
    private readonly client: PrismaQueryClientLike,
    private readonly recorder: QueryEventRecorder = defaultQueryBudgetContext,
    private readonly mapper: PrismaQueryEventMapper = new PrismaQueryEventMapper(),
    private readonly registry?: PrismaOperationRegistry,
  ) {
    this.handler = (event: PrismaQueryEventLike) => {
      if (!this.attached) {
        return;
      }
      this.route(this.mapper.map(event));
    };
  }

  attach(): void {
    if (this.attached) {
      return;
    }
    // Prisma no expone `$off`, así que el listener se registra una sola vez y el
    // flag decide si sigue vivo. Registrarlo de nuevo duplicaría cada evento.
    if (!this.listenerRegistered) {
      this.client.$on('query', this.handler);
      this.listenerRegistered = true;
    }
    this.attached = true;
  }

  detach(): void {
    this.attached = false;
  }

  isAttached(): boolean {
    return this.attached;
  }

  private route(recorded: RecordedQuery): void {
    const operation = this.registry?.soleUncontended();

    if (operation) {
      if (operation.store) {
        // Ventana sin solapamiento: sabemos exactamente de qué scope viene.
        operation.store.queries.push(recorded);
        operation.claimed = true;
        return;
      }
      // La operación corrió fuera de todo scope (por ejemplo, un handler HTTP);
      // el contexto decide con su heurística de scope único.
      this.recorder.record(recorded);
      return;
    }

    if (this.registry?.hasOpen()) {
      // Operaciones solapadas: la extensión registra cada una en su propio scope.
      return;
    }

    this.recorder.record(recorded);
  }
}

export function attachPrismaQuerySource(
  client: PrismaQueryClientLike,
  context: QueryBudgetContext = defaultQueryBudgetContext,
  registry?: PrismaOperationRegistry,
): PrismaQueryAdapter {
  const adapter = new PrismaQueryAdapter(
    client,
    context,
    new PrismaQueryEventMapper(),
    registry,
  );
  adapter.attach();
  return adapter;
}

export function instrumentPrismaClient<T extends PrismaQueryClientLike>(
  client: T,
  context: QueryBudgetContext = defaultQueryBudgetContext,
): T {
  const registry = new PrismaOperationRegistry();
  attachPrismaQuerySource(client, context, registry);

  if (typeof client.$extends !== 'function') {
    return client;
  }

  return client.$extends({
    query: {
      async $allOperations({ model, operation, args, query }) {
        const store = context.getActiveStore();
        const id = registry.begin(store);
        const started = performance.now();

        try {
          return await query(args);
        } finally {
          const tracked = registry.end(id);
          // Solo suplimos cuando la ventana fue ambigua: ahí `route` descarta los
          // eventos del engine, así que este registro no puede duplicarlos. Si la
          // ventana fue limpia el evento real ya llegó (o llegará) por `route`.
          // Una query que falla igual llegó a la base de datos: cuenta para el budget.
          if (tracked?.contended && store && !tracked.claimed) {
            const recorded: RecordedQuery = {
              sql: model ? `prisma.${model}.${operation}` : `prisma.${operation}`,
              parameters: [args],
              durationMs: Math.max(0, performance.now() - started),
              source: 'prisma',
              timestamp: new Date(),
              parametersAvailable: true,
              target: 'prisma:extension',
            };
            store.queries.push(recorded);
            store.degradedAttributionCount += 1;
          }
        }
      },
    },
  }) as T;
}
