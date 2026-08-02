import { AsyncResource } from 'node:async_hooks';
import type { PrismaQueryEventLike } from '../../src/adapters/prisma/prisma-query-event-mapper.js';
import type { PrismaQueryClientLike } from '../../src/adapters/prisma/prisma-query-adapter.js';

/**
 * Se crea al importar el módulo, fuera de cualquier scope de medición. Emitir desde
 * aquí reproduce lo que hace el engine real de Prisma: el evento llega sin el
 * AsyncLocalStorage de quien lanzó la query. Verificado contra Prisma 6 + PostgreSQL.
 */
const engineScope = new AsyncResource('fake-prisma-engine');

/** Ejecuta algo fuera del scope activo, como haría un handler HTTP en otro contexto. */
export function outsideMeasurementScope<T>(callback: () => T): T {
  return engineScope.runInAsyncScope(callback);
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export interface FakeOperationArgs {
  readonly id?: string;
  /** Cuánto tarda la operación, para provocar solapamientos deterministas. */
  readonly delayMs?: number;
  /** La query llega a la base de datos y luego falla (violación de constraint). */
  readonly fail?: boolean;
}

export interface FakePrismaClient extends PrismaQueryClientLike {
  author: { findUnique(args?: FakeOperationArgs): Promise<unknown> };
  post: { findMany(args?: FakeOperationArgs): Promise<unknown> };
}

export interface FakePrisma {
  readonly client: FakePrismaClient;
  /**
   * Emite un evento del engine sin operación asociada (query fuera del cliente).
   * Con `rawParams` se puede simular que Prisma no entrega parámetros legibles.
   */
  emitOutOfBand(sql: string, parameters?: unknown[], rawParams?: string): void;
  listenerCount(): number;
}

export function createFakePrismaClient(): FakePrisma {
  const listeners: Array<(event: PrismaQueryEventLike) => void> = [];

  const emit = (sql: string, parameters: unknown[], params = JSON.stringify(parameters)): void => {
    engineScope.runInAsyncScope(() => {
      for (const listener of [...listeners]) {
        listener({ timestamp: new Date(), query: sql, params, duration: 1, target: 'engine' });
      }
    });
  };

  const sqlFor = (model: string) => `SELECT * FROM "${model}" WHERE id = $1`;

  const base = {
    $on(_eventType: 'query', callback: (event: PrismaQueryEventLike) => void) {
      listeners.push(callback);
    },
    $extends(extension: {
      query: {
        $allOperations: (args: {
          model?: string;
          operation: string;
          args: unknown;
          query: (args: unknown) => Promise<unknown>;
        }) => Promise<unknown>;
      };
    }) {
      const operation =
        (model: string, name: string) =>
        (args: FakeOperationArgs = {}) =>
          extension.query.$allOperations({
            model,
            operation: name,
            args,
            query: async () => {
              // Como Prisma: el evento se emite cuando la base responde, o sea al
              // final de la operación, pero antes de que resuelva su promesa.
              await sleep(args.delayMs ?? 0);
              emit(sqlFor(model), [args.id ?? null]);
              if (args.fail) {
                throw new Error(`${model}.${name} failed`);
              }
              return {};
            },
          });

      return {
        ...base,
        author: { findUnique: operation('Author', 'findUnique') },
        post: { findMany: operation('Post', 'findMany') },
      } as FakePrismaClient;
    },
    author: { findUnique: async () => ({}) },
    post: { findMany: async () => ({}) },
  } as unknown as FakePrismaClient;

  return {
    client: base,
    emitOutOfBand: (sql, parameters = [], rawParams) =>
      emit(sql, parameters, rawParams ?? JSON.stringify(parameters)),
    listenerCount: () => listeners.length,
  };
}
