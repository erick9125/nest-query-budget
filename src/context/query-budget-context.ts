import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';
import type { RecordedQuery } from '../core/models/recorded-query.js';
import type { QueryBudgetStore } from './query-budget-store.js';

export class NestedQueryBudgetScopeError extends Error {
  constructor(message = 'Nested query budget scopes are not supported.') {
    super(message);
    this.name = 'NestedQueryBudgetScopeError';
  }
}

/**
 * Delimita scopes de medición y decide a cuál pertenece cada query observada.
 *
 * Prisma emite sus eventos de query fuera del `AsyncLocalStorage` del llamador, y
 * las queries lanzadas detrás de un límite HTTP tampoco heredan el contexto. Por eso
 * la atribución sigue tres pasos, del más exacto al menos:
 *
 * 1. Store del `AsyncLocalStorage` actual.
 * 2. Único scope activo (heurística necesaria para medir handlers HTTP).
 * 3. Con dos o más scopes activos no hay forma de decidir: la query se contabiliza
 *    como no atribuida en todos ellos en lugar de asignarse al azar.
 */
export class QueryBudgetContext {
  private readonly storage = new AsyncLocalStorage<QueryBudgetStore>();
  private readonly activeStores = new Set<QueryBudgetStore>();

  async run<T>(callback: () => Promise<T>): Promise<T> {
    if (this.storage.getStore() !== undefined) {
      throw new NestedQueryBudgetScopeError();
    }

    const store: QueryBudgetStore = {
      id: randomUUID(),
      queries: [],
      unattributedQueryCount: 0,
      degradedAttributionCount: 0,
    };

    this.activeStores.add(store);
    try {
      return await this.storage.run(store, callback);
    } finally {
      this.activeStores.delete(store);
    }
  }

  record(query: RecordedQuery): void {
    const store = this.storage.getStore() ?? this.getSoleActiveStore();
    if (store) {
      store.queries.push(query);
      return;
    }

    if (this.activeStores.size > 1) {
      this.markUnattributed();
    }
  }

  /**
   * Señala que se observó una query real que no pudo asignarse a un scope concreto.
   * Cada scope activo lo arrastra a sus métricas para que ningún budget pase en falso.
   */
  markUnattributed(): void {
    for (const store of this.activeStores) {
      store.unattributedQueryCount += 1;
    }
  }

  snapshot(): readonly RecordedQuery[] {
    const store = this.storage.getStore();
    return store ? [...store.queries] : [];
  }

  unattributedQueryCount(): number {
    return this.storage.getStore()?.unattributedQueryCount ?? 0;
  }

  degradedAttributionCount(): number {
    return this.storage.getStore()?.degradedAttributionCount ?? 0;
  }

  isActive(): boolean {
    return this.activeStores.size > 0;
  }

  activeStoreCount(): number {
    return this.activeStores.size;
  }

  getActiveStore(): QueryBudgetStore | undefined {
    return this.storage.getStore();
  }

  getSoleActiveStore(): QueryBudgetStore | undefined {
    if (this.activeStores.size !== 1) {
      return undefined;
    }

    return this.activeStores.values().next().value;
  }
}

export const defaultQueryBudgetContext = new QueryBudgetContext();
