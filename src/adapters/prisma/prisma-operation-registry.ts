import type { QueryBudgetStore } from '../../context/query-budget-store.js';

export interface PrismaOperation {
  /** Scope activo en el `AsyncLocalStorage` cuando arrancó la operación. */
  readonly store: QueryBudgetStore | undefined;
  /** Se solapó con otra operación en algún momento de su ventana. */
  contended: boolean;
  /** Al menos un evento del engine se atribuyó a esta operación. */
  claimed: boolean;
}

/**
 * Correlaciona los eventos del engine de Prisma con la operación que los originó.
 *
 * Los eventos `$on('query')` se emiten sin el `AsyncLocalStorage` del llamador, pero
 * llegan antes de que resuelva la promesa de la operación. Mientras haya una sola
 * operación en vuelo, esa ventana identifica al dueño sin ambigüedad; en cuanto dos
 * se solapan la correlación deja de ser fiable y se marcan como disputadas.
 */
export class PrismaOperationRegistry {
  private readonly open = new Map<symbol, PrismaOperation>();

  begin(store: QueryBudgetStore | undefined): symbol {
    const id = Symbol('prisma-operation');
    const contended = this.open.size > 0;

    if (contended) {
      for (const operation of this.open.values()) {
        operation.contended = true;
      }
    }

    this.open.set(id, { store, contended, claimed: false });
    return id;
  }

  end(id: symbol): PrismaOperation | undefined {
    const operation = this.open.get(id);
    this.open.delete(id);
    return operation;
  }

  /** Única operación en vuelo, siempre que no se haya solapado con ninguna otra. */
  soleUncontended(): PrismaOperation | undefined {
    if (this.open.size !== 1) {
      return undefined;
    }

    const operation = this.open.values().next().value;
    return operation && !operation.contended ? operation : undefined;
  }

  hasOpen(): boolean {
    return this.open.size > 0;
  }
}
